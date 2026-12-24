export type MusicTrack = {
  title: string;
  artist: string;
  image: string | null;
  isPlaying: boolean;
};

export type MusicArtist = {
  name: string;
  image: string | null;
  streams: number | null;
};

export type MusicProfile = {
  profileUrl: string;
  track: MusicTrack | null;
  topArtists: MusicArtist[];
  streams: number | null;
  hours: number | null;
};

// stats.fm does not publish a stable schema, so every field is read defensively.
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : {};
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const text = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const count = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
const imageUrl = (value: unknown) => {
  const url = text(value);
  return url?.startsWith("https://") ? url : null;
};

const parseTrack = (item: unknown, isPlaying: boolean): MusicTrack | null => {
  const track = record(record(item).track);
  const title = text(track.name);
  if (!title) return null;

  return {
    title,
    artist: list(track.artists)
      .map((artist) => text(record(artist).name))
      .filter(Boolean)
      .join(", "),
    image: imageUrl(record(list(track.albums)[0]).image),
    isPlaying,
  };
};

export const parseMusicProfile = (
  username: string,
  responses: { current: unknown; topTracks: unknown; artists: unknown; stats: unknown },
): MusicProfile | null => {
  const current = record(responses.current).item;
  const track =
    parseTrack(current, record(current).isPlaying !== false) ??
    parseTrack(list(record(responses.topTracks).items)[0], false);

  const topArtists = list(record(responses.artists).items)
    .map((item) => ({
      name: text(record(record(item).artist).name),
      image: imageUrl(record(record(item).artist).image),
      streams: count(record(item).streams),
    }))
    .filter((artist): artist is MusicArtist => Boolean(artist.name))
    .slice(0, 5);

  const stats = record(record(responses.stats).items);
  const streams = count(stats.count);
  const duration = count(stats.durationMs);

  if (!track && topArtists.length === 0 && !streams) return null;

  return {
    profileUrl: `https://stats.fm/${encodeURIComponent(username)}`,
    track,
    topArtists,
    streams,
    hours: duration ? Math.round(duration / 3_600_000) : null,
  };
};
