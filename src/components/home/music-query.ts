import { queryOptions } from "@tanstack/react-query";

import type { MusicProfile } from "@/lib/music";

const fetchMusic = async (): Promise<MusicProfile | null> => {
  const response = await fetch("/api/music");
  if (!response.ok) throw new Error("Music request failed");
  return (await response.json()).music;
};

export const musicQuery = queryOptions({
  queryKey: ["music"],
  queryFn: fetchMusic,
  staleTime: 30_000,
  retry: 1,
});
