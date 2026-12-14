import { CosmosClient, type Container } from "@azure/cosmos";
import type { TokenCredential } from "@azure/identity";
import type { Post, PostStore } from "./types.ts";

export const DEFAULT_TENANT_ID = "blog";

export function getContainer(endpoint: string, aadCredentials: TokenCredential): Container {
  const url = new URL(endpoint);
  if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" ||
      url.search || url.hash) {
    throw new Error("COSMOS_ENDPOINT must be the HTTPS Cosmos DB account endpoint.");
  }
  const database = process.env.COSMOS_DATABASE;
  const container = process.env.COSMOS_CONTAINER;
  if (!database || !container) {
    throw new Error("COSMOS_DATABASE and COSMOS_CONTAINER must be set with COSMOS_ENDPOINT.");
  }
  return new CosmosClient({ endpoint: url.origin, aadCredentials }).database(database).container(container);
}

const summaryFields = "c.id, c.title, c.summary, c.author, c.publishedAt, c.tags";
const isPublished = "(NOT IS_DEFINED(c.published) OR c.published = true)";

// The container's partition key is /TenantId, so every operation is scoped to one tenant value.
export function cosmosStore(container: Container, tenantId = DEFAULT_TENANT_ID): PostStore & {
  upsert(post: Post): Promise<void>;
  has(slug: string): Promise<boolean>;
} {
  return {
    source: "cosmos",
    async list(limit) {
      const { resources } = await container.items.query(
        {
          query: `SELECT ${summaryFields} FROM c WHERE ${isPublished} ORDER BY c.publishedAt DESC OFFSET 0 LIMIT @limit`,
          parameters: [{ name: "@limit", value: limit }],
        },
        { partitionKey: tenantId },
      ).fetchAll();
      return resources;
    },
    async get(slug) {
      const { resource } = await container.item(slug, tenantId).read();
      if (!resource || resource.published === false) return undefined;
      const { _rid, _self, _etag, _attachments, _ts, TenantId, blogId, ...post } = resource;
      return post;
    },
    async upsert(post: Post) {
      // The container has a unique key on /blogId, so each post needs its own value.
      await container.items.upsert({ ...post, blogId: post.id, TenantId: tenantId });
    },
    async has(slug: string) {
      const { resource } = await container.item(slug, tenantId).read();
      return Boolean(resource);
    },
  };
}

export function memoryStore(posts: Post[]): PostStore {
  const sorted = [...posts].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  return {
    source: "memory",
    async list(limit) {
      return sorted.slice(0, limit).map(({ body, ...summary }) => summary);
    },
    async get(slug) {
      return sorted.find((post) => post.id === slug);
    },
  };
}
