import { AzureCliCredential } from "@azure/identity";
import { cosmosStore, DEFAULT_TENANT_ID, getContainer } from "../cosmos.mjs";
import { samplePosts } from "../sample-posts.mjs";

const endpoint = process.env.COSMOS_ENDPOINT;
if (!endpoint) {
  console.error("Set COSMOS_ENDPOINT, COSMOS_DATABASE and COSMOS_CONTAINER, then sign in with az login.");
  process.exit(1);
}

const store = cosmosStore(
  getContainer(endpoint, new AzureCliCredential()),
  process.env.BLOG_TENANT_ID ?? DEFAULT_TENANT_ID,
);

for (const post of samplePosts) {
  await store.upsert({ ...post, published: true });
}
console.log(`Upserted ${samplePosts.length} sample post(s).`);
