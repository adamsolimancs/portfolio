import type { CourtSound, CrowdSound, MadeSound } from "@/game/audio/manifest";

export type Random = () => number;

const TAU = Math.PI * 2;

const makeBuffer = (context: BaseAudioContext, seconds: number, channels: number) =>
  context.createBuffer(channels, Math.max(1, Math.round(seconds * context.sampleRate)), context.sampleRate);

const gaussian = (random: Random) => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(TAU * random());

const normalize = (buffer: AudioBuffer, peak: number) => {
  let max = 1e-6;
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
  for (const data of channels) for (let i = 0; i < data.length; i++) max = Math.max(max, Math.abs(data[i]));
  const scale = peak / max;
  for (const data of channels) for (let i = 0; i < data.length; i++) data[i] *= scale;
  return buffer;
};

/** A burst of noise between two frequencies, or a ringing tone. Both fade out exponentially. */
type Part =
  | { from: number; to: number; decay: number; level: number; attack?: number }
  | { tone: number; decay: number; level: number; attack?: number };

const addPart = (out: Float32Array, rate: number, start: number, part: Part, random: Random) => {
  const attack = part.attack ?? 0.001;
  const count = Math.min(out.length - start, Math.ceil((attack + part.decay * 7) * rate));
  const fall = Math.exp(-1 / (part.decay * rate));
  let level = part.level;
  const high = "from" in part ? 1 - Math.exp((-TAU * part.from) / rate) : 0;
  const low = "to" in part ? 1 - Math.exp((-TAU * part.to) / rate) : 0;
  let a = 0;
  let b = 0;
  let c = 0;
  for (let i = 0; i < count; i++) {
    const t = i / rate;
    let v: number;
    if ("tone" in part) {
      v = Math.sin(TAU * part.tone * t);
    } else {
      a += low * (random() * 2 - 1 - a);
      b += low * (a - b);
      c += high * (b - c);
      v = b - c;
    }
    if (t > attack) level *= fall;
    out[start + i] += t < attack ? (v * level * t) / attack : v * level;
  }
  return count;
};

const COURT_PARTS: Record<CourtSound | MadeSound, readonly Part[]> = {
  air: [{ from: 3200, to: 12000, decay: 0.055, level: 1, attack: 0.02 }],
  swish: [
    { from: 500, to: 3200, decay: 0.045, level: 1, attack: 0.018 },
    { from: 3500, to: 11000, decay: 0.06, level: 1.1, attack: 0.03 },
  ],
  bounce: [
    { tone: 84, decay: 0.045, level: 1 },
    { tone: 168, decay: 0.028, level: 0.5 },
    { from: 120, to: 1400, decay: 0.012, level: 1.6 },
    { tone: 2710, decay: 0.09, level: 0.02 },
  ],
  rim: [
    { tone: 402, decay: 0.13, level: 0.5 },
    { tone: 1015, decay: 0.16, level: 0.4 },
    { tone: 1790, decay: 0.1, level: 0.3 },
    { tone: 2930, decay: 0.07, level: 0.2 },
    { from: 300, to: 6000, decay: 0.025, level: 1.4 },
  ],
  board: [
    { tone: 96, decay: 0.09, level: 1 },
    { tone: 231, decay: 0.05, level: 0.5 },
    { from: 150, to: 2600, decay: 0.03, level: 1.2 },
  ],
  squeak: [
    { tone: 2850, decay: 0.06, level: 1, attack: 0.012 },
    { tone: 5700, decay: 0.04, level: 0.35, attack: 0.012 },
    { from: 2000, to: 7000, decay: 0.05, level: 0.5, attack: 0.01 },
  ],
  step: [{ from: 60, to: 520, decay: 0.024, level: 1 }],
  catch: [
    { from: 90, to: 1500, decay: 0.018, level: 1 },
    { tone: 140, decay: 0.03, level: 0.2 },
  ],
};

/** Also stands in for a court recording that has not arrived yet or never will. */
export const synthCourt = (context: BaseAudioContext, name: CourtSound | MadeSound, random: Random) => {
  const buffer = makeBuffer(context, name === "rim" ? 0.8 : 0.4, 1);
  for (const part of COURT_PARTS[name]) addPart(buffer.getChannelData(0), context.sampleRate, 0, part, random);
  return normalize(buffer, 0.9);
};

/** Center, bandwidth and level of the bands that make noise read as voices, from the real recordings. */
const VOICES = {
  cheer: [[480, 200, 0.45], [760, 260, 1], [1250, 450, 0.85], [2600, 1200, 0.4]],
  groan: [[430, 160, 0.6], [690, 200, 1], [1100, 350, 0.35], [2500, 1000, 0.12]],
} as const;

const crowdEnvelope = (name: CrowdSound, t: number) => {
  if (name.startsWith("groan")) return Math.min(1, t / 0.35) * Math.exp(-Math.max(0, t - 1) / 0.5);
  if (name.startsWith("roar")) return Math.min(1, t / 0.4) * Math.exp(-Math.max(0, t - 0.9) / 1.3);
  return 1;
};

/** Noise shaped like a crowd. Only used when a recording fails to load. */
export const synthCrowd = (context: BaseAudioContext, name: CrowdSound, seconds: number, random: Random) => {
  const buffer = makeBuffer(context, seconds, 2);
  const rate = context.sampleRate;
  for (let channel = 0; channel < 2; channel++) {
    const out = buffer.getChannelData(channel);
    for (const [center, width, level] of VOICES[name.startsWith("groan") ? "groan" : "cheer"]) {
      const radius = Math.exp((-Math.PI * width) / rate);
      const turn = 2 * radius * Math.cos((TAU * center) / rate);
      const gain = level * (1 - radius);
      let y1 = 0;
      let y2 = 0;
      for (let i = 0; i < out.length; i++) {
        const y = (random() * 2 - 1) * gain + turn * y1 - radius * radius * y2;
        y2 = y1;
        y1 = y;
        out[i] += y;
      }
    }
    for (let i = 0; i < out.length; i++) out[i] *= crowdEnvelope(name, i / rate);
  }
  return normalize(buffer, 0.6);
};

/** Many people doing the same thing almost together, each at their own distance and side. */
const together = (
  context: BaseAudioContext,
  random: Random,
  seconds: number,
  people: number,
  spread: number,
  parts: () => readonly Part[],
) => {
  const buffer = makeBuffer(context, seconds, 2);
  const rate = context.sampleRate;
  const single = new Float32Array(Math.round(0.35 * rate));
  for (let person = 0; person < people; person++) {
    single.fill(0);
    let length = 0;
    for (const part of parts()) length = Math.max(length, addPart(single, rate, 0, part, random));
    const at = Math.round(Math.max(0, spread * 2.2 + gaussian(random) * spread) * rate);
    const side = random();
    const level = 0.25 + random() ** 2;
    for (let channel = 0; channel < 2; channel++) {
      const out = buffer.getChannelData(channel);
      const gain = level * Math.sqrt(channel ? side : 1 - side);
      const count = Math.min(length, out.length - at);
      for (let i = 0; i < count; i++) out[at + i] += single[i] * gain;
    }
  }
  return normalize(buffer, 0.85);
};

export const crowdClap = (context: BaseAudioContext, random: Random) =>
  together(context, random, 0.3, 80, 0.019, () => {
    const center = 900 + random() * 900;
    return [{ from: center * 0.6, to: center * 2.4, decay: 0.007 + random() * 0.008, level: 1 }];
  });

export const crowdStomp = (context: BaseAudioContext, random: Random) =>
  together(context, random, 0.5, 40, 0.021, () => [
    { tone: 52 + random() * 46, decay: 0.03 + random() * 0.035, level: 1 },
    { from: 50, to: 380, decay: 0.03, level: 1.5 },
  ]);

/** How far apart, in seconds, the first reflections off the boards, the glass and the ceiling arrive. */
const EARLY = [0.021, 0.034, 0.047, 0.068, 0.093];
const ROOM_SECONDS = 2.1;

/** Impulse response of a big, full arena. People soak up treble, so the tail gets darker as it fades. */
export const arenaRoom = (context: BaseAudioContext, random: Random) => {
  const buffer = makeBuffer(context, ROOM_SECONDS, 2);
  const rate = context.sampleRate;
  for (let channel = 0; channel < 2; channel++) {
    const out = buffer.getChannelData(channel);
    let low = 0;
    let lower = 0;
    let open = 0;
    for (let i = Math.round(0.018 * rate); i < out.length; i++) {
      const t = i / rate;
      if (i % 64 === 0 || !open) open = 1 - Math.exp((-TAU * (700 + 4600 * Math.exp(-t / 0.35))) / rate);
      low += open * (random() * 2 - 1 - low);
      lower += open * (low - lower);
      out[i] = lower * Math.exp((-6.9 * t) / ROOM_SECONDS) * Math.min(1, (t - 0.018) / 0.05);
    }
    for (const time of EARLY) {
      const at = Math.round((time + random() * 0.006) * rate);
      for (let i = 0; i < 24; i++) out[at + i] += (0.22 - time) * 1.6 * Math.exp(-i / 7);
    }
    // The last few ms reach zero exactly, so the tail cannot click.
    const fade = Math.round(0.05 * rate);
    for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
  }
  return buffer;
};
