# App Service Builder Blog

An Astro blog for App Service Builder. The pages are static; posts come from Azure Cosmos DB
through a small Node.js API mounted at `/api`.

| Component | Path | Source | Role |
| --- | --- | --- | --- |
| `site` | `/` | Astro (`src/`, `public/`) | Static home page (3 latest posts), `/blog/` list and `/blog/post/?slug=` detail |
| `api` | `/api` | `api/` | Read-only JSON API: `/api/health`, `/api/posts?limit=n`, `/api/posts/:slug` |

Builder passes Cosmos connection settings only to server-side code, so the browser never talks to
Cosmos DB. The pages fetch posts from `/api` after load.

## Cosmos DB setup

1. In the app's **Identity** page, turn **System assigned** on and **Save and deploy**. Saving a
   connection does not enable an identity.
2. Grant the app's principal ID a Cosmos DB **native data-plane role** (for example the built-in
   Data Contributor role, `00000000-0000-0000-0000-000000000002`) at the container scope. Ordinary
   Azure RBAC roles do not grant data access.
3. In **Architecture**, add the Cosmos DB for NoSQL connection with the system-assigned identity and
   these runtime variables: `COSMOS_ENDPOINT`, `COSMOS_DATABASE`, `COSMOS_CONTAINER`. Deploy a new
   version after saving; older versions keep their old settings.

Posts are documents in a container partitioned by `/TenantId`:

```json
{ "id": "my-post-slug", "TenantId": "blog", "title": "...", "summary": "...", "body": "Paragraph one.\n\nParagraph two.",
  "author": "...", "publishedAt": "2026-12-10T09:00:00Z", "tags": ["..."], "published": true }
```

`id` is the URL slug (lowercase letters, digits and hyphens). The API reads only the partition named by
`BLOG_TENANT_ID` (default `blog`; set it as a variable if your documents use another `TenantId`), and
ignores posts with `published: false`.

## Deploy to Builder

Builder deploys pushed commits of the connected GitHub repository. `builder.yaml` defines both
components. `/api/health` proves the API process is running, not that it can read Cosmos DB; check
`/api/posts` after deploying.

## Run locally

Use Node.js 24.15.0 or later. Install both packages once:

```sh
npm ci --ignore-scripts
npm ci --ignore-scripts --prefix api
```

Run the API and the Astro dev server in two terminals. The dev server proxies `/api` to
`127.0.0.1:8080`.

```sh
npm run api     # terminal 1
npm run dev     # terminal 2 (or: astro dev --background)
```

With no `COSMOS_ENDPOINT`, the API serves built-in sample posts. To read the real container, sign in
with `az login`, make sure your user has a Cosmos DB data role on the container, then set these before
`npm run api`:

```powershell
$env:COSMOS_ENDPOINT = "https://<account>.documents.azure.com:443/"
$env:COSMOS_DATABASE = "<database>"
$env:COSMOS_CONTAINER = "<container>"
$env:COSMOS_USE_AZURE_CLI = "1"   # local only; deployed code uses the managed identity
npm run api
```

To insert the sample posts into an empty container, run `npm run seed --prefix api` with the same
variables (it only adds missing ids).

Tests: `npm run build && npm test` (static site) and `npm run test:api` (API).

## Learn more

- [Astro documentation](https://docs.astro.build/)
- [App Service Builder documentation](https://builder.appservice.azure.com/docs/)
- [Logo sources and usage notices](public/assets/NOTICE.md)

The supplied Builder mark is stored locally. No external fonts, scripts, telemetry, or logo
downloads are needed to render the pages; post data comes only from this app's `/api`.
