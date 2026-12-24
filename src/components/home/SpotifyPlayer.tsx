"use client";

import { useEffect, useRef } from "react";

type SpotifyController = {
  addListener: (event: "ready", listener: () => void) => void;
  play: () => void;
  destroy: () => void;
};
type SpotifyApi = {
  createController: (
    element: HTMLElement,
    options: { uri: string; width: string; height: number },
    callback: (controller: SpotifyController) => void,
  ) => void;
};

declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: SpotifyApi) => void;
  }
}

const HEIGHT = 80;
const READY_TIMEOUT_MS = 8000;
let apiPromise: Promise<SpotifyApi> | null = null;

const loadApi = () => {
  apiPromise ??= new Promise<SpotifyApi>((resolve, reject) => {
    window.onSpotifyIframeApiReady = resolve;
    const script = document.createElement("script");
    script.src = "https://open.spotify.com/embed/iframe-api/v1";
    script.async = true;
    script.onerror = () => {
      apiPromise = null;
      script.remove();
      reject(new Error("Spotify player failed to load"));
    };
    document.body.append(script);
  });
  return apiPromise;
};

/** Fetches Spotify's script early. A failure is ignored here and retried by the player. */
export const preloadSpotify = () => {
  loadApi().catch(() => {});
};

/** Spotify's own player. It starts on its own where the browser allows it, and stops when removed. */
const SpotifyPlayer = ({ trackId, onError }: { trackId: string; onError: () => void }) => {
  const container = useRef<HTMLDivElement>(null);
  const handleError = useRef(onError);

  useEffect(() => {
    let active = true;
    let controller: SpotifyController | null = null;
    const host = container.current;
    const fail = () => active && handleError.current();
    // Ad blockers can drop the player without any error, so stop waiting after a while.
    const timeout = window.setTimeout(fail, READY_TIMEOUT_MS);

    loadApi()
      .then((api) => {
        if (!active || !host) return;
        // Spotify replaces this element with its iframe, so React must not own it.
        const target = document.createElement("div");
        host.replaceChildren(target);
        api.createController(
          target,
          { uri: `spotify:track:${trackId}`, width: "100%", height: HEIGHT },
          (created) => {
            if (!active) return created.destroy();
            controller = created;
            created.addListener("ready", () => {
              window.clearTimeout(timeout);
              if (active) created.play();
            });
          },
        );
      })
      .catch(fail);

    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller?.destroy();
      host?.replaceChildren();
    };
  }, [trackId]);

  return <div ref={container} className="max-w-md overflow-hidden rounded-xl" style={{ height: HEIGHT }} />;
};

export default SpotifyPlayer;
