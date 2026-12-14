import { createServer } from "node:http";
import { AzureCliCredential, ManagedIdentityCredential } from "@azure/identity";
import { createHandler } from "./app.mjs";
import { cosmosStore, DEFAULT_TENANT_ID, getContainer, memoryStore } from "./cosmos.mjs";
import { samplePosts } from "./sample-posts.mjs";

const endpoint = process.env.COSMOS_ENDPOINT;
const store = endpoint
  ? cosmosStore(
      getContainer(
        endpoint,
        process.env.COSMOS_USE_AZURE_CLI === "1" ? new AzureCliCredential() : new ManagedIdentityCredential(),
      ),
      process.env.BLOG_TENANT_ID ?? DEFAULT_TENANT_ID,
    )
  : memoryStore(samplePosts);

const host = process.env.HOST ?? "127.0.0.1";
const port = Number(process.env.PORT ?? 8080);
createServer(createHandler(store)).listen(port, host, () => {
  console.log(`Blog API (${store.source}) listening on ${host}:${port}`);
});
