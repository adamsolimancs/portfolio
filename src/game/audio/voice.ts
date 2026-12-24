import type { Mixer } from "@/game/audio/mixer";

export type Cue = {
  gain: number;
  rate?: number;
  /** −1 left to 1 right. */
  pan?: number;
  /** Context time. Now if left out. */
  at?: number;
  /** Seconds into the buffer. */
  offset?: number;
  /** Cuts the sound short after this many seconds, with a fade. */
  length?: number;
  fadeIn?: number;
  fadeOut?: number;
  /** Cutoff in Hz, for things that are far away or muffled. */
  lowpass?: number;
  /** Share sent into the arena's reverb. */
  echo?: number;
};

/** Plays a buffer once. The browser frees the nodes when it ends. */
export const playCue = (mixer: Mixer, buffer: AudioBuffer, bus: AudioNode, cue: Cue) => {
  const { context } = mixer;
  const at = Math.max(cue.at ?? 0, context.currentTime);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = cue.rate ?? 1;

  const gain = context.createGain();
  if (cue.fadeIn) {
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(cue.gain, at + cue.fadeIn);
  } else {
    gain.gain.value = cue.gain;
  }

  let head: AudioNode = source;
  if (cue.lowpass) {
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cue.lowpass;
    filter.Q.value = 0.5;
    head = head.connect(filter);
  }
  head = head.connect(gain);
  // Safari before 14.1 has no StereoPanner. The sound then stays in the middle.
  if (cue.pan && context.createStereoPanner) {
    const panner = context.createStereoPanner();
    panner.pan.value = cue.pan;
    head = head.connect(panner);
  }
  head.connect(bus);
  if (cue.echo) {
    const send = context.createGain();
    send.gain.value = cue.echo;
    head.connect(send).connect(mixer.room);
  }

  source.start(at, cue.offset ?? 0);
  if (cue.length) {
    const fade = cue.fadeOut ?? 0.1;
    gain.gain.setTargetAtTime(0, at + cue.length, fade / 4);
    source.stop(at + cue.length + fade * 1.5);
  }
};
