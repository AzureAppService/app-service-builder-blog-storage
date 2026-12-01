import { getCollection } from 'astro:content';

export async function publishedPosts() {
  const posts = await getCollection('posts', ({ data }) => !data.draft);
  return posts.sort((a, b) => b.data.date.getTime() - a.data.date.getTime() || a.id.localeCompare(b.id));
}

const formatter = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' });
export const formatDate = (date: Date) => formatter.format(date);
export const postUrl = (id: string) => `/posts/${encodeURIComponent(id)}/`;
export const tagUrl = (tag: string) => `/tags/${encodeURIComponent(tag)}/`;
export const tagLabel = (tag: string) => tag.replaceAll('-', ' ');
