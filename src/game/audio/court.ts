import { Vector3, type Camera } from "three";

import type { Bank } from "@/game/audio/bank";
import type { CourtSound, MadeSound } from "@/game/audio/manifest";
import type { Mixer } from "@/game/audio/mixer";
import type { Random } from "@/game/audio/synth";
import { playCue, type Cue } from "@/game/audio/voice";
import { HOOP } from "@/game/core/constants";
import type { EventMap, Surface } from "@/game/core/events";

export type CourtSounds = {
  hit: (hit: EventMap["ball:hit"]) => void;
  net: (net: EventMap["ball:net"]) => void;
  slam: () => void;
  dribble: (bounce: EventMap["dribble"]) => void;
  step: (step: EventMap["footstep"]) => void;
  squeak: (squeak: EventMap["squeak"]) => void;
  caught: (at: EventMap["ball:caught"]) => void;
};

const RIM = new Vector3(0, HOOP.rimHeight, -HOOP.rimZ);
/** Within this many meters everything is at full level. Beyond it sound falls off gently, as on TV. */
const NEAR = 5;
const FALLOFF = 0.45;
/** A ball rattling on the rim touches it many times. Hits closer together than this blur into one. */
const REPEAT_GAP = 0.045;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export const createCourtSounds = (mixer: Mixer, bank: Bank, camera: Camera, random: Random): CourtSounds => {
  const local = new Vector3();
  const lastHit: Record<Surface, number> = { floor: -1, rim: -1, backboard: -1, stanchion: -1 };

  const play = (name: CourtSound | MadeSound, position: Vector3, level: number, cue: Partial<Cue> = {}) => {
    if (level < 0.01) return;
    local.copy(position).applyMatrix4(camera.matrixWorldInverse);
    const distance = local.length();
    const near = NEAR / (NEAR + Math.max(0, distance - NEAR) * FALLOFF);
    playCue(mixer, bank.court(name), mixer.court, {
      echo: 0.22,
      ...cue,
      gain: level * near * (0.86 + random() * 0.28),
      rate: (cue.rate ?? 1) * (0.96 + random() * 0.08),
      pan: Math.min(0.85, Math.max(-0.85, (local.x / Math.max(3, distance)) * 1.1)),
    });
  };

  return {
    hit({ surface, speed, position }) {
      const now = mixer.context.currentTime;
      if (now - lastHit[surface] < REPEAT_GAP) return;
      lastHit[surface] = now;
      const force = clamp01(speed / 8);
      if (surface === "floor") {
        play("bounce", position, 0.95 * force ** 1.1, { rate: 0.94 + force * 0.08, lowpass: 1800 + force * 9000 });
      } else if (surface === "rim") {
        play("rim", position, 0.8 * force ** 0.7, { rate: 0.95 + (1 - force) * 0.15, lowpass: 3000 + force * 10000, echo: 0.35 });
      } else if (surface === "backboard") {
        // Glass gives a low thud first. The rattle of the frame is on top of it.
        play("bounce", position, 0.75 * force ** 0.8, { rate: 0.8, lowpass: 900 });
        play("board", position, 0.55 * force ** 0.8, { rate: 0.92, lowpass: 5200, echo: 0.35 });
      } else {
        play("bounce", position, 0.6 * force, { rate: 0.68, lowpass: 700, echo: 0.3 });
      }
    },
    net({ speed, clean }) {
      const snap = clamp01(speed / 9);
      if (clean) {
        play("swish", RIM, 0.95 + 0.3 * snap, { rate: 0.98 + snap * 0.08, echo: 0.42 });
        play("air", RIM, 0.2 + 0.08 * snap, { echo: 0.3 });
      } else {
        play("swish", RIM, 0.5 + 0.2 * snap, { rate: 0.84, lowpass: 2600, echo: 0.25 });
      }
    },
    slam() {
      play("rim", RIM, 0.75, { rate: 0.74, echo: 0.5 });
      play("board", RIM, 0.6, { rate: 0.7, lowpass: 3200, echo: 0.5 });
      play("bounce", RIM, 0.75, { rate: 0.6, lowpass: 600, echo: 0.4 });
    },
    dribble({ position, strength }) {
      const force = clamp01(strength);
      play("bounce", position, 0.22 + 0.4 * force, { rate: 0.98 + force * 0.05, lowpass: 3500 + force * 8000 });
    },
    step({ position, strength }) {
      play("step", position, 0.05 + 0.2 * clamp01(strength), { echo: 0.12 });
    },
    squeak({ position, strength }) {
      play("squeak", position, 0.07 + 0.13 * clamp01(strength), { rate: 0.92 + random() * 0.2, echo: 0.4 });
    },
    caught({ position }) {
      play("catch", position, 0.3, { lowpass: 5000 });
    },
  };
};
