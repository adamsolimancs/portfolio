import { createBank } from "@/game/audio/bank";
import { createMixer, type Mixer } from "@/game/audio/mixer";
import { createShow, type Show } from "@/game/audio/show";
import type { GameAudio, GameContext } from "@/game/core/types";

/** Seconds. Quick enough to feel instant, slow enough not to click. */
const MUTE_FADE = 0.08;
const HIDE_FADE = 0.1;
const RETURN_FADE = 0.4;

/** The sound of the Garden. Silent until `start`, and stays silent if the browser has no Web Audio. */
export const createAudio = (ctx: GameContext): GameAudio => {
  const loading = new AbortController();
  let context: AudioContext | null = null;
  let mixer: Mixer | null = null;
  let show: Show | null = null;
  let muted = false;
  let sleepTimer = 0;

  // Finding the speakers takes a while, and opening the first context would block the page until it is
  // done. Asking for the list of devices does it in the background. It needs no permission.
  navigator.mediaDevices?.enumerateDevices().catch(() => undefined);

  // iOS stops the context for calls and Siri, and only a touch may start it again.
  const wake = () => {
    if (!context || document.hidden || context.state === "running" || context.state === "closed") return;
    context.resume().catch(() => undefined);
  };

  const onVisibility = () => {
    if (!context) return;
    window.clearTimeout(sleepTimer);
    if (document.hidden) {
      mixer.setAudible(false, HIDE_FADE);
      sleepTimer = window.setTimeout(() => void context.suspend().catch(() => undefined), HIDE_FADE * 1500);
    } else {
      wake();
      mixer.setAudible(!muted, RETURN_FADE);
    }
  };

  const open = () => {
    if (typeof AudioContext === "undefined") return;
    try {
      context = new AudioContext({ latencyHint: "interactive" });
      mixer = createMixer(context, Math.random);
      const bank = createBank(context, Math.random);
      show = createShow(ctx, mixer, bank, Math.random);
      mixer.setAudible(!muted, MUTE_FADE);
      void bank.load(loading.signal);
    } catch {
      // No audio device, or too many contexts open. The game plays on without sound.
      show?.dispose();
      void context?.close().catch(() => undefined);
      context = mixer = show = null;
      return;
    }
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pointerdown", wake);
    window.addEventListener("keydown", wake);
  };

  return {
    async start() {
      if (loading.signal.aborted) return;
      if (!context) open();
      await context?.resume().catch(() => undefined);
    },
    setMuted(value) {
      muted = value;
      if (!document.hidden) mixer?.setAudible(!muted, MUTE_FADE);
    },
    update: () => show?.update(),
    dispose() {
      loading.abort();
      window.clearTimeout(sleepTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
      show?.dispose();
      void context?.close().catch(() => undefined);
      context = mixer = show = null;
    },
  };
};
