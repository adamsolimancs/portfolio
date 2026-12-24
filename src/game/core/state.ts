import { Vector3 } from "three";

import type { FrameState } from "@/game/core/types";

export const createState = (): FrameState => ({
  time: 0,
  phase: "menu",
  mode: "comeback",
  hype: 0.2,
  player: {
    position: new Vector3(0, 0, -5),
    velocity: new Vector3(),
    heading: 0,
    action: "dribble",
    actionTime: 0,
    charge: 0,
    progress: 0,
    sprinting: false,
  },
  ball: { position: new Vector3(0, 1, -5), velocity: new Vector3(), spin: new Vector3(), held: true },
  home: 0,
  away: 0,
  clock: Infinity,
  overtime: false,
  streak: 0,
  makes: 0,
  attempts: 0,
});
