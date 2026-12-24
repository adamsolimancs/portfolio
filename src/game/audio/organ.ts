import type { Mixer } from "@/game/audio/mixer";

export type Organ = {
  note: (at: number, seconds: number, midi: number, level: number, soft: boolean, destination: AudioNode) => void;
  /** Connect players here. */
  input: AudioNode;
};

/** Drawbar levels by harmonic of a pipe one octave below the key, the way a tonewheel organ is built. */
const BRIGHT = { 1: 0.5, 2: 1, 3: 0.55, 4: 0.8, 6: 0.42, 8: 0.45, 10: 0.16, 12: 0.18, 16: 0.24 };
const SOFT = { 1: 0.45, 2: 1, 3: 0.12, 4: 0.32, 8: 0.05 };

const drawbars = (context: BaseAudioContext, bars: Record<number, number>) => {
  const imag = new Float32Array(17);
  for (const [harmonic, level] of Object.entries(bars)) imag[Number(harmonic)] = level;
  return context.createPeriodicWave(new Float32Array(17), imag);
};

const wobble = (context: BaseAudioContext, hertz: number, depth: number, target: AudioParam) => {
  const oscillator = context.createOscillator();
  oscillator.frequency.value = hertz;
  const amount = context.createGain();
  amount.gain.value = depth;
  oscillator.connect(amount).connect(target);
  oscillator.start();
};

/** An arena organ: drawbars, a rotating speaker, and a public address system with no deep bass or sparkle. */
export const createOrgan = (mixer: Mixer): Organ => {
  const { context } = mixer;
  const bright = drawbars(context, BRIGHT);
  const soft = drawbars(context, SOFT);

  // The rotating speaker bends pitch and level a little, six times a second.
  const input = context.createGain();
  const rotor = context.createDelay(0.02);
  rotor.delayTime.value = 0.004;
  const swell = context.createGain();
  wobble(context, 6.3, 0.00022, rotor.delayTime);
  wobble(context, 6.3, 0.1, swell.gain);

  const highpass = context.createBiquadFilter();
  highpass.type = "highpass";
  highpass.frequency.value = 110;
  const horn = context.createBiquadFilter();
  horn.type = "peaking";
  horn.frequency.value = 1300;
  horn.gain.value = 3;
  const lowpass = context.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.value = 5200;

  input.connect(rotor).connect(swell).connect(highpass).connect(horn).connect(lowpass);
  lowpass.connect(mixer.house);
  const echo = context.createGain();
  echo.gain.value = 0.6;
  lowpass.connect(echo).connect(mixer.room);

  return {
    input,
    note(at, seconds, midi, level, isSoft, destination) {
      const oscillator = context.createOscillator();
      oscillator.setPeriodicWave(isSoft ? soft : bright);
      // The wave's second harmonic is the written pitch.
      oscillator.frequency.value = 220 * 2 ** ((midi - 69) / 12);
      const gain = context.createGain();
      const attack = isSoft ? 0.03 : 0.007;
      const release = isSoft ? 0.09 : 0.025;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(level, at + attack);
      gain.gain.setTargetAtTime(0, at + Math.max(attack, seconds), release);
      oscillator.connect(gain).connect(destination);
      oscillator.start(at);
      oscillator.stop(at + seconds + release * 8);
    },
  };
};
