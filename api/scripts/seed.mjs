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

let created = 0;
for (const post of samplePosts) {
  if (await store.has(post.id)) continue;
  await store.upsert({ ...post, published: true });
  created += 1;
}
console.log(`Seeded ${created} missing post(s); ${samplePosts.length - created} already existed.`);
