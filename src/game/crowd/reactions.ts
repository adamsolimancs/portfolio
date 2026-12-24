import { Vector2, Vector3 } from "three";

import type { GameContext } from "@/game/core/types";
import { MOOD_KEYS, type Mood } from "@/game/crowd/moodHistory";

/** How fast each part of the mood follows its target, per second: rising, falling. */
const PACE: Record<keyof Mood, readonly [number, number]> = {
  stand: [7, 1.5],
  up: [9, 2.6],
  clap: [6, 2.2],
  jump: [8, 3],
  groan: [10, 2.4],
  slump: [2.2, 2],
  tension: [5, 7],
  freeze: [9, 6],
};

const WAVE_SPEED = 0.48;
const WAVE_LAPS = 2;
/** The wave starts on the far side, so it travels across the view toward the basket. */
const WAVE_START = 3.4;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

const smoothstep = (from: number, to: number, value: number) => {
  const t = clamp01((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** 1 while `age` is within `hold` seconds, then fading out over `release`. */
const lasting = (age: number, hold: number, release: number) => 1 - smoothstep(hold, hold + release, age);

const calmMood = (): Mood => ({ stand: 0, up: 0, clap: 0, jump: 0, groan: 0, slump: 0, tension: 0, freeze: 0 });

export type Reactions = {
  mood: Mood;
  /** x is the position of the stadium wave around the bowl, y its strength. */
  wave: Vector2;
  /** Color of the screens washing over the stands after a big basket. */
  pulse: Vector3;
  /** Camera flashes, 0 to 1. */
  flashes: number;
  /** Share of people holding up a lit phone. */
  phones: number;
  update: (dt: number) => void;
  dispose: () => void;
};

/** Turns game events and hype into how the building feels. */
export const createReactions = (ctx: GameContext): Reactions => {
  const { events, state } = ctx;
  const mood = calmMood();
  const target = calmMood();
  const wave = new Vector2();
  const pulse = new Vector3();

  // Seconds since the last big moments. Large means long ago.
  let sinceCheer = 99;
  let cheer = 0;
  let sinceGroan = 99;
  let groan = 0;
  let waiting = 0;
  let waitingFor = 0;
  let lastSeconds = false;
  let holdingBreath = false;
  let outcome: "none" | "won" | "lost" = "none";
  let sinceOutcome = 0;
  let nextWave = 14;
  let waveAge = -1;

  const settle = () => {
    waiting = 0;
    holdingBreath = false;
  };
  const erupt = (strength: number) => {
    // A small basket right after a big one must not calm people down.
    const left = cheer * lasting(sinceCheer, 1 + cheer * 1.6, 1.5);
    cheer = Math.max(strength, left);
    sinceCheer = 0;
    sinceGroan = 99;
  };

  const unsubscribe = [
    events.on("shot:release", ({ points, distance }) => {
      const big = points === 3 ? 0.85 : 0.35 + clamp01((distance - 3) / 5) * 0.2;
      waiting = lastSeconds || holdingBreath ? 1 : Math.min(1, big + state.streak * 0.05);
      waitingFor = 0;
    }),
    events.on("shot:made", ({ points, clean, dunk, streak, takesLead, buzzerBeater, distance }) => {
      settle();
      let strength = points === 3 ? 0.62 : 0.36;
      if (dunk) strength = 0.8;
      if (clean) strength += 0.07;
      if (distance > 8.5) strength += 0.12;
      strength += Math.min(0.25, Math.max(0, streak - 1) * 0.06) + state.hype * 0.12;
      if (takesLead) strength = Math.max(strength, 0.95);
      if (buzzerBeater) strength = 1.1;
      erupt(Math.min(1.1, strength));
    }),
    events.on("shot:missed", ({ points, airball, streakLost }) => {
      const tense = lastSeconds || holdingBreath;
      settle();
      groan = tense ? 0.95 : Math.min(0.8, 0.2 + (points === 3 ? 0.1 : 0) + streakLost * 0.09 + (airball ? 0.15 : 0));
      sinceGroan = 0;
      cheer = 0;
    }),
    events.on("clock:tick", () => {
      lastSeconds = true;
    }),
    events.on("clock:zero", ({ shotInAir }) => {
      holdingBreath = shotInAir;
      waitingFor = 0;
    }),
    events.on("game:overtime", () => {
      settle();
      lastSeconds = false;
      erupt(0.7);
    }),
    events.on("game:buzzer", ({ won }) => {
      settle();
      lastSeconds = false;
      outcome = won ? "won" : "lost";
      sinceOutcome = 0;
      if (won) erupt(1.1);
    }),
    events.on("game:start", () => {
      settle();
      lastSeconds = false;
      outcome = "none";
      cheer = groan = 0;
      nextWave = 14;
      waveAge = -1;
    }),
  ];

  const aim = () => {
    const { hype, phase } = state;
    const relaxed = phase === "menu";
    const energy = relaxed ? 0 : hype;

    target.stand = relaxed ? 0.03 : 0.03 + 0.97 * smoothstep(0.3, 1, energy);
    target.clap = 0.5 * smoothstep(0.45, 1, energy);
    target.up = 0.3 * smoothstep(0.75, 1, energy);
    target.jump = 0.18 * smoothstep(0.88, 1, energy);
    target.groan = target.slump = target.freeze = 0;

    // A shot is in the air. Give up waiting if nobody says how it ended.
    target.tension = waitingFor < 3.2 ? waiting : 0;
    target.stand += target.tension * 0.4;
    target.clap *= 1 - target.tension;

    const arms = cheer * lasting(sinceCheer, 0.7 + cheer * 1.7, 1.4);
    const feet = cheer * lasting(sinceCheer, 1.8 + cheer * 3, 2.5);
    const applause = Math.min(1, cheer * 1.15) * smoothstep(0.6, 1.4, sinceCheer) * lasting(sinceCheer, 2.4 + cheer * 2.5, 2);
    target.stand = Math.max(target.stand, Math.min(1, feet * 1.12));
    target.up = Math.max(target.up, Math.min(1, arms * 1.05));
    target.clap = Math.max(target.clap, applause);
    target.jump = Math.max(target.jump, clamp01((arms - 0.5) * 2));

    const regret = groan * lasting(sinceGroan, 0.9 + groan * 0.9, 1);
    target.groan = regret;
    target.stand *= 1 - 0.75 * groan * lasting(sinceGroan, 2, 1.5);
    target.clap *= 1 - regret;

    if (lastSeconds) {
      target.stand = 1;
      target.clap = Math.max(target.clap, 0.35 * (1 - target.tension));
      target.tension = Math.max(target.tension, 0.35);
    }
    if (state.overtime && phase === "playing") {
      target.stand = 1;
      target.clap = Math.max(target.clap, 0.35 * (1 - target.tension) * (1 - regret));
    }
    if (holdingBreath) {
      // The horn has gone and the ball is still up there: on their feet, half with hands on heads.
      Object.assign(target, { stand: 1, up: 0, clap: 0, jump: 0, groan: 0.5, slump: 0, tension: 1, freeze: 1 });
    }
    if (outcome === "won") {
      // Rolls on in swells instead of holding one pose.
      const swell = 0.5 + 0.5 * Math.sin(sinceOutcome * 0.8 + 1.2);
      const fade = 1 - 0.35 * smoothstep(12, 30, sinceOutcome);
      target.stand = 1;
      target.up = (0.55 + 0.45 * swell) * fade;
      target.jump = (0.4 + 0.5 * swell) * fade;
      target.clap = 0.8;
      target.groan = target.tension = 0;
    } else if (outcome === "lost") {
      target.stand = 0.35 * lasting(sinceOutcome, 2, 6);
      target.groan = 0.55 * lasting(sinceOutcome, 1.6, 2.5);
      target.slump = 0.9;
      target.up = target.clap = target.jump = target.tension = 0;
    }
  };

  const moveWave = (dt: number) => {
    const calmGym = state.mode === "shootaround" && state.phase === "playing" && state.hype < 0.75;
    if (waveAge < 0) {
      wave.y = 0;
      if (!calmGym) return;
      nextWave -= dt;
      if (nextWave > 0) return;
      waveAge = 0;
    }
    waveAge += dt;
    const travelled = waveAge * WAVE_SPEED;
    const length = WAVE_LAPS * 8;
    wave.set((WAVE_START + travelled) % 8, smoothstep(0, 0.6, travelled) * (1 - smoothstep(length - 1.5, length, travelled)));
    if (travelled > length) {
      waveAge = -1;
      nextWave = 45;
    }
  };

  const blue = new Vector3(0.02, 0.14, 0.5);
  const orange = new Vector3(0.55, 0.2, 0.025);

  const reactions: Reactions = {
    mood,
    wave,
    pulse,
    flashes: 0,
    phones: 0,
    update(dt) {
      sinceCheer += dt;
      sinceGroan += dt;
      sinceOutcome += dt;
      waitingFor += dt;
      if (state.phase !== "over") outcome = "none";
      if (state.phase === "menu") {
        settle();
        lastSeconds = false;
      }

      aim();
      for (const key of MOOD_KEYS) {
        const [rise, fall] = PACE[key];
        const rate = target[key] > mood[key] ? rise : fall;
        mood[key] += (target[key] - mood[key]) * (1 - Math.exp(-rate * dt));
      }
      moveWave(dt);

      const big = clamp01((cheer - 0.45) * 1.8) * lasting(sinceCheer, 0.9, 2.6);
      const glow = big * (ctx.reducedMotion ? 0.5 : 0.65 + 0.35 * Math.sin(sinceCheer * 7));
      const sway = ctx.reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(sinceCheer * 3.5);
      pulse.lerpVectors(blue, orange, sway).multiplyScalar(glow * 0.55);

      reactions.flashes = clamp01(0.05 + 0.1 * state.hype + cheer * lasting(sinceCheer, 0.8, 2.5) + (outcome === "won" ? 0.5 : 0) + target.tension * 0.12);
      const phones = state.phase === "menu" ? 1 : 0.08;
      reactions.phones += (phones - reactions.phones) * (1 - Math.exp(-1.6 * dt));
    },
    dispose: () => unsubscribe.forEach((off) => off()),
  };
  return reactions;
};
