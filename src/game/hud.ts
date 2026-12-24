// The page imports this file directly, so it must not pull in Three.js.
import type { Grade } from "@/game/core/events";
import type { Mode, Phase } from "@/game/core/types";

export type Result = {
  won: boolean;
  home: number;
  away: number;
  makes: number;
  attempts: number;
  threes: number;
  bestStreak: number;
};

/** What the interface shows. A new object is sent only when something visible changes. */
export type Hud = {
  ready: boolean;
  phase: Phase;
  mode: Mode;
  paused: boolean;
  home: number;
  away: number;
  /** Whole seconds, or tenths during the last ten. Null in shootaround. */
  clock: number | null;
  overtime: boolean;
  streak: number;
  makes: number;
  attempts: number;
  shot: { id: number; grade: Grade; distance: number; points: 2 | 3 } | null;
  result: Result | null;
};

export const INITIAL_HUD: Hud = {
  ready: false,
  phase: "menu",
  mode: "comeback",
  paused: false,
  home: 0,
  away: 0,
  clock: null,
  overtime: false,
  streak: 0,
  makes: 0,
  attempts: 0,
  shot: null,
  result: null,
};
