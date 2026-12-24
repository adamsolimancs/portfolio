import "server-only";

import { parseMusicProfile, type MusicProfile } from "@/lib/music";

const API_URL = "https://api.stats.fm/api/v1/users";
const NOW_SECONDS = 30;
const HISTORY_SECONDS = 60 * 60;

const read = async (path: string, revalidate: number): Promise<unknown> => {
  try {
    const response = await fetch(`${API_URL}/${path}`, {
      next: { revalidate },
      signal: AbortSignal.timeout(6000),
    });
    return response.ok ? await response.json() : null;
  } catch {
    // One slow or private endpoint should not hide the others.
    return null;
  }
};

export const getMusicProfile = async (): Promise<MusicProfile | null> => {
  const username = process.env.STATSFM_USERNAME?.trim();
  if (!username) return null;

  const user = encodeURIComponent(username);
  const [current, topTracks, artists, stats] = await Promise.all([
    read(`${user}/streams/current`, NOW_SECONDS),
    read(`${user}/top/tracks?range=weeks&limit=1`, HISTORY_SECONDS),
    read(`${user}/top/artists?range=lifetime&limit=5`, HISTORY_SECONDS),
    read(`${user}/streams/stats?range=lifetime`, HISTORY_SECONDS),
  ]);

  return parseMusicProfile(username, { current, topTracks, artists, stats });
};
