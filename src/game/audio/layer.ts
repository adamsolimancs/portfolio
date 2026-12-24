import type { Bank } from "@/game/audio/bank";
import type { LoopSound } from "@/game/audio/manifest";
import type { Mixer } from "@/game/audio/mixer";
import type { Random } from "@/game/audio/synth";

export type Layer = {
  /** Starts the loop once its file is in, and lets the voices drift. */
  update: () => void;
  /** Moves toward `level`, covering about two thirds of the way in `seconds`. */
  setLevel: (level: number, seconds: number) => void;
};

/** Slightly different speeds, so the two copies only line up again after many minutes. */
const VOICE_RATES = [0.968, 1.027];
const DRIFT_DB = 2.5;

/**
 * An endless crowd texture from one short loop. Two copies run at different speeds with their sides
 * swapped, and each wanders in level, so no moment ever comes back the same way.
 */
export const createLayer = (
  mixer: Mixer,
  bank: Bank,
  name: LoopSound,
  destination: AudioNode,
  random: Random,
): Layer => {
  const { context } = mixer;
  const output = context.createGain();
  output.gain.value = 0;
  output.connect(destination);

  let voices: { gain: GainNode; driftAt: number }[] = [];
  let level = 0;

  const begin = () => {
    const loop = bank.loop(name);
    if (!loop) return;
    voices = VOICE_RATES.map((rate, index) => {
      const source = context.createBufferSource();
      source.buffer = loop.buffer;
      source.loop = true;
      source.loopStart = loop.start;
      source.loopEnd = loop.end;
      source.playbackRate.value = rate;
      const gain = context.createGain();
      gain.gain.value = 0;
      if (index === 0) {
        source.connect(gain);
      } else {
        const split = context.createChannelSplitter(2);
        const merge = context.createChannelMerger(2);
        source.connect(split);
        split.connect(merge, 0, 1);
        split.connect(merge, 1, 0);
        merge.connect(gain);
      }
      gain.connect(output);
      const length = loop.end - loop.start;
      source.start(context.currentTime, loop.start + (((index * 0.5 + random() * 0.4) * length) % length));
      return { gain, driftAt: 0 };
    });
  };

  return {
    update() {
      if (!voices.length) begin();
      const now = context.currentTime;
      for (const voice of voices) {
        if (now < voice.driftAt) continue;
        voice.driftAt = now + 1.5 + random() * 3;
        voice.gain.gain.setTargetAtTime(0.7 * 10 ** (((random() * 2 - 1) * DRIFT_DB) / 20), now, 0.8);
      }
    },
    setLevel(next, seconds) {
      if (next === level || (Math.abs(next - level) < 0.004 && next !== 0)) return;
      level = next;
      output.gain.setTargetAtTime(next, context.currentTime, seconds);
    },
  };
};
