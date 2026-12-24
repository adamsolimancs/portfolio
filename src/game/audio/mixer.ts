import { arenaRoom, type Random } from "@/game/audio/synth";

export type Mixer = {
  context: BaseAudioContext;
  /** Bed and reactions. Compressed, so roars can pile up. */
  crowd: GainNode;
  /** Organ, claps, horn. */
  house: GainNode;
  /** Ball, rim, shoes. Uncompressed: a compressor would delay it by 6 ms. */
  court: GainNode;
  /** Anything sent here rings through the arena. */
  room: GainNode;
  setAudible: (audible: boolean, seconds: number) => void;
  /** Call often. If the calls stop because the game is paused, the mix sinks into the background. */
  keepAlive: () => void;
};

/** The ceiling's curve spans inputs of ±CEILING_RANGE, because a WaveShaper clips anything past ±1. */
const CEILING_RANGE = 3;
const CEILING_KNEE = 0.7;
const CEILING_TOP = 0.96;

const PAUSED_LEVEL = 0.22;
const PAUSED_AFTER = 0.6;

/** Straight through at normal levels, then bends smoothly toward CEILING_TOP. Adds no delay. */
const ceilingCurve = () => {
  const curve = new Float32Array(4097);
  const room = CEILING_TOP - CEILING_KNEE;
  for (let i = 0; i < curve.length; i++) {
    const x = ((i / (curve.length - 1)) * 2 - 1) * CEILING_RANGE;
    const size = Math.abs(x);
    curve[i] = size <= CEILING_KNEE ? x : Math.sign(x) * (CEILING_KNEE + room * Math.tanh((size - CEILING_KNEE) / room));
  }
  return curve;
};

export const createMixer = (context: BaseAudioContext, random: Random): Mixer => {
  const output = context.createGain();
  output.gain.value = 0;
  output.connect(context.destination);

  const ceiling = context.createWaveShaper();
  ceiling.curve = ceilingCurve();
  ceiling.connect(output);

  const presence = context.createGain();
  const intoCeiling = context.createGain();
  intoCeiling.gain.value = 1 / CEILING_RANGE;
  presence.connect(intoCeiling).connect(ceiling);

  const glue = context.createDynamicsCompressor();
  glue.threshold.value = -15;
  glue.knee.value = 10;
  glue.ratio.value = 3;
  glue.attack.value = 0.012;
  glue.release.value = 0.28;
  // The node adds its own make-up gain. This takes it back out.
  const trim = context.createGain();
  trim.gain.value = 0.52;
  glue.connect(trim).connect(presence);

  const bus = (destination: AudioNode) => {
    const gain = context.createGain();
    gain.connect(destination);
    return gain;
  };
  const crowd = bus(glue);
  const house = bus(glue);
  const court = bus(presence);

  const convolver = context.createConvolver();
  convolver.buffer = arenaRoom(context, random);
  convolver.connect(presence);
  const room = bus(convolver);

  return {
    context,
    crowd,
    house,
    court,
    room,
    setAudible(audible, seconds) {
      output.gain.cancelScheduledValues(context.currentTime);
      output.gain.setTargetAtTime(audible ? 1 : 0, context.currentTime, seconds / 5);
    },
    keepAlive() {
      const now = context.currentTime;
      presence.gain.cancelScheduledValues(now);
      presence.gain.setTargetAtTime(1, now, 0.06);
      presence.gain.setTargetAtTime(PAUSED_LEVEL, now + PAUSED_AFTER, 0.15);
    },
  };
};
