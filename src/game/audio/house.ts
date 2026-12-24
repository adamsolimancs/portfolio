import type { Mixer } from "@/game/audio/mixer";
import { createOrgan } from "@/game/audio/organ";
import { crowdClap, crowdStomp, type Random } from "@/game/audio/synth";
import {
  OVERTIME,
  QUIET_MOMENTS,
  STREAK_OF_FIVE,
  STREAK_OF_THREE,
  TIP_OFF,
  VICTORY,
  WARM_UP,
  type Tune,
} from "@/game/audio/tunes";
import { playCue } from "@/game/audio/voice";
import type { FrameState } from "@/game/core/types";

export type HouseSounds = {
  tipOff: () => void;
  /** A shot is up or has just landed. The organist stops to watch. */
  busy: () => void;
  streak: (length: number) => void;
  tick: (seconds: number) => void;
  /** The horn is shorter when a shot is still up, so the silence after it can be heard. */
  horn: (shotInAir: boolean) => void;
  overtime: () => void;
  victory: () => void;
  hushNow: () => void;
  update: () => void;
};

/** Seconds without a shot before the organist or the crowd fills the gap, and the wait between fills. */
const QUIET_AFTER = 2.2;
const FIRST_FILL = 7;
const BETWEEN_FILLS = 13;
/** Nothing new starts this close to the end. The clock is the music then. */
const LAST_CALL = 17;

export const createHouseSounds = (mixer: Mixer, state: FrameState, random: Random): HouseSounds => {
  const { context } = mixer;
  const organ = createOrgan(mixer);
  const claps = [0, 1].map(() => crowdClap(context, random));
  const stomps = [0, 1].map(() => crowdStomp(context, random));
  const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)];

  let playing: { faders: GainNode[]; ends: number; tune: Tune } | null = null;
  let quietSince = 0;
  let nextFill = FIRST_FILL;
  let fill = Math.floor(random() * QUIET_MOMENTS.length);

  const clap = (at: number, level: number, destination: AudioNode) =>
    playCue(mixer, pick(claps), destination, { at, gain: level, rate: 0.95 + random() * 0.1 });
  const stomp = (at: number, level: number, destination: AudioNode) =>
    playCue(mixer, pick(stomps), destination, { at, gain: level, rate: 0.94 + random() * 0.12 });

  /** A fader that also feeds the arena's reverb. */
  const fader = (level: number, destination: AudioNode, echo = 0) => {
    const gain = context.createGain();
    gain.gain.value = level;
    gain.connect(destination);
    if (echo) {
      const send = context.createGain();
      send.gain.value = echo;
      gain.connect(send).connect(mixer.room);
    }
    return gain;
  };
  const drum = fader(1, mixer.house, 0.3);

  const stop = (fade = 0.12) => {
    playing?.faders.forEach(({ gain }) => gain.setTargetAtTime(0, context.currentTime, fade));
    playing = null;
  };

  const perform = (tune: Tune, level: number, delay = 0) => {
    stop();
    const start = context.currentTime + 0.02 + delay;
    const beat = 60 / tune.bpm;
    // Everything is scheduled at once, so each performance gets its own faders to be cut off with.
    const keys = fader(level, organ.input);
    const hands = fader(level, mixer.house, 0.3);

    for (const [at, length, ...notes] of tune.notes) {
      const each = (tune.soft ? 0.09 : 0.13) / Math.sqrt(notes.length);
      for (const midi of notes) organ.note(start + at * beat, length * beat, midi, each, !!tune.soft, keys);
    }
    // People join in as it goes on.
    const joining = (at: number) => 0.55 + 0.45 * Math.min(1, at / tune.beats);
    tune.claps?.forEach((at) => clap(start + at * beat, 0.8 * joining(at), hands));
    tune.stomps?.forEach((at) => stomp(start + at * beat, 1.1 * joining(at), hands));
    playing = { faders: [keys, hands], ends: start + tune.beats * beat, tune };
  };

  return {
    tipOff() {
      perform(TIP_OFF, 0.75);
      quietSince = context.currentTime;
      nextFill = context.currentTime + FIRST_FILL;
    },
    busy() {
      quietSince = context.currentTime;
      if (playing && QUIET_MOMENTS.includes(playing.tune)) stop(0.2);
    },
    streak(length) {
      if (length === 3) perform(STREAK_OF_THREE, 1, 0.75);
      else if (length === 5) perform(STREAK_OF_FIVE, 1, 0.75);
      else return;
      nextFill = Math.max(nextFill, context.currentTime + BETWEEN_FILLS);
    },
    tick(seconds) {
      const now = context.currentTime;
      const urgency = 1 - seconds / 10;
      const oscillator = context.createOscillator();
      oscillator.frequency.value = seconds <= 3 ? 1320 : 990;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.05 + 0.05 * urgency, now + 0.002);
      gain.gain.setTargetAtTime(0, now + 0.012, 0.018);
      oscillator.connect(gain).connect(mixer.court);
      oscillator.start(now);
      oscillator.stop(now + 0.2);
      stomp(now, 0.12 + 0.5 * urgency, drum);
      if (seconds <= 5) stomp(now + 0.5, 0.1 + 0.35 * urgency, drum);
    },
    horn(shotInAir) {
      stop(0.03);
      const now = context.currentTime;
      const end = now + (shotInAir ? 0.75 : 1.5);
      const body = context.createBiquadFilter();
      body.type = "peaking";
      body.frequency.value = 850;
      body.Q.value = 0.8;
      body.gain.value = 7;
      const cone = context.createBiquadFilter();
      cone.type = "lowpass";
      cone.frequency.value = 3400;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.05, now + 0.012);
      gain.gain.setTargetAtTime(0, end, 0.025);
      // Three trumpets a little out of tune with each other: the beating is what makes it a horn.
      for (const hertz of [233, 234.6, 294, 295.3, 349.5, 116.7]) {
        const oscillator = context.createOscillator();
        oscillator.type = "sawtooth";
        oscillator.frequency.setValueAtTime(hertz * 0.97, now);
        oscillator.frequency.linearRampToValueAtTime(hertz, now + 0.05);
        oscillator.connect(body);
        oscillator.start(now);
        oscillator.stop(end + 0.3);
      }
      body.connect(cone).connect(gain).connect(mixer.court);
      const echo = context.createGain();
      echo.gain.value = 0.7;
      gain.connect(echo).connect(mixer.room);
    },
    overtime() {
      perform(OVERTIME, 0.95, 0.4);
      nextFill = context.currentTime + BETWEEN_FILLS;
    },
    victory() {
      perform(VICTORY, 0.95, 2.2);
    },
    hushNow: () => stop(0.25),
    update() {
      const now = context.currentTime;
      if (playing && now > playing.ends) playing = null;

      if (state.phase === "menu") {
        if (playing && playing.tune !== WARM_UP) stop(0.3);
        if (!playing) perform(WARM_UP, 0.16, 0.6);
        return;
      }
      if (playing?.tune === WARM_UP) stop(0.15);
      const calm = state.phase === "playing" && now - quietSince > QUIET_AFTER && state.player.action !== "charge";
      if (!calm || playing || now < nextFill || state.clock < LAST_CALL) return;
      perform(QUIET_MOMENTS[fill % QUIET_MOMENTS.length], 0.4);
      fill++;
      nextFill = now + BETWEEN_FILLS + random() * 6;
    },
  };
};
