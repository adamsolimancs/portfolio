import assert from 'node:assert/strict';
import test from 'node:test';
import { parseMusicProfile } from '../src/lib/music.ts';

const track = (name) => ({
  name,
  artists: [{ name: 'First' }, { name: 'Second' }],
  albums: [{ image: 'https://example.com/album.jpg' }],
});
const empty = { current: null, topTracks: null, artists: null, stats: null };

test('prefers the track that is playing now', () => {
  const music = parseMusicProfile('someone', {
    ...empty,
    current: { item: { isPlaying: true, track: track('Now') } },
    topTracks: { items: [{ track: track('Top') }] },
  });
  assert.deepEqual(music.track, {
    title: 'Now', artist: 'First, Second', image: 'https://example.com/album.jpg', isPlaying: true,
  });
});

test('falls back to the top track when nothing is playing', () => {
  const music = parseMusicProfile('someone', {
    ...empty, current: { item: null }, topTracks: { items: [{ track: track('Top') }] },
  });
  assert.equal(music.track.title, 'Top');
  assert.equal(music.track.isPlaying, false);
});

test('reads top artists and lifetime totals', () => {
  const music = parseMusicProfile('some one', {
    ...empty,
    artists: { items: [{ streams: 12, artist: { name: 'A', image: 'http://insecure' } }, { artist: {} }] },
    stats: { items: { count: 100, durationMs: 7_200_000 } },
  });
  assert.deepEqual(music.topArtists, [{ name: 'A', image: null, streams: 12 }]);
  assert.equal(music.streams, 100);
  assert.equal(music.hours, 2);
  assert.equal(music.profileUrl, 'https://stats.fm/some%20one');
});

test('returns nothing when every endpoint is private, down or malformed', () => {
  assert.equal(parseMusicProfile('someone', empty), null);
  assert.equal(parseMusicProfile('someone', { current: 'x', topTracks: [], artists: { items: 4 }, stats: 1 }), null);
});
