import type { Post } from "./types.ts";

export const samplePosts: Post[] = [
  {
    id: "welcome-to-field-notes",
    title: "Welcome to Field Notes",
    summary: "What to expect: short, practical write-ups from building and running small web apps.",
    author: "Blog team",
    publishedAt: "2026-12-10T09:00:00Z",
    tags: ["meta", "azure"],
    body: "Field Notes collects short write-ups from building and running small web apps.\n\nPushing to the connected branch builds the site and the small API that reads posts from Azure Cosmos DB.",
  },
  {
    id: "static-site-plus-api",
    title: "A static site with a small API",
    summary: "Why the pages are static and the post data comes from a separate /api component.",
    author: "Blog team",
    publishedAt: "2026-12-08T09:00:00Z",
    tags: ["web", "architecture"],
    body: "The platform passes connection settings only to server-side code.\n\nThe pages stay static, and a Node API component reads Cosmos DB with the app's managed identity.",
  },
  {
    id: "managed-identity-no-secrets",
    title: "No secrets with managed identity",
    summary: "The API reaches Cosmos DB through Microsoft Entra, with no keys stored anywhere.",
    author: "Blog team",
    publishedAt: "2026-12-05T09:00:00Z",
    tags: ["security", "cosmos-db"],
    body: "Local key authentication is disabled on the account.\n\nThe app's identity holds a Cosmos DB data-plane role scoped to the blog container.",
  },
  {
    id: "running-locally",
    title: "Running the blog locally",
    summary: "Use az login and the same API code to read real posts from your own machine.",
    author: "Blog team",
    publishedAt: "2026-12-02T09:00:00Z",
    tags: ["local-dev"],
    body: "Without COSMOS_ENDPOINT the API serves these sample posts.\n\nWith it set and COSMOS_USE_AZURE_CLI=1, the API uses your az login to read the real container.",
  },
];
