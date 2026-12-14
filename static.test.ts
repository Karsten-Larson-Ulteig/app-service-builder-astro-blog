import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";
import { runInNewContext } from "node:vm";

let preview: ChildProcess;
let closed: Promise<unknown>;
let origin: string;

before(async () => {
  preview = spawn(process.execPath, [
    fileURLToPath(new URL("./node_modules/astro/bin/astro.mjs", import.meta.url)),
    "preview", "--host", "127.0.0.1", "--port", "0",
  ], { cwd: new URL(".", import.meta.url), stdio: ["ignore", "pipe", "pipe"] });
  closed = new Promise((resolve) => preview.once("close", resolve));
  origin = await new Promise<string>((resolve, reject) => {
    let output = "";
    const timeout = setTimeout(() => reject(new Error(`Preview did not start: ${output}`)), 15000);
    const finish = (error: Error | null, url?: string) => {
      clearTimeout(timeout);
      if (error) reject(error);
      else resolve(url as string);
    };
    preview.once("error", (error) => finish(error));
    preview.once("close", (code) => finish(new Error(`Preview exited (${code}): ${output}`)));
    const inspect = (chunk: Buffer) => {
      output += stripVTControlCharacters(chunk.toString());
      const url = output.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
      if (url) finish(null, url);
    };
    preview.stdout?.on("data", inspect);
    preview.stderr?.on("data", inspect);
  });
});

after(async () => {
  if (preview && preview.exitCode === null && preview.signalCode === null) preview.kill("SIGTERM");
  if (closed) await closed;
});

test("production pages serve the blog shell and static assets", async () => {
  const response = await fetch(origin);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /text\/html/);
  const html = await response.text();
  assert.match(html, /<h1[^>]*>Field Notes<\/h1>/);
  assert.match(html, /data-posts data-limit="3"/);
  assert.match(html, /href="\/blog\/"/);
  assert.match(html, /focus-visible|\/_astro\/.*\.css/);

  assert.match(html, /<script type="module">/);

  const list = await (await fetch(new URL("/blog/", origin))).text();
  assert.match(list, /data-posts data-limit="50"/);
  const detail = await fetch(new URL("/blog/post/", origin));
  assert.equal(detail.status, 200);
  assert.match(await detail.text(), /data-post /);

  const logo = await fetch(new URL("/assets/builder.svg", origin));
  assert.equal(logo.status, 200);
  assert.match(logo.headers.get("content-type") ?? "", /image\/svg/);
  assert.ok((await logo.arrayBuffer()).byteLength > 0);
  const health = await fetch(new URL("/health", origin));
  assert.equal(health.status, 200);
  assert.equal((await health.text()).trim(), "OK");
  assert.equal((await fetch(new URL("/missing", origin))).status, 404);
});

class FakeElement {
  tag: string;
  children: FakeElement[] = [];
  listeners: Record<string, () => void> = {};
  dataset: Record<string, string> = {};
  textContent?: string;
  href?: string;
  constructor(tag: string) {
    this.tag = tag;
  }
  append(...nodes: FakeElement[]) { this.children.push(...nodes); }
  replaceChildren(...nodes: FakeElement[]) { this.children = nodes; }
  addEventListener(event: string, callback: () => void) { this.listeners[event] = callback; }
  text(): string {
    return [this.textContent ?? "", ...this.children.map((child) => child.text())].join(" ");
  }
  find(tag: string): FakeElement[] {
    return this.children
      .flatMap((child) => [child.tag === tag ? child : null, ...child.find(tag)])
      .filter((node): node is FakeElement => node !== null);
  }
}

interface ScriptOptions {
  lists?: FakeElement[];
  posts?: FakeElement[];
  search?: string;
  respond: (path: string) => Response | Promise<Response>;
}

async function runBlogScript({ lists = [], posts = [], search = "", respond }: ScriptOptions) {
  const source = await readFile(new URL("./src/scripts/blog.ts", import.meta.url), "utf8");
  const script = stripTypeScriptTypes(source);
  const document = {
    title: "",
    createElement: (tag: string) => new FakeElement(tag),
    querySelectorAll: (selector: string) => (selector === "[data-posts]" ? lists : posts),
  };
  const requests: string[] = [];
  runInNewContext(script, {
    document,
    location: { search },
    URLSearchParams,
    AbortSignal,
    fetch: async (path: string) => { requests.push(path); return respond(path); },
  });
  await new Promise((resolve) => setTimeout(resolve, 0));
  return { document, requests };
}

const json = (payload: unknown, status = 200) => new Response(JSON.stringify(payload), { status });

test("blog script renders previews and offers a retry when the API fails", async () => {
  const list = new FakeElement("div");
  list.dataset.limit = "3";
  let attempt = 0;
  const { requests } = await runBlogScript({
    lists: [list],
    respond: () => attempt++ === 0
      ? json({ error: "x" }, 500)
      : json({ posts: [{ id: "a-post", title: "A post", summary: "Sum", author: "Me", publishedAt: "2026-12-01T00:00:00Z" }] }),
  });
  assert.deepEqual(requests, ["/api/posts?limit=3"]);
  assert.match(list.text(), /could not be loaded/);
  list.find("button")[0].listeners.click();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.match(list.text(), /A post/);
  assert.equal(list.find("a")[0].href, "/blog/post/?slug=a-post");
});

test("blog script renders a post by slug and reports missing posts", async () => {
  const post = new FakeElement("article");
  const { document, requests } = await runBlogScript({
    posts: [post],
    search: "?slug=a-post",
    respond: () => json({ post: { id: "a-post", title: "A post", body: "One\n\nTwo", publishedAt: "2026-12-01T00:00:00Z" } }),
  });
  assert.deepEqual(requests, ["/api/posts/a-post"]);
  assert.equal(document.title, "A post | Field Notes");
  assert.equal(post.find("p").filter((node) => /^(One|Two)$/.test(node.textContent ?? "")).length, 2);

  const missing = new FakeElement("article");
  await runBlogScript({ posts: [missing], search: "?slug=nope", respond: () => json({ error: "x" }, 404) });
  assert.match(missing.text(), /Post not found/);
});
