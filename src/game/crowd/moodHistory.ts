import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RepeatWrapping, RGBAFormat } from "three";

/** Samples per second, and how many are kept: a little over four seconds. */
export const MOOD_RATE = 60;
export const MOOD_STEPS = 256;

/**
 * What the building feels at one moment.
 * The first six are the share of people doing it, the last two are a level felt by everybody.
 */
export type Mood = {
  stand: number;
  up: number;
  clap: number;
  jump: number;
  groan: number;
  slump: number;
  tension: number;
  freeze: number;
};

export const MOOD_KEYS = ["stand", "up", "clap", "jump", "groan", "slump", "tension", "freeze"] as const;

/**
 * The last few seconds of mood, as a texture that wraps around in time. Every spectator looks up
 * the moment that has just reached them, so reactions travel through the stands with no work per
 * person on the CPU.
 */
export const createMoodHistory = () => {
  const data = new Uint16Array(MOOD_STEPS * 2 * 4);
  const texture = new DataTexture(data, MOOD_STEPS, 2, RGBAFormat, HalfFloatType);
  texture.wrapS = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;

  let head = 0;
  let pending = 0;

  const write = (mood: Mood) => {
    MOOD_KEYS.forEach((key, i) => {
      const row = i < 4 ? 0 : 1;
      data[(row * MOOD_STEPS + head) * 4 + (i % 4)] = DataUtils.toHalfFloat(mood[key]);
    });
  };

  return {
    texture,
    /** Writes the steps that `dt` covers. Returns the texture coordinate of the present. */
    record(mood: Mood, dt: number) {
      pending = Math.min(pending + dt * MOOD_RATE, MOOD_STEPS);
      while (pending >= 1) {
        pending -= 1;
        head = (head + 1) % MOOD_STEPS;
        write(mood);
      }
      texture.needsUpdate = true;
      // Includes the unwritten fraction of a step, so motion stays smooth above 60 fps. Nobody reacts
      // fast enough to read past the newest step.
      return (head + 0.5 + pending) / MOOD_STEPS;
    },
    /** Pretends the mood has always been this one. */
    fill(mood: Mood) {
      for (let i = 0; i < MOOD_STEPS; i++) {
        head = i;
        write(mood);
      }
      texture.needsUpdate = true;
    },
    dispose: () => texture.dispose(),
  };
};
