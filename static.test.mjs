import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";
import { runInNewContext } from "node:vm";

let preview;
let closed;
let origin;

before(async () => {
  preview = spawn(process.execPath, [
    fileURLToPath(new URL("./node_modules/astro/bin/astro.mjs", import.meta.url)),
    "preview", "--host", "127.0.0.1", "--port", "0",
  ], { cwd: new URL(".", import.meta.url), stdio: ["ignore", "pipe", "pipe"] });
  closed = new Promise((resolve) => preview.once("close", resolve));
  origin = await new Promise((resolve, reject) => {
    let output = "";
    const timeout = setTimeout(() => reject(new Error(`Preview did not start: ${output}`)), 15000);
    const finish = (error, url) => {
      clearTimeout(timeout);
      if (error) reject(error);
      else resolve(url);
    };
    preview.once("error", (error) => finish(error));
    preview.once("close", (code) => finish(new Error(`Preview exited (${code}): ${output}`)));
    const inspect = (chunk) => {
      output += stripVTControlCharacters(chunk.toString());
      const url = output.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
      if (url) finish(null, url);
    };
    preview.stdout.on("data", inspect);
    preview.stderr.on("data", inspect);
  });
});

after(async () => {
  if (preview && preview.exitCode === null && preview.signalCode === null) preview.kill("SIGTERM");
  if (closed) await closed;
});

test("production pages serve the blog shell and static assets", async () => {
  const response = await fetch(origin);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /text\/html/);
  const html = await response.text();
  assert.match(html, /<h1[^>]*>App Service Builder Blog<\/h1>/);
  assert.match(html, /data-posts data-limit="3"/);
  assert.match(html, /href="\/blog\/"/);
  assert.match(html, /https:\/\/builder\.appservice\.azure\.com\/docs\//);
  assert.match(html, /focus-visible|\/_astro\/.*\.css/);

  const list = await (await fetch(new URL("/blog/", origin))).text();
  assert.match(list, /data-posts data-limit="50"/);
  const detail = await fetch(new URL("/blog/post/", origin));
  assert.equal(detail.status, 200);
  assert.match(await detail.text(), /data-post /);

  for (const [asset, type] of [
    ["/assets/builder.svg", /image\/svg/],
    ["/assets/blog.js", /javascript/],
  ]) {
    const result = await fetch(new URL(asset, origin));
    assert.equal(result.status, 200);
    assert.match(result.headers.get("content-type"), type);
    assert.ok((await result.arrayBuffer()).byteLength > 0);
  }
  const health = await fetch(new URL("/health", origin));
  assert.equal(health.status, 200);
  assert.equal((await health.text()).trim(), "OK");
  assert.equal((await fetch(new URL("/missing", origin))).status, 404);
});

class FakeElement {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.listeners = {};
    this.dataset = {};
  }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  addEventListener(event, callback) { this.listeners[event] = callback; }
  text() {
    return [this.textContent ?? "", ...this.children.map((child) => child.text())].join(" ");
  }
  find(tag) {
    return this.children.flatMap((child) => [child.tag === tag ? child : null, ...child.find(tag)]).filter(Boolean);
  }
}

async function runBlogScript({ lists = [], posts = [], search = "", respond }) {
  const script = await readFile(new URL("./public/assets/blog.js", import.meta.url), "utf8");
  const document = {
    title: "",
    createElement: (tag) => new FakeElement(tag),
    querySelectorAll: (selector) => (selector === "[data-posts]" ? lists : posts),
  };
  const requests = [];
  runInNewContext(script, {
    document,
    location: { search },
    URLSearchParams,
    AbortSignal,
    fetch: async (path) => { requests.push(path); return respond(path); },
  });
  await new Promise((resolve) => setTimeout(resolve, 0));
  return { document, requests };
}

const json = (payload, status = 200) => new Response(JSON.stringify(payload), { status });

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
  assert.equal(document.title, "A post | App Service Builder Blog");
  assert.equal(post.find("p").filter((node) => /^(One|Two)$/.test(node.textContent)).length, 2);

  const missing = new FakeElement("article");
  await runBlogScript({ posts: [missing], search: "?slug=nope", respond: () => json({ error: "x" }, 404) });
  assert.match(missing.text(), /Post not found/);
});
