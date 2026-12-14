import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { createHandler } from "./app.mjs";
import { cosmosStore, memoryStore } from "./cosmos.mjs";
import { samplePosts } from "./sample-posts.mjs";

let server;
let origin;

before(async () => {
  server = createServer(createHandler(memoryStore(samplePosts)));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

test("health reports the data source", async () => {
  const response = await fetch(`${origin}/api/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok", source: "memory" });
});

test("list returns newest first, honors limit and omits bodies", async () => {
  const { posts } = await (await fetch(`${origin}/api/posts?limit=3`)).json();
  assert.equal(posts.length, 3);
  assert.ok(posts[0].publishedAt > posts[1].publishedAt && posts[1].publishedAt > posts[2].publishedAt);
  assert.ok(posts.every((post) => !("body" in post)));
});

test("detail returns the post and 404s unknown slugs", async () => {
  const found = await fetch(`${origin}/api/posts/${samplePosts[0].id}`);
  assert.equal(found.status, 200);
  assert.equal((await found.json()).post.id, samplePosts[0].id);
  assert.equal((await fetch(`${origin}/api/posts/missing-post`)).status, 404);
});

test("invalid input and methods are rejected", async () => {
  assert.equal((await fetch(`${origin}/api/posts?limit=0`)).status, 400);
  assert.equal((await fetch(`${origin}/api/posts?limit=abc`)).status, 400);
  assert.equal((await fetch(`${origin}/api/posts/Bad_Slug`)).status, 400);
  assert.equal((await fetch(`${origin}/api/posts`, { method: "POST" })).status, 405);
  assert.equal((await fetch(`${origin}/api/other`)).status, 404);
});

test("store failures return a generic 500", async () => {
  const failing = createServer(createHandler({
    source: "cosmos",
    list: async () => { throw Object.assign(new Error("secret detail"), { code: 403 }); },
  }));
  await new Promise((resolve) => failing.listen(0, "127.0.0.1", resolve));
  const originalError = console.error;
  console.error = () => {};
  try {
    const response = await fetch(`http://127.0.0.1:${failing.address().port}/api/posts`);
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { error: "Unable to load posts." });
  } finally {
    console.error = originalError;
    await new Promise((resolve) => failing.close(resolve));
  }
});

test("cosmos store scopes queries to the tenant partition and hides internals", async () => {
  const calls = [];
  const container = {
    items: {
      query: (spec, options) => {
        calls.push({ spec, options });
        return { fetchAll: async () => ({ resources: [{ id: "a" }] }) };
      },
    },
    item: (id, partitionKey) => ({
      read: async () => ({
        resource: { id, TenantId: partitionKey, title: "T", _rid: "x", _etag: "y", _ts: 1 },
      }),
    }),
  };
  const store = cosmosStore(container, "tenant-1");
  assert.deepEqual(await store.list(3), [{ id: "a" }]);
  assert.deepEqual(calls[0].options, { partitionKey: "tenant-1" });
  assert.deepEqual(calls[0].spec.parameters, [{ name: "@limit", value: 3 }]);
  assert.deepEqual(await store.get("a"), { id: "a", title: "T" });
});
