import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout } from 'node:timers/promises';
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';

let server;
let origin;
const env = { ...process.env, HOST: '127.0.0.1' };
delete env.SITE_URL;
delete env.AZURE_STORAGE_ACCOUNT_URL;
delete env.AZURE_STORAGE_CONTAINER;

before(async () => {
  const socket = createServer().listen(0, env.HOST);
  await once(socket, 'listening');
  env.PORT = String(socket.address().port);
  await new Promise((resolve, reject) => socket.close((error) => error ? reject(error) : resolve()));
  origin = `http://${env.HOST}:${env.PORT}`;
  server = spawn(process.execPath, ['dist/server/entry.mjs'], { env, stdio: 'inherit' });
  for (let attempt = 0; attempt < 50 && server.exitCode === null; attempt++) {
    const response = await fetch(`${origin}/health`).catch(() => undefined);
    if (response?.ok && await response.text() === 'OK\n') return;
    await setTimeout(100);
  }
  assert.fail('Built blog did not become ready; run npm run build before npm test.');
});

after(async () => {
  if (server?.exitCode === null && server.signalCode === null) {
    const exited = once(server, 'exit');
    server.kill();
    await exited;
  }
});

test('homepage and Markdown article work before Blob Storage is connected', async () => {
  const home = await fetch(origin);
  assert.equal(home.status, 200);
  const html = await home.text();
  assert.match(html, /href="\/posts\/a-small-corner-of-the-web\/"/);
  assert.match(html, /Media isn’t configured yet/);
  assert.doesNotMatch(html, /<img[^>]+\/media\//);
  const post = await fetch(`${origin}/posts/a-small-corner-of-the-web/`);
  assert.equal(post.status, 200);
  assert.match(await post.text(), /Start with one thing worth saving/);
  assert.equal((await fetch(`${origin}/media/afternoon.png`)).status, 503);
  assert.equal((await fetch(`${origin}/media/not-published.png`)).status, 404);
});

test('tag archives filter posts and RSS contains absolute article links', async () => {
  const tag = await fetch(`${origin}/tags/writing/`);
  assert.equal(tag.status, 200);
  const text = await tag.text();
  assert.match(text, /A home for small ideas/);
  assert.doesNotMatch(text, /Designing for the second visit/);
  for (const path of ['/tags/missing/', '/posts/missing/']) {
    assert.equal((await fetch(`${origin}${path}`)).status, 404);
  }
  const feed = await fetch(`${origin}/rss.xml`);
  assert.equal(feed.status, 200);
  assert.match(feed.headers.get('content-type'), /xml/);
  const xml = await feed.text();
  assert.ok(xml.includes(`${origin}/posts/a-small-corner-of-the-web/`), xml);
});
