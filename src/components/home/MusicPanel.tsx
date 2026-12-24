"use client";

import { useQuery } from "@tanstack/react-query";

import type { MusicProfile } from "@/lib/music";

const fetchMusic = async (): Promise<MusicProfile | null> => {
  const response = await fetch("/api/music");
  if (!response.ok) throw new Error("Music request failed");
  return (await response.json()).music;
};

const number = new Intl.NumberFormat("en-US");

const MusicPanel = () => {
  const { data: music, isPending } = useQuery({
    queryKey: ["music"],
    queryFn: fetchMusic,
    refetchInterval: 45_000,
    staleTime: 30_000,
    retry: 1,
  });

  if (isPending) return <p>Loading my music.</p>;
  if (!music) return <p>Listening to music is one of the things I enjoy outside of coding.</p>;

  const { track, topArtists, streams, hours, profileUrl } = music;

  return (
    <div className="space-y-4">
      {track && (
        <div className="flex items-center gap-3">
          {track.image && (
            <img src={track.image} alt="" className="h-12 w-12 rounded-md object-cover" />
          )}
          <p className="min-w-0 leading-snug">
            <span className="block text-[15px]">
              {track.isPlaying ? "Playing right now" : "My top song from the last 4 weeks"}
            </span>
            <span className="block truncate font-semibold">
              {track.title}
              {track.artist && <span className="font-normal"> by {track.artist}</span>}
            </span>
          </p>
        </div>
      )}

      {topArtists.length > 0 && (
        <div>
          <p className="mb-2 text-[15px]">My all-time top artists</p>
          <ol className="grid max-w-md grid-cols-5 gap-2 sm:gap-3">
            {topArtists.map((artist) => (
              <li key={artist.name} className="min-w-0 text-[11.5px] leading-tight sm:text-[13px]">
                {artist.image && (
                  <img
                    src={artist.image}
                    alt=""
                    className="mb-1.5 aspect-square w-full rounded-full object-cover"
                  />
                )}
                <span className="line-clamp-2 text-center font-semibold" title={artist.name}>
                  {artist.name}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}

      <p className="text-[15px]">
        {streams && hours
          ? `stats.fm has counted ${number.format(streams)} plays and ${number.format(hours)} hours so far. `
          : ""}
        <a
          href={profileUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-4 hover:text-home-accent"
        >
          See my profile
        </a>
      </p>
    </div>
  );
};

export default MusicPanel;
