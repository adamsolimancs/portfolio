import type { Bank } from "@/game/audio/bank";
import { createLayer } from "@/game/audio/layer";
import type { ReactionSound } from "@/game/audio/manifest";
import type { Mixer } from "@/game/audio/mixer";
import type { Random } from "@/game/audio/synth";
import { playCue, type Cue } from "@/game/audio/voice";
import type { EventMap } from "@/game/core/events";
import type { FrameState } from "@/game/core/types";

export type CrowdSounds = {
  tipOff: () => void;
  leanIn: (shot: EventMap["shot:release"]) => void;
  roarFor: (shot: EventMap["shot:made"]) => void;
  groanFor: (shot: EventMap["shot:missed"]) => void;
  /** The horn. With a shot in the air nobody breathes until it lands. */
  horn: (shotInAir: boolean) => void;
  overtime: () => void;
  final: (won: boolean) => void;
  update: () => void;
};

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (from: number, to: number, value: number) => {
  const t = clamp01((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** From this size on nobody sits back down, so the takes play to their end. */
const FULL_HOUSE = 0.9;

/** Reaction takes by how big the moment is. More people join in, so more takes sound at once. */
const ROARS: readonly { above: number; takes: readonly ReactionSound[] }[] = [
  { above: FULL_HOUSE, takes: ["roar-goal", "roar-garden", "roar-stand", "roar-quick"] },
  { above: 0.7, takes: ["roar-goal", "roar-garden", "roar-basket"] },
  { above: 0.45, takes: ["roar-garden", "roar-stand"] },
  { above: 0.45, takes: ["roar-quick", "roar-basket"] },
  { above: 0.45, takes: ["roar-garden", "roar-quick"] },
  { above: 0, takes: ["roar-basket"] },
  { above: 0, takes: ["roar-quick"] },
];
const GROANS: readonly ReactionSound[] = ["groan-garden", "groan-big", "groan-long"];
/** Bits of these, far away and quiet, are single sections reacting to something you did not see. */
const POCKETS: readonly ReactionSound[] = ["roar-basket", "groan-garden", "roar-quick"];

/** People need a moment to react, which also leaves room for the swish. */
const REACTION = 0.07;
/** A roar asked for while its file is still loading may start this much later. */
const PATIENCE = 2.5;

const OPEN_AIR = 15000;

/** A winning crowd cheers in waves: which take, seconds after the result, level. */
const WAVES: readonly (readonly [ReactionSound, number, number])[] = [
  ["roar-stand", 1.4, 0.95],
  ["roar-goal", 2.6, 0.9],
  ["roar-garden", 4.6, 0.75],
  ["roar-stand", 6, 0.7],
  ["roar-goal", 8, 0.55],
];

export const createCrowdSounds = (mixer: Mixer, bank: Bank, state: FrameState, random: Random): CrowdSounds => {
  const { context } = mixer;

  const bedTone = context.createBiquadFilter();
  bedTone.type = "lowpass";
  bedTone.Q.value = 0.4;
  bedTone.frequency.value = OPEN_AIR;
  bedTone.connect(mixer.crowd);

  // A crowd going "ohhh" is mostly one vowel: a band that climbs as they rise from their seats.
  const vowel = context.createBiquadFilter();
  vowel.type = "bandpass";
  vowel.Q.value = 1.3;
  vowel.frequency.value = 480;
  vowel.connect(mixer.crowd);

  const murmur = createLayer(mixer, bank, "murmur", bedTone, random);
  const lively = createLayer(mixer, bank, "lively", bedTone, random);
  const cheer = createLayer(mixer, bank, "cheer", bedTone, random);
  const applause = createLayer(mixer, bank, "applause", mixer.crowd, random);
  const anticipation = createLayer(mixer, bank, "cheer", vowel, random);
  const layers = [murmur, lively, cheer, applause, anticipation];

  let last = context.currentTime;
  /** Cheering left over from the last roar, 0 to 1. */
  let surge = 0;
  let surgeUntil = 0;
  let surgeRelease = 1.5;
  let clapping = 0;
  /** The long standing cheer after a win. */
  let ovation = 0;
  let clapFrom = 0;
  let ovationUntil = 0;
  let leanSize = 0;
  let leanFrom = 0;
  /** Time for the swell to reach its top: a jump shot's flight, or a drive to the rim. */
  let leanSeconds = 1.1;
  /** Everyone holding their breath, or let down. Lowers the bed. */
  let hush = 1;
  let hushUntil = 0;
  let holdingBreath = false;
  let deflated = false;
  let lastRoar = -9;
  let nextPocket = 4;
  let waiting: { play: () => boolean; until: number }[] = [];

  /** Each reaction has its own fader, so the next shot can quiet the last one without touching its own. */
  let reaction = context.createGain();
  const newReaction = () => {
    reaction = context.createGain();
    reaction.connect(mixer.crowd);
  };
  const quietReaction = (level: number, seconds: number) =>
    reaction.gain.setTargetAtTime(level, context.currentTime, seconds);

  const react = (name: ReactionSound, cue: Cue) => {
    const fader = reaction;
    const play = () => {
      const buffer = bank.reaction(name);
      if (!buffer) return false;
      playCue(mixer, buffer, fader, cue);
      return true;
    };
    if (!play()) waiting.push({ play, until: context.currentTime + PATIENCE });
  };

  const settle = () => {
    leanSize = 0;
    holdingBreath = false;
    hushUntil = 0;
  };

  const erupt = (size: number, delay = REACTION) => {
    const now = context.currentTime;
    const options = ROARS.filter(({ above }) => size >= above);
    const group = options.filter(({ above }) => above === options[0].above);
    const { takes } = group[Math.floor(random() * group.length)];
    newReaction();
    takes.forEach((take, index) => {
      react(take, {
        at: now + delay + index * (0.03 + random() * 0.09),
        gain: mix(0.42, 1, size) * (index === 0 ? 1 : 0.75),
        rate: 0.96 + random() * 0.08,
        pan: index === 0 ? 0 : (index % 2 ? -0.45 : 0.45) + (random() - 0.5) * 0.3,
        length: size < FULL_HOUSE ? 1 + size * 2 : undefined,
        fadeOut: 2.6,
      });
    });
    lastRoar = now;
    // Two baskets in a row build on each other.
    surge = Math.min(1, Math.max(size, surge * 0.7 + size * 0.5));
    surgeUntil = now + 0.3 + size * 1.4;
    surgeRelease = 0.6 + size * 1.3;
    clapping = Math.min(1, size * 1.1);
    clapFrom = now + 0.5;
  };

  const groan = (size: number) => {
    const first = Math.floor(random() * GROANS.length);
    const count = size > 0.55 ? 2 : 1;
    quietReaction(0.1, 0.15);
    newReaction();
    for (let i = 0; i < count; i++) {
      react(GROANS[(first + i) % GROANS.length], {
        at: context.currentTime + 0.05 + i * 0.09,
        gain: mix(0.3, 0.9, size) * (i ? 0.7 : 1),
        rate: 0.93 + random() * 0.07,
        pan: i ? (random() < 0.5 ? -0.4 : 0.4) : 0,
      });
    }
    surge *= 0.3;
    clapping = 0;
    hush = mix(0.75, 0.5, size);
    hushUntil = context.currentTime + 0.9 + size * 1.4;
  };

  const lastSeconds = () => (state.phase === "playing" && state.clock <= 10 ? 1 - state.clock / 10 : 0);

  /** A single section stirs somewhere in the dark. */
  const pocket = (now: number) => {
    nextPocket = now + mix(7, 3, state.hype) * (0.6 + random() * 0.9);
    const buffer = bank.reaction(POCKETS[Math.floor(random() * POCKETS.length)]);
    if (!buffer || holdingBreath || deflated) return;
    playCue(mixer, buffer, bedTone, {
      gain: mix(0.03, 0.08, state.hype) * (0.6 + random() * 0.6),
      rate: 0.9 + random() * 0.2,
      pan: (random() < 0.5 ? -1 : 1) * (0.45 + random() * 0.5),
      offset: 0.3 + random() * 0.4,
      fadeIn: 0.5,
      length: 1 + random() * 1.2,
      fadeOut: 0.9,
      lowpass: 1500 + random() * 1500,
      echo: 0.5,
    });
  };

  return {
    tipOff() {
      settle();
      deflated = false;
      surge = clapping = 0;
      erupt(0.5);
    },
    leanIn({ points, distance }) {
      const big = points === 3 ? 0.8 : 0.3 + clamp01((distance - 3) / 5) * 0.25;
      leanSize = Math.min(1, big + state.streak * 0.05 + lastSeconds() * 0.4);
      leanFrom = context.currentTime;
      leanSeconds = 1.1;
      // The building stops cheering the last one to watch this one.
      quietReaction(0.3, 0.3);
      surge *= 0.4;
      clapping *= 0.3;
    },
    roarFor({ points, clean, dunk, streak, takesLead, buzzerBeater, distance }) {
      settle();
      let size = points === 3 ? 0.55 : 0.32;
      if (dunk) size = 0.78;
      if (clean) size += 0.07;
      if (distance > 8.5) size += 0.1;
      size += Math.min(0.28, Math.max(0, streak - 1) * 0.07) + lastSeconds() * 0.15;
      if (takesLead) size = Math.max(size, 0.95);
      if (buzzerBeater) size = 1;
      erupt(Math.min(1, size));
    },
    groanFor({ points, airball, streakLost }) {
      const tense = holdingBreath || lastSeconds() > 0;
      settle();
      const size = 0.2 + (points === 3 ? 0.12 : 0) + Math.min(0.4, streakLost * 0.09) + (airball ? 0.1 : 0);
      groan(tense ? 0.95 : size);
    },
    horn(shotInAir) {
      holdingBreath = shotInAir;
      if (!shotInAir) leanSize = 0;
    },
    overtime() {
      settle();
      erupt(0.7);
    },
    final(won) {
      settle();
      if (!won) {
        deflated = true;
        surge = clapping = 0;
        groan(1);
        return;
      }
      const now = context.currentTime;
      // A buzzer beater has already set the place off, so only add the second wave.
      if (now - lastRoar > 1.5) erupt(1);
      newReaction();
      WAVES.forEach(([take, after, gain], index) => {
        react(take, { at: now + after, gain, rate: 0.96 + random() * 0.08, pan: index % 2 ? -0.35 : 0.35 });
      });
      ovation = clapping = 1;
      ovationUntil = now + 10;
    },
    update() {
      const now = context.currentTime;
      const dt = now - last;
      last = now;
      for (const layer of layers) layer.update();
      waiting = waiting.filter(({ play, until }) => now < until && !play());
      if (now > nextPocket) pocket(now);
      if (now > surgeUntil) {
        surge *= Math.exp(-dt / surgeRelease);
        clapping *= Math.exp(-dt / (surgeRelease * 1.6));
      }
      if (state.phase !== "over") ovation = 0;
      else if (now > ovationUntil) ovation *= Math.exp(-dt / 7);
      if (state.phase === "menu") {
        settle();
        deflated = false;
      }

      const { hype } = state;
      const tension = lastSeconds();
      const driving = state.phase === "playing" && state.player.action === "dunk";
      if (driving && leanSize === 0) {
        leanSize = 0.75;
        leanFrom = now;
        leanSeconds = 0.5;
      }
      // Without an answer after a few seconds the shot is forgotten, unless the horn has gone.
      if (now - leanFrom > 3.5 && !holdingBreath) leanSize = 0;
      const rise = clamp01((now - leanFrom) / leanSeconds);

      let bed = now < hushUntil ? hush : 1;
      if (leanSize > 0) bed *= 1 - 0.3 * leanSize;
      if (deflated) bed *= 0.9;
      if (holdingBreath) bed = 0.16;
      const pace = holdingBreath ? 0.12 : bed < 1 ? 0.2 : 0.6;

      murmur.setLevel(bed * mix(0.24, 0.31, smoothstep(0, 0.6, hype)), pace);
      lively.setLevel(bed * (0.36 * smoothstep(0.2, 0.9, hype) + 0.32 * tension), pace);
      cheer.setLevel(bed * 0.16 * smoothstep(0.6, 1, hype) + 0.42 * surge ** 1.6 + 0.4 * ovation, 0.25);
      applause.setLevel(now > clapFrom ? 0.17 * clapping + 0.14 * ovation : 0, 0.35);
      const hold = holdingBreath ? 0.1 : 1.7 * leanSize * (0.1 + 0.9 * rise ** 1.4);
      anticipation.setLevel(Math.max(hold, 0.24 * tension), leanSize > 0 ? 0.12 : 0.07);

      const climb = Math.max(leanSize > 0 ? rise : 0, tension * 0.6);
      vowel.frequency.setTargetAtTime(mix(480, 860, climb), now, 0.1);
      bedTone.frequency.setTargetAtTime(holdingBreath ? 700 : deflated ? 1900 : OPEN_AIR, now, deflated ? 0.8 : 0.15);
    },
  };
};
