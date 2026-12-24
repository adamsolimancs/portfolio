import {
  COURT_TAKES,
  CROWD_ORDER,
  FOLDER,
  LOOP_MARGIN,
  LOOP_SECONDS,
  type CourtSound,
  type CrowdSound,
  type LoopSound,
  type MadeSound,
  type ReactionSound,
} from "@/game/audio/manifest";
import { synthCourt, synthCrowd, type Random } from "@/game/audio/synth";

export type Loop = { buffer: AudioBuffer; start: number; end: number };

export type Bank = {
  /** One take of a court sound, never the same twice in a row. Always has something to play. */
  court: (name: CourtSound | MadeSound) => AudioBuffer;
  /** The reaction asked for, or on a slow connection another of its kind. Undefined if none is in yet. */
  reaction: (name: ReactionSound) => AudioBuffer | undefined;
  loop: (name: LoopSound) => Loop | undefined;
  load: (signal: AbortSignal) => Promise<void>;
};

/** Decoders pad MP3s differently, by up to 50 ms, so each take is found by its first loud sample. */
const SEARCH = 0.06;

const cutTake = (context: BaseAudioContext, sheet: AudioBuffer, start: number, length: number) => {
  const { sampleRate } = sheet;
  const data = sheet.getChannelData(0);
  const from = Math.max(0, Math.round((start - SEARCH) * sampleRate));
  const window = data.subarray(from, Math.round((start + length + SEARCH) * sampleRate));
  let peak = 0;
  for (const value of window) peak = Math.max(peak, Math.abs(value));
  let onset = window.findIndex((value) => Math.abs(value) > peak * 0.06);
  onset = Math.max(0, onset - Math.round(0.0008 * sampleRate));

  const count = Math.min(window.length - onset, Math.round(length * sampleRate));
  const take = context.createBuffer(1, count, sampleRate);
  const out = take.getChannelData(0);
  out.set(window.subarray(onset, onset + count));
  const fade = Math.min(count, Math.round(0.01 * sampleRate));
  for (let i = 0; i < fade; i++) out[count - 1 - i] *= i / fade;
  return take;
};

const kindOf = (name: ReactionSound) => name.split("-")[0];
const isLoop = (name: CrowdSound): name is LoopSound => name in LOOP_SECONDS;

export const createBank = (context: BaseAudioContext, random: Random): Bank => {
  const takes = new Map<CourtSound | MadeSound, AudioBuffer[]>();
  const lastTake = new Map<CourtSound | MadeSound, number>();
  const reactions = new Map<ReactionSound, AudioBuffer>();
  const loops = new Map<LoopSound, Loop>();

  const fetchSound = async (file: string, signal: AbortSignal) => {
    const response = await fetch(`${FOLDER}/${file}.mp3`, { signal });
    if (!response.ok) throw new Error(`${file}: ${response.status}`);
    return context.decodeAudioData(await response.arrayBuffer());
  };

  const loadCourt = async (signal: AbortSignal) => {
    const sheet = await fetchSound("court", signal);
    for (const [name, slots] of Object.entries(COURT_TAKES) as [CourtSound, (typeof COURT_TAKES)[CourtSound]][]) {
      takes.set(name, slots.map(([start, length]) => cutTake(context, sheet, start, length)));
      lastTake.delete(name);
    }
  };

  const loadCrowd = async (name: CrowdSound, signal: AbortSignal) => {
    let buffer: AudioBuffer;
    let recorded = true;
    try {
      buffer = await fetchSound(name, signal);
    } catch {
      if (signal.aborted) return;
      recorded = false;
      buffer = synthCrowd(context, name, isLoop(name) ? 6 : 4, random);
    }
    if (!isLoop(name)) reactions.set(name, buffer);
    else if (recorded) loops.set(name, { buffer, start: LOOP_MARGIN, end: LOOP_MARGIN + LOOP_SECONDS[name] });
    else loops.set(name, { buffer, start: 0, end: buffer.duration });
  };

  return {
    court(name) {
      let list = takes.get(name);
      if (!list) takes.set(name, (list = [0, 1, 2].map(() => synthCourt(context, name, random))));
      const last = lastTake.get(name) ?? -1;
      let index = Math.floor(random() * (list.length - (last >= 0 && list.length > 1 ? 1 : 0)));
      if (list.length > 1 && last >= 0 && index >= last) index++;
      lastTake.set(name, index);
      return list[index];
    },
    reaction(name) {
      const exact = reactions.get(name);
      if (exact) return exact;
      for (const [other, buffer] of reactions) if (kindOf(other) === kindOf(name)) return buffer;
    },
    loop: (name) => loops.get(name),
    async load(signal) {
      // A missing court file is fine: synthesized takes are already in place.
      await loadCourt(signal).catch(() => undefined);
      const queue = [...CROWD_ORDER];
      const worker = async () => {
        while (queue.length && !signal.aborted) await loadCrowd(queue.shift(), signal);
      };
      await Promise.all([worker(), worker(), worker()]);
    },
  };
};
