import type { APIRoute } from 'astro';
import rss from '@astrojs/rss';
import { site } from '../site';
import { postUrl, publishedPosts } from '../lib/posts';

export const GET: APIRoute = async ({ request }) => rss({
  title: site.title,
  description: site.description,
  site: process.env.SITE_URL || new URL(request.url).origin,
  items: (await publishedPosts()).map(({ id, data }) => ({
    title: data.title,
    description: data.description,
    pubDate: data.date,
    link: postUrl(id),
    categories: data.tags,
  })),
});
