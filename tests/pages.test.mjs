// Checks the pages of a running site:
//   SITE_URL=http://localhost:3000 node --test tests/pages.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

const site = process.env.SITE_URL?.replace(/\/$/, '');
const options = { skip: site ? false : 'set SITE_URL to a running site', timeout: 30_000 };

const open = async (path) => {
  const response = await fetch(site + path);
  assert.equal(response.status, 200, path);
  return response;
};

test('the game page shows its menu and the loading ball before any script runs', options, async () => {
  const html = await (await open('/basketball')).text();
  assert.match(html, /<title>[^<]*Basketball at the Garden/);
  assert.match(html, /Down 20 with a minute left/);
  assert.match(html, /class="loading-ball"/);
  assert.match(html, /Loading the arena/);
});

test('the game page keeps its disclaimer and the credit its license asks for', options, async () => {
  const html = await (await open('/basketball')).text();
  assert.match(html, /Not affiliated with the Knicks, the NBA or Madison Square Garden/);
  assert.match(html, /100STYLE/);
  assert.match(html, /creativecommons\.org\/licenses\/by\/4\.0/);
});

test('the files the game page preloads are there', options, async () => {
  const html = await (await open('/basketball')).text();
  const files = new Set([...html.matchAll(/<link[^>]+href="(\/game\/[^"]+)"/g)].map((match) => match[1]));
  assert.ok(files.has('/game/player/player.glb'), 'the player model is not preloaded');
  for (const path of files) await (await open(path)).arrayBuffer();
});

test('the homepage does not ask for any game files', options, async () => {
  const html = await (await open('/')).text();
  assert.match(html, /basketball/);
  assert.doesNotMatch(html, /"\/game\//);
});

test('the sitemap lists the game', options, async () => {
  assert.match(await (await open('/sitemap.xml')).text(), /\/basketball<\/loc>/);
});
