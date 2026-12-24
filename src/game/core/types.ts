import type { Camera, Object3D, Scene, Vector3, WebGLRenderer } from "three";

import type { GameEvents } from "@/game/core/events";
import type { Quality } from "@/game/core/quality";

export type Phase = "menu" | "playing" | "over";
export type Mode = "comeback" | "shootaround";

export type PlayerAction =
  /** Ball in hand: standing, dribbling or running. */
  | "dribble"
  /** Holding shoot. `charge` climbs from 0 and 1 is the perfect release, at the top of the jump. */
  | "charge"
  /** Ball has just left the hands. Hold the follow-through, then land. */
  | "follow"
  /** No ball: moving or waiting for a rebound. */
  | "free"
  /** Attacking the rim. `progress` runs 0 to 1 and the ball is released at DUNK_RELEASE. */
  | "dunk"
  | "celebrate";

export const DUNK_RELEASE = 0.62;

export type PlayerState = {
  /** Feet on the floor. `position.y` rises while airborne. */
  position: Vector3;
  velocity: Vector3;
  /** Radians about Y. 0 faces −Z, toward the basket. Positive turns left, toward −X. */
  heading: number;
  action: PlayerAction;
  /** Seconds since `action` last changed. */
  actionTime: number;
  charge: number;
  progress: number;
  sprinting: boolean;
};

export type BallState = {
  position: Vector3;
  velocity: Vector3;
  /** Radians per second about each world axis. */
  spin: Vector3;
  /** While true the player rig decides where the ball is. */
  held: boolean;
};

/** Written by gameplay, read by everything else. Never reassign its objects. */
export type FrameState = {
  /** Seconds since the engine started. Keeps running in menus. */
  time: number;
  phase: Phase;
  mode: Mode;
  /** Crowd energy, 0 (quiet) to 1 (the place is shaking). Already smoothed. */
  hype: number;
  player: PlayerState;
  ball: BallState;
  home: number;
  away: number;
  /** Seconds left. Infinity in shootaround. */
  clock: number;
  overtime: boolean;
  streak: number;
  makes: number;
  attempts: number;
};

export type GameContext = {
  scene: Scene;
  renderer: WebGLRenderer;
  camera: Camera;
  events: GameEvents;
  quality: Quality;
  state: FrameState;
  /** True when the visitor asked for less motion: no shake, no strobing lights. */
  reducedMotion: boolean;
};

export type GameSystem = {
  /** Added to the scene by the engine when present. */
  object?: Object3D;
  update: (dt: number) => void;
  dispose: () => void;
};

export type PlayerRig = GameSystem & {
  object: Object3D;
  /** Settles when the model is in the scene, or has failed to load. */
  loaded: Promise<void>;
  /** Center of the ball in world space while it is held, including the dribble. */
  ballAnchor: (out: Vector3) => Vector3;
};

export type Court = GameSystem & { object: Object3D };
export type Arena = GameSystem & { object: Object3D };
export type Crowd = GameSystem & { object: Object3D };

export type GameAudio = {
  /** Call from a user gesture. Browsers block sound before one. */
  start: () => Promise<void>;
  setMuted: (muted: boolean) => void;
  update: (dt: number) => void;
  dispose: () => void;
};
