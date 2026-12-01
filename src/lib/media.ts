import { ManagedIdentityCredential } from '@azure/identity';
import { BlobServiceClient } from '@azure/storage-blob';

export function getMediaConfiguration() {
  const endpoint = process.env.AZURE_STORAGE_ACCOUNT_URL?.trim();
  const container = process.env.AZURE_STORAGE_CONTAINER?.trim();
  if (!endpoint && !container) return { status: 'missing' } as const;
  if (!endpoint || !/^https:\/\/[a-z0-9]{3,24}\.blob\.core\.windows\.net\/?$/.test(endpoint)
    || !container || !/^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){1,61}[a-z0-9]$/.test(container)) {
    return { status: 'invalid' } as const;
  }
  return { status: 'ready', endpoint, container } as const;
}

type Settings = Extract<ReturnType<typeof getMediaConfiguration>, { status: 'ready' }>;
let client: BlobServiceClient | undefined;

export function mediaBlob(settings: Settings, file: string) {
  client ??= new BlobServiceClient(settings.endpoint, new ManagedIdentityCredential(), {
    retryOptions: { maxTries: 2 },
  });
  return client.getContainerClient(settings.container).getBlobClient(file);
}
