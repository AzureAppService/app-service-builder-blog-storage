# Fieldnotes — Astro blog starter

A compact, public journal with Markdown posts, tag archives and RSS. The posts live in the source; a private Azure Blob Storage container provides the images via the app's managed identity. The journal runs without storage and displays a placeholder on entries with an unconfigured cover.

[Open the hosted demo](https://fieldnotes-blog-blob-90d496da.app.westus2.builderapps.dev)

## Run locally

Use Git, Node.js 24, and npm. Clone the starter and install its locked dependencies:

```sh
git clone https://github.com/AzureAppService/app-service-builder-blog-storage.git
cd app-service-builder-blog-storage
npm ci
```

Start the development server and open `http://127.0.0.1:4321/`:

```sh
npm run dev
```

Stop the server with Ctrl+C, then build and test:

```sh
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

### Prerequisites and first deployment

Install the [latest Builder CLI](https://builder.appservice.azure.com/docs/quickstarts/builder-cli/#install-the-cli). Use the Azure CLI (`az`), `curl`, `unzip`, and Bash for the commands below. You need an Azure public-cloud dev/test subscription, permission to create a resource group, a storage account and a Builder app, and permission to assign Azure roles on the container (or an administrator who can make those assignments). Sign in to Azure CLI, Builder CLI, and the [Builder portal](https://builder.appservice.azure.com/) in the same tenant.

From the clone, commit any customizations you want to deploy. Don't commit `.env`, credentials, or build outputs. Use the [prepared-manifest CLI flow](https://builder.appservice.azure.com/docs/guides/deploy-zip-source/#deploy-the-zip): extract the manifest from the archive so the separate upload has exactly the same bytes as the root `builder.yaml`. ZIP-only uploads are not ready for use in the shared preview.

Choose a new resource group and an unused app name. Run the commands as one block: deployment only runs if resource group creation, app creation, and packaging succeed.

```sh
SUBSCRIPTION='<your Azure subscription ID>'
RG='<new dedicated dev/test resource group name>'
APP='<your Builder app name>'
REGION='westus2'
ZIP='../fieldnotes-storage-source.zip'
MANIFEST='../fieldnotes-storage-source.builder.yaml'

az login &&
builder login &&
az group create --subscription "$SUBSCRIPTION" --name "$RG" --location "$REGION" &&
builder app create --name "$APP" --subscription "$SUBSCRIPTION" \
  --resource-group "$RG" --location "$REGION" --json &&
git archive --format=zip --output="$ZIP" HEAD &&
unzip -p "$ZIP" builder.yaml > "$MANIFEST" &&
builder app deploy --name "$APP" --subscription "$SUBSCRIPTION" \
  --resource-group "$RG" --source-archive "$ZIP" --manifest "$MANIFEST" --json
```

Choose a [supported region](https://builder.appservice.azure.com/docs/resources/regions/) with Node.js 24 (the example uses West US 2) and wait for `Succeeded`. Open the app in the Builder portal. For a public blog, set [visitor authentication](https://builder.appservice.azure.com/docs/guides/authentication/) to **Disabled** if your tenant allows public access. The homepage should load and show **Media isn’t configured yet**.

On **Identity**, turn on **System assigned**, use **Save only** to keep the current version until storage is configured, and copy the identity's **Object (principal) ID**. This workload identity for Blob requests is separate from visitor authentication.

### Provision and seed Blob Storage

Builder's Connections wizard selects existing resources; it does not create the account or container. In the same shell and from the clone, create a dedicated account and private container. The standard public-cloud Blob HTTPS endpoint must be reachable by both Builder and your upload client. This dev/test example leaves network access to the public endpoint enabled but denies anonymous Blob requests and Shared Key authorization. If your organization disallows this topology, ask your administrator for a supported network path; a private endpoint alone does not give Builder a route.

```sh
ACCOUNT='<globally unique name, 3-24 lowercase letters and digits>'
CONTAINER='post-media'

az storage account create --subscription "$SUBSCRIPTION" --resource-group "$RG" \
  --name "$ACCOUNT" --location "$REGION" --kind StorageV2 --sku Standard_LRS \
  --https-only true --min-tls-version TLS1_2 --allow-blob-public-access false \
  --allow-shared-key-access false --public-network-access Enabled --default-action Allow

ACCOUNT_ID=$(az storage account show --subscription "$SUBSCRIPTION" \
  --resource-group "$RG" --name "$ACCOUNT" --query id --output tsv)
az storage container-rm create --subscription "$SUBSCRIPTION" \
  --storage-account "$ACCOUNT_ID" --name "$CONTAINER" --public-access off
SCOPE="$ACCOUNT_ID/blobServices/default/containers/$CONTAINER"
```

Grant the Builder identity **Storage Blob Data Reader** on that container only. For the one-time upload, use a different identity: the commands below grant the signed-in Entra user **Storage Blob Data Contributor** on the same container. Skip the uploader grant if that user already has sufficient Blob data permissions. Have your administrator run the role assignment commands if you're not allowed to assign roles.

```sh
APP_PRINCIPAL_ID='<Object (principal) ID from the Builder Identity page>'
az role assignment create --subscription "$SUBSCRIPTION" --scope "$SCOPE" \
  --assignee-object-id "$APP_PRINCIPAL_ID" --assignee-principal-type ServicePrincipal \
  --role 'Storage Blob Data Reader'

UPLOADER_ID=$(az ad signed-in-user show --query id --output tsv)
az role assignment create --subscription "$SUBSCRIPTION" --scope "$SCOPE" \
  --assignee-object-id "$UPLOADER_ID" --assignee-principal-type User \
  --role 'Storage Blob Data Contributor'
```

Allow time for Azure RBAC to propagate, then upload the checked-in sample image with Entra authentication. Do not use a key, SAS URL, or connection string.

```sh
az storage blob upload --subscription "$SUBSCRIPTION" --auth-mode login \
  --account-name "$ACCOUNT" --container-name "$CONTAINER" \
  --name afternoon.png --file sample-media/afternoon.png --content-type image/png
```

### Connect and verify the deployed app

1. In Builder, open **Architecture → Add connection → Blob Storage**. Select the storage account and container you created. Under **Authentication**, select the app's **system-assigned managed identity**. Review the mappings before saving:

   | Connection setting | Runtime variable | Value |
   | --- | --- | --- |
   | Account URL | `AZURE_STORAGE_ACCOUNT_URL` | `https://<account>.blob.core.windows.net/` |
   | Container | `AZURE_STORAGE_CONTAINER` | `post-media` |

   Save the named connection. Do not add these two connection-owned settings as manual variables. See [Builder Connections](https://builder.appservice.azure.com/docs/guides/connect-to-services/).
2. Copy the app's public HTTPS origin from **Overview**, and set `SITE_URL` to that origin in **Variables** so RSS links to the deployed host. [Deploy the saved configuration](https://builder.appservice.azure.com/docs/guides/deploy-zip-source/#deploy-configuration-changes) with **Save and deploy** or this command:

   ```sh
   builder app deploy --name "$APP" --subscription "$SUBSCRIPTION" \
     --resource-group "$RG" --active-source
   ```

   This rebuilds the active ZIP with the current connection and variables; reactivating an older version does not. If Builder reports `AppVersionSourceUploadRequired`, confirm the app name and resource group, then rerun only the `builder app deploy` command above that includes both `--source-archive` and `--manifest`. Wait for the new deployment to succeed.
3. From the repository root, substitute your public HTTPS origin and check that the app serves the uploaded bytes. The first command should show HTTP `200` and `Content-Type: image/png`; `cmp` should exit successfully without output.

   ```sh
   SITE_URL='https://<your-app-host>'
   curl -fsS -D - -o /dev/null "$SITE_URL/media/afternoon.png"
   curl -fsS "$SITE_URL/media/afternoon.png" | cmp sample-media/afternoon.png -
   ```

   Reload the homepage to see the image and confirm `/rss.xml` links to your host. If the media check fails, verify the connection is on the active version, the app principal has the container-scoped reader role, and the blob exists with the right filename and content type. Check Builder runtime logs and allow time for role propagation. `/health` checks the app process, not Storage access.

### Costs, security, and cleanup

Use dev/test resources only. Check [Azure Blob Storage pricing](https://azure.microsoft.com/pricing/details/storage/blobs/) for storage, requests, and transfer charges. Although the container is private, the app intentionally serves published images to blog visitors. Keep sensitive and unpublished assets in a separate container.

When you're finished, remove any temporary uploader assignment you added. If the resource group was created solely for this walkthrough, verify it contains only your test resources before deleting it in Azure Portal. If you used a shared group, delete only the app and storage resources you created; do not delete the group or unrelated resources.
