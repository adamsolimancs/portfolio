"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { musicQuery } from "@/components/home/music-query";
import SpotifyPlayer from "@/components/home/SpotifyPlayer";
import type { MusicProfile } from "@/lib/music";

const MusicPanel = () => {
  const { data: music, isPending } = useQuery(musicQuery);

  if (isPending) return <p>Loading my music.</p>;
  if (!music) return <p>Listening to music is one of the things I enjoy outside of coding.</p>;

  return <MusicDetails music={music} />;
};

const MusicDetails = ({ music }: { music: MusicProfile }) => {
  // Keep the first track, so a background refresh never cuts off a playing song.
  const [track] = useState(music.track);
  const [playerFailed, setPlayerFailed] = useState(false);
  const { topArtists } = music;
  const label = track?.isPlaying ? "Playing right now" : "My top song this month";

  return (
    <div className="space-y-4">
      {track?.spotifyId && !playerFailed ? (
        <div>
          <p className="mb-2 text-[15px]">{label}</p>
          <SpotifyPlayer trackId={track.spotifyId} onError={() => setPlayerFailed(true)} />
        </div>
      ) : track && (
        <div className="flex items-center gap-3">
          {track.image && (
            <img src={track.image} alt="" className="h-12 w-12 rounded-md object-cover" />
          )}
          <p className="min-w-0 leading-snug">
            <span className="block text-[15px]">
              {label}
            </span>
            <span className="block truncate font-semibold">
              {track.title}
              {track.artist && <span className="font-normal"> by {track.artist}</span>}
            </span>
            {track.spotifyId && (
              <a
                href={`https://open.spotify.com/track/${track.spotifyId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[15px] underline underline-offset-4 hover:text-home-accent"
              >
                Play on Spotify
              </a>
            )}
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
    </div>
  );
};

export default MusicPanel;
