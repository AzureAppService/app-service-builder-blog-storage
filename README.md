# Fieldnotes — Astro blog starter

A compact, public journal with Markdown posts, tag archives and RSS. The posts live in the source; a private Azure Blob Storage container provides the images via the app's managed identity. The journal runs without storage and displays a placeholder on entries with an unconfigured cover.

[Open the hosted demo](https://fieldnotes-blog-blob-90d496da.app.westus2.builderapps.dev)

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
npm run lint
npm run build
npm test
```

`npm test` exercises the built server over HTTP without Azure. After building, `HOST=0.0.0.0 PORT=8080 npm start` runs the production output. The live Blob connection requires the deployed managed identity; local development does not use a developer credential or a connection string as a fallback.

## Make it yours

- Change the name, homepage headline and short descriptions in `src/site.ts`. Use `src/styles/global.css` to change the palette and type.
- Add or replace files in `src/content/posts/`. The filename becomes the post URL. Use `YYYY-MM-DD` dates, lowercase hyphenated tags and `draft: true` to keep unfinished posts out of the blog and feed. See the included entries for the available frontmatter.
- Upload images to the private media container. Set `cover.file` and `cover.alt` in frontmatter. For inline images, add each filename to the post's `media` list and use Markdown like `![Caption](/media/my-photo.jpg)`. Only filenames referenced by published posts can be read through the app. Use flat, lowercase hyphenated filenames and PNG, JPEG, WebP or AVIF with matching blob content types, up to 8 MiB each. The example cover uses a 3:2 image.
- Set `SITE_URL` to your public HTTPS origin as a runtime variable when deploying; RSS uses it for absolute links. Without it, the feed falls back to the local origin for development.

## Deploy on App Service Builder

Use the [Builder ZIP or local source flow](https://builder.appservice.azure.com/docs/guides/deploy-zip-source/), or connect your new repository. Keep `builder.yaml` at the source root, and exclude `node_modules`, `dist`, `.astro` and `.env` from ZIP uploads. Builder installs dependencies, builds for Node.js 24 and checks `/health` on port 8080. Set Builder [visitor authentication](https://builder.appservice.azure.com/docs/guides/authentication/) to **Disabled** for this public blog. Once Builder reports the public URL, save it as `SITE_URL`; you can deploy that change together with the storage connection below.

### Connect Blob Storage after deploying

1. Create a general-purpose v2 storage account and a private Blob container (for example `post-media`) reachable over HTTPS by Builder. Disable anonymous access and shared-key access. With an authorized Entra upload identity, upload `sample-media/afternoon.png` as `afternoon.png` with content type `image/png`.
2. Enable the app's **system-assigned managed identity** on its **Identity** page. This is the workload identity, not visitor sign-in; leave visitor authentication off. Grant it **Storage Blob Data Reader** scoped to the container, not the account or resource group.
3. In **Architecture → Add connection**, choose **Blob Storage**, select the account and container, and select the system-assigned identity. Map the Blob endpoint to `AZURE_STORAGE_ACCOUNT_URL` (standard Azure public-cloud Blob endpoint, such as `https://example.blob.core.windows.net`) and the container to `AZURE_STORAGE_CONTAINER`. Do not enter a key, SAS URL or connection string. Save the connection and deploy the source again so the new version picks up the runtime configuration.
4. Open `/media/afternoon.png` on the deployed site and confirm it returns `200` with `Content-Type: image/png`; then reload the homepage. If media is unavailable, check the deployed version, container assignment, blob content type and runtime logs. Azure RBAC grants can take time to propagate. A successful `/health` only means the journal process is healthy.

Although the container is private, published images are intentionally public through the blog. Keep unpublished or sensitive assets in a separate container.
