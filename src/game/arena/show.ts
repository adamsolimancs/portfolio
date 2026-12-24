import { Color } from "three";

import { COLOR } from "@/game/core/constants";
import type { GameContext } from "@/game/core/types";

/** What every screen in the building does for a moment. */
export type Cue = {
  /** Lines for the big screens. */
  lines: string[];
  /** Small line under them. */
  sub: string;
  /** One line for the ribbon boards. */
  ribbon: string;
  seconds: number;
  /** 0 calm, 1 everything flashes. */
  energy: number;
  /** A running cue is only replaced by one that matters at least as much. */
  rank: number;
  back: Color;
  accent: Color;
};

const BLUE = new Color(COLOR.blue);
const DEEP = new Color(COLOR.blueDeep);
const ORANGE = new Color(COLOR.orange);
const RED = new Color(0xc01020);
const SLATE = new Color(0x1a2438);

const cue = (lines: string[], extra: Partial<Cue> = {}): Cue => ({
  lines,
  sub: "",
  ribbon: lines.join(" "),
  seconds: 2,
  energy: 0.6,
  rank: 2,
  back: BLUE,
  accent: ORANGE,
  ...extra,
});

const inverted = { back: ORANGE, accent: BLUE };

/** Seconds of play between two crowd prompts, and before the first. */
const PROMPT_EVERY = 11;
const QUIET = 0.28;

export type Show = {
  cue: Cue | null;
  /** Seconds since the cue started. */
  cueTime: number;
  /** Goes up by one with every new cue. */
  serial: number;
  /** Fast flash after a basket, 1 falling to 0. */
  pulse: number;
  /** Spotlights sweep the building: in the menu and after a win. */
  sweep: number;
  update: (dt: number) => void;
  dispose: () => void;
};

/** Turns game events into cues, so the scoreboard, ribbons and lights always tell the same story. */
export const createShow = (ctx: GameContext): Show => {
  const { events, state } = ctx;
  let sincePrompt = 0;
  let prompts = 0;
  let won = false;
  /** The result waits here while the shot that decided the game has its moment. */
  let result: Cue | null = null;

  const show: Show = {
    cue: null,
    cueTime: 0,
    serial: 0,
    pulse: 0,
    sweep: 1,
    update(dt) {
      show.cueTime += dt;
      if (show.cue && show.cueTime > show.cue.seconds) show.cue = null;
      if (state.phase === "menu") show.cue = result = null;
      if (result && !show.cue) {
        play(result, won ? 1 : 0);
        result = null;
      }
      show.pulse *= Math.exp(-dt * 2.4);
      const wantSweep = state.phase === "menu" || (state.phase === "over" && won) ? 1 : 0;
      show.sweep += (wantSweep - show.sweep) * (1 - Math.exp(-dt * 1.6));

      if (state.phase !== "playing") return;
      sincePrompt += dt;
      if (show.cue || sincePrompt < PROMPT_EVERY) return;
      prompt();
    },
    dispose() {
      offs.forEach((off) => off());
    },
  };

  const play = (next: Cue, pulse = 0) => {
    if (show.cue && show.cue.rank > next.rank) return;
    show.cue = next;
    show.cueTime = 0;
    show.serial++;
    show.pulse = Math.max(show.pulse, pulse);
  };

  const prompt = () => {
    sincePrompt = 0;
    prompts++;
    const calm = { rank: 1, seconds: 2.5, energy: 0.35 };
    if (state.hype < QUIET) play(cue(["MAKE", "SOME", "NOISE"], { ...calm, ...inverted }));
    else if (prompts % 2) play(cue(["DE-FENSE"], calm));
    else play(cue(["LET'S GO", "KNICKS"], { ...calm, ribbon: "LET'S GO KNICKS" }));
  };

  const offs = [
    events.on("game:start", () => {
      won = false;
      result = null;
      show.cue = null;
      show.pulse = 0;
      sincePrompt = 0;
      play(cue(["LET'S GO", "KNICKS"], { seconds: 2.2, energy: 0.5 }));
    }),
    events.on("shot:made", ({ points, clean, dunk, streak, distance, takesLead, buzzerBeater }) => {
      sincePrompt = 0;
      const feet = `${Math.round(distance * 3.28084)} FEET`;
      const run = streak > 1 ? `${streak} IN A ROW` : "";
      if (buzzerBeater) play(cue(["AT THE", "BUZZER!"], { rank: 5, seconds: 2.5, energy: 1, ...inverted }), 1);
      else if (takesLead) play(cue(["KNICKS", "LEAD!"], { rank: 4, seconds: 2.5, energy: 1, sub: run }), 1);
      else if (dunk) play(cue(["SLAM!"], { rank: 3, energy: 1, sub: run, ...inverted }), 1);
      else if (streak >= 3) play(cue(["HEAT", "CHECK"], { rank: 3, energy: 0.9, sub: run, ...inverted }), 0.8);
      else if (points === 3) play(cue(["FOR", "THREE!"], { rank: 3, energy: 0.8, sub: feet }), 0.7);
      else if (clean) play(cue(["SWISH"], { seconds: 1.6, sub: run }), 0.45);
      else play(cue(["BUCKET!"], { seconds: 1.5, energy: 0.45, sub: run }), 0.35);
    }),
    events.on("clock:tick", ({ seconds }) => {
      if (seconds <= 5) show.pulse = Math.max(show.pulse, 0.2);
    }),
    events.on("game:overtime", ({ seconds }) => {
      sincePrompt = 0;
      play(cue(["OVERTIME"], { rank: 6, seconds: 2.5, energy: 0.8, sub: `${seconds} MORE SECONDS`, ...inverted }), 0.8);
    }),
    events.on("game:buzzer", ({ won: home }) => {
      won = home;
      result = home
        ? cue(["KNICKS", "WIN!"], { rank: 9, seconds: Infinity, energy: 1 })
        : cue(["NEXT TIME", "NEW YORK"], { rank: 9, seconds: 5, energy: 0.1, back: SLATE, accent: DEEP, ribbon: "WE'LL GET 'EM NEXT TIME" });
    }),
    events.on("clock:zero", ({ shotInAir }) => {
      if (!shotInAir) return;
      // The horn went with the ball in the air: hold the building's breath until it lands.
      play(cue(["IT'S", "UP..."], { rank: 1, seconds: 1.4, energy: 0.2, back: RED, accent: SLATE }));
    }),
  ];

  return show;
};
