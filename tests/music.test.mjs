import assert from 'node:assert/strict';
import test from 'node:test';
import { parseMusicProfile } from '../src/lib/music.ts';

const track = (name) => ({
  name,
  artists: [{ name: 'First' }, { name: 'Second' }],
  albums: [{ image: 'https://example.com/album.jpg' }],
  externalIds: { spotify: ['2B4UgX0gZrp6y6k6ox2KX7'] },
});
const empty = { current: null, topTracks: null, artists: null };

test('prefers the track that is playing now', () => {
  const music = parseMusicProfile({
    ...empty,
    current: { item: { isPlaying: true, track: track('Now') } },
    topTracks: { items: [{ track: track('Top') }] },
  });
  assert.deepEqual(music.track, {
    title: 'Now', artist: 'First, Second', image: 'https://example.com/album.jpg', isPlaying: true,
    spotifyId: '2B4UgX0gZrp6y6k6ox2KX7',
  });
});

test('falls back to the top track when nothing is playing', () => {
  const music = parseMusicProfile({
    ...empty, current: { item: null }, topTracks: { items: [{ track: track('Top') }] },
  });
  assert.equal(music.track.title, 'Top');
  assert.equal(music.track.isPlaying, false);
});

test('reads top artists', () => {
  const music = parseMusicProfile({
    ...empty,
    artists: { items: [{ streams: 12, artist: { name: 'A', image: 'http://insecure' } }, { artist: {} }] },
  });
  assert.deepEqual(music.topArtists, [{ name: 'A', image: null, streams: 12 }]);
});

test('returns nothing when every endpoint is private, down or malformed', () => {
  assert.equal(parseMusicProfile(empty), null);
  assert.equal(parseMusicProfile({ current: 'x', topTracks: [], artists: { items: 4 } }), null);
});

test('ignores a malformed Spotify id', () => {
  const music = parseMusicProfile({
    ...empty, topTracks: { items: [{ track: { ...track('Top'), externalIds: { spotify: ['../bad'] } } }] },
  });
  assert.equal(music.track.spotifyId, null);
});
