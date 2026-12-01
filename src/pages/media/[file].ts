import type { APIRoute } from 'astro';
import { getMediaConfiguration, mediaBlob } from '../../lib/media';
import { publishedPosts } from '../../lib/posts';

const mimeTypes = new Map([
  ['png', 'image/png'], ['jpg', 'image/jpeg'], ['jpeg', 'image/jpeg'],
  ['webp', 'image/webp'], ['avif', 'image/avif'],
]);
const maximumBytes = 8 * 1024 * 1024;
const failure = (status: number, message: string) => new Response(message, {
  status, headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' },
});

export const GET: APIRoute = async ({ params }) => {
  const file = params.file ?? '';
  const mimeType = mimeTypes.get(file.split('.').at(-1) ?? '');
  if (!mimeType || !(await publishedPosts()).some(({ data }) => data.cover?.file === file || data.media.includes(file))) {
    return failure(404, 'Media not found.');
  }

  const settings = getMediaConfiguration();
  if (settings.status === 'missing') return failure(503, 'Post media is not configured.');
  if (settings.status === 'invalid') {
    console.error('Invalid Blob Storage media configuration.');
    return failure(503, 'Post media is unavailable.');
  }

  try {
    const blob = mediaBlob(settings, file);
    const abortSignal = AbortSignal.timeout(8000);
    const { contentLength, etag, contentType } = await blob.getProperties({ abortSignal });
    if (!etag || !contentLength || contentLength > maximumBytes || contentType !== mimeType) {
      console.error('Post media has an invalid size or content type.');
      return failure(502, 'Post media is unavailable.');
    }
    const bytes = await blob.downloadToBuffer(0, contentLength, { abortSignal, conditions: { ifMatch: etag } });
    return new Response(new Uint8Array(bytes), {
      headers: { 'Content-Type': mimeType, 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' },
    });
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 404) return failure(404, 'Media not found.');
    console.error('Post media read failed.', { status, error: error instanceof Error ? error.name : 'Unknown' });
    return failure(502, 'Post media is unavailable.');
  }
};
