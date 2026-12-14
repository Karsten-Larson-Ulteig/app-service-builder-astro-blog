import type { IncomingMessage, ServerResponse } from "node:http";
import type { PostStore } from "./types.ts";

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function send(response: ServerResponse, status: number, payload: unknown, cacheControl = "no-store"): void {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": cacheControl,
    "x-content-type-options": "nosniff",
  });
  response.end(body);
}

function parseLimit(value: string | null): number | undefined {
  if (value === null) return 20;
  if (!/^\d+$/.test(value)) return undefined;
  const limit = Number(value);
  return limit >= 1 && limit <= 50 ? limit : undefined;
}

export function createHandler(store: PostStore) {
  return async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.setHeader("allow", "GET, HEAD");
      return send(response, 405, { error: "Method not allowed." });
    }
    const url = new URL(request.url ?? "/", "http://localhost");
    const path = url.pathname.replace(/\/+$/, "") || "/";
    try {
      if (path === "/api/health") {
        return send(response, 200, { status: "ok", source: store.source });
      }
      if (path === "/api/posts") {
        const limit = parseLimit(url.searchParams.get("limit"));
        if (!limit) return send(response, 400, { error: "limit must be an integer from 1 to 50." });
        return send(response, 200, { posts: await store.list(limit) }, "public, max-age=30");
      }
      const match = path.match(/^\/api\/posts\/([^/]+)$/);
      if (match) {
        const slug = decodeURIComponent(match[1]);
        if (slug.length > 100 || !slugPattern.test(slug)) {
          return send(response, 400, { error: "Invalid post slug." });
        }
        const post = await store.get(slug);
        if (!post) return send(response, 404, { error: "Post not found." });
        return send(response, 200, { post }, "public, max-age=30");
      }
      return send(response, 404, { error: "Not found." });
    } catch (error) {
      const { code, statusCode, name } = (error ?? {}) as { code?: unknown; statusCode?: unknown; name?: unknown };
      console.error(`Request failed: ${code ?? statusCode ?? name ?? "error"}`);
      return send(response, 500, { error: "Unable to load posts." });
    }
  };
}
