# App Service Builder Blog

A blog built with Astro and deployed through App Service Builder. Static pages at `/` show the
three latest posts, a full post list and a post detail view. Posts are read from Azure Cosmos DB for
NoSQL by a small read-only Node.js API at `/api` that authenticates with the app's managed identity.

There is no authoring UI, comments, visitor accounts, telemetry or in-browser editing. Posts are
managed directly in Cosmos DB (or seeded with the API's seed script).
