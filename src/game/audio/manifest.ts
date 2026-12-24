export const FOLDER = "/game/audio";

export type CourtSound = "swish" | "bounce" | "rim" | "board" | "squeak" | "step" | "catch";

/** Start and length in seconds of every take inside court.mp3. Each has 0.12 s of silence around it. */
export const COURT_TAKES: Record<CourtSound, readonly (readonly [number, number])[]> = {
  swish: [[0.12, 0.254], [0.494, 0.267], [0.881, 0.326], [1.327, 0.379], [1.826, 0.316]],
  bounce: [[2.262, 0.42], [2.802, 0.417], [3.339, 0.413], [3.873, 0.414], [4.407, 0.416]],
  rim: [[4.943, 0.746], [5.809, 0.793], [6.722, 0.697], [7.538, 0.794]],
  board: [[8.453, 0.455]],
  squeak: [[9.028, 0.268], [9.415, 0.348], [9.883, 0.261], [10.265, 0.342], [10.727, 0.393], [11.24, 0.3]],
  step: [[11.66, 0.237], [12.017, 0.239], [12.375, 0.241], [12.736, 0.248]],
  catch: [[13.104, 0.167], [13.391, 0.175], [13.686, 0.173]],
};

/** Always synthesized. `air` is the breathy top of a clean swish, which phone and laptop speakers need. */
export type MadeSound = "air";

export type LoopSound = "murmur" | "lively" | "cheer" | "applause";
export type ReactionSound =
  | "roar-garden"
  | "roar-basket"
  | "roar-quick"
  | "roar-stand"
  | "roar-goal"
  | "groan-garden"
  | "groan-big"
  | "groan-long";
export type CrowdSound = LoopSound | ReactionSound;

/** Loop lengths in seconds. The files repeat LOOP_MARGIN of the loop at both ends. */
export const LOOP_SECONDS: Record<LoopSound, number> = { murmur: 20, lively: 14, cheer: 12, applause: 8 };
export const LOOP_MARGIN = 0.15;

/** Download order after court.mp3: whatever the first possession needs comes first. */
export const CROWD_ORDER: readonly CrowdSound[] = [
  "roar-garden",
  "murmur",
  "groan-garden",
  "roar-basket",
  "lively",
  "cheer",
  "groan-big",
  "roar-quick",
  "roar-goal",
  "applause",
  "groan-long",
  "roar-stand",
];
