import { preload } from "react-dom";

export const PLAYER_FILES = {
  model: "/game/player/player.glb",
  skin: "/game/player/skin.webp",
  eye: "/game/player/eye.webp",
} as const;

/** Starts the player's files before the code that uses them is there. Options must match how three asks for them. */
export const preloadPlayer = () => {
  preload(PLAYER_FILES.model, { as: "fetch", crossOrigin: "anonymous", fetchPriority: "low" });
  preload(PLAYER_FILES.skin, { as: "image", crossOrigin: "anonymous", fetchPriority: "low" });
  preload(PLAYER_FILES.eye, { as: "image", crossOrigin: "anonymous", fetchPriority: "low" });
};

/** Downloads everything the arena needs, for a page that expects the visitor to go there next. */
export const preloadGame = () => {
  preloadPlayer();
  // If this fails, the game page tries again and shows the error.
  import("@/game/engine").catch(() => undefined);
};
