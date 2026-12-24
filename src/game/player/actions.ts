import { DUNK_RELEASE } from "@/game/core/types";
import { createClip, createTrack, type ArmKey } from "@/game/player/pose";

/** Hands around the ball at chest height, before the shooting hand slides underneath. */
const gatherRight: ArmKey = { elbow: [0.6, -0.6, 0.55], fingers: [-0.25, 0.75, -0.6], palm: [-0.75, 0.25, -0.6], curl: 0.3, spread: 1, grip: 1, loose: 0 };
const gatherLeft: ArmKey = { elbow: [-0.75, -0.6, 0.35], fingers: [0.2, 0.75, -0.62], palm: [0.88, 0.12, -0.45], curl: 0.3, spread: 1, grip: 1, loose: 0 };

/** Jump shot, keyed by charge. The feet leave the floor at 0.45 and 1 is the top of the jump. */
export const shotClip = createClip([
  {
    at: 0,
    hips: [0, 1.0, 0.08, 0.22, -0.04, 0],
    chest: [0.34, -0.08, 0],
    head: [0, 0, 0, 1],
    right: gatherRight,
    left: gatherLeft,
    footL: [-0.19, 0, -0.1, 0.1, 0],
    footR: [0.17, 0, -0.16, -0.04, 0],
  },
  {
    at: 0.22,
    hips: [0, 0.92, 0.13, 0.3, -0.07, 0],
    chest: [0.4, -0.12, 0],
    right: { fingers: [-0.15, 0.88, -0.1], palm: [-0.6, 0.2, -0.78] },
  },
  {
    at: 0.35,
    hips: [0, 1.04, 0.06, 0.16, -0.09, 0],
    chest: [0.18, -0.15, 0],
    right: { elbow: [0.15, -0.9, 0.3], fingers: [-0.05, 0.92, 0.35], palm: [-0.3, 0.55, -0.78] },
    left: { elbow: [-0.8, -0.6, -0.1], fingers: [0.1, 0.93, -0.3], palm: [0.97, 0.05, -0.2] },
    footL: [-0.19, 0, -0.1, 0.1, 0.12],
    footR: [0.17, 0, -0.16, -0.04, 0.12],
  },
  {
    at: 0.46,
    hips: [0, 1.2, 0, 0.03, -0.1, 0],
    chest: [0.02, -0.17, 0],
    right: { elbow: [0, -0.95, -0.35], fingers: [0, 0.62, 0.78], palm: [-0.08, 0.82, -0.57] },
    left: { fingers: [0.08, 0.98, 0], palm: [1, -0.05, 0.05] },
    footL: [-0.17, 0, -0.1, 0.1, 0.62],
    footR: [0.15, 0, -0.16, -0.04, 0.62],
  },
  {
    at: 0.68,
    hips: [0, 1.19, -0.01, -0.02, -0.1, 0],
    chest: [-0.05, -0.18, 0],
    right: { elbow: [-0.02, -0.5, -0.86], fingers: [0, 0.5, 0.86], palm: [-0.03, 0.86, -0.5] },
    footL: [-0.15, -0.03, -0.03, 0.1, 0.86],
    footR: [0.13, -0.03, -0.1, -0.04, 0.84],
  },
  {
    at: 1,
    hips: [0, 1.18, -0.02, -0.02, -0.08, 0],
    chest: [-0.03, -0.2, 0.03],
    right: { elbow: [0.1, -0.6, -0.7], fingers: [0, 0.83, 0.55], palm: [0, 0.55, -0.83], shrug: 0.12 },
    left: { elbow: [-0.85, -0.45, -0.3], fingers: [0.05, 0.98, 0.1], palm: [1, -0.05, 0.05] },
    footL: [-0.14, -0.05, 0.02, 0.1, 0.95],
    footR: [0.13, -0.05, -0.07, -0.04, 0.92],
  },
  { at: 1.25, hips: [0, 1.16, -0.02, 0, -0.08, 0], right: { shrug: 0.14 } },
]);

/** Center of the ball during the shot: pocket, dip, up past the chest, set point above the forehead, extension. */
export const shotBall = createTrack(
  [0, 0.13, 0.24, 0.35, 0.48, 0.68, 1, 1.25],
  [
    [0.13, 1.02, -0.36],
    [0.15, 0.95, -0.36],
    [0.16, 0.9, -0.34],
    [0.16, 1.22, -0.36],
    [0.14, 1.72, -0.34],
    [0.115, 2.09, -0.23],
    [0.1, 2.49, -0.38],
    [0.1, 2.5, -0.4],
  ],
);

/** After release, keyed by seconds. The wrist snaps in the first tenth and the arm stays up through the flight. */
export const followClip = createClip([
  {
    at: 0,
    hips: [0, 1.17, -0.02, -0.02, -0.08, 0],
    chest: [-0.03, -0.2, 0.03],
    head: [0, 0, 0, 1],
    right: { hand: [-0.08, 0.64, -0.29], elbow: [0.1, -0.6, -0.7], fingers: [0, 0.83, 0.55], palm: [0, 0.55, -0.83], curl: 0.3, spread: 0.9, grip: 0, loose: 0, shrug: 0.14 },
    left: { hand: [0.1, 0.42, -0.3], elbow: [-0.85, -0.45, -0.3], fingers: [0.05, 0.98, 0.1], palm: [1, -0.05, 0.05], curl: 0.25, spread: 0.8, grip: 0, loose: 0 },
    footL: [-0.15, -0.05, 0.01, 0.1, 0.92],
    footR: [0.14, -0.05, -0.08, -0.04, 0.9],
  },
  { at: 0.06, right: { hand: [-0.08, 0.65, -0.34], fingers: [0, 0.6, -0.8], palm: [0, -0.8, -0.6] } },
  { at: 0.13, right: { fingers: [-0.03, -0.45, -0.9], palm: [0, -0.9, 0.45], curl: 0.42, spread: 0.5 } },
  { at: 0.3, hips: [0, 1.12, 0, 0.04, -0.08, 0], chest: [0.06, -0.18, 0.02], left: { hand: [0, 0.3, -0.38], curl: 0.3 }, footL: [-0.2, 0, -0.08, 0.1, 0.3], footR: [0.18, 0, -0.14, -0.04, 0.3] },
  { at: 0.5, hips: [0, 1.07, 0.03, 0.08, -0.06, 0], chest: [0.1, -0.15, 0], footL: [-0.2, 0, -0.08, 0.1, 0], footR: [0.18, 0, -0.14, -0.04, 0] },
  { at: 0.95, right: { hand: [-0.07, 0.62, -0.38] }, left: { hand: [-0.04, 0.05, -0.42], elbow: [-0.7, -0.8, 0.1] } },
  {
    at: 1.5,
    hips: [0, 1.06, 0.04, 0.1, -0.03, 0],
    chest: [0.14, -0.05, 0],
    right: { hand: [0.06, -0.3, -0.36], elbow: [0.6, -0.7, 0.4], fingers: [-0.2, 0.1, -0.97], palm: [-0.8, -0.5, 0.1], curl: 0.45, spread: 0.4 },
    left: { hand: [-0.06, -0.3, -0.36], elbow: [-0.6, -0.7, 0.4], fingers: [0.2, 0.1, -0.97], palm: [0.8, -0.5, 0.1], curl: 0.45, spread: 0.4 },
  },
]);

/** One-hand dunk, keyed by progress. */
export const dunkClip = createClip([
  {
    at: 0,
    hips: [0, 1.0, 0.04, 0.24, 0, 0],
    chest: [0.4, 0, 0],
    head: [0, 0, 0, 1],
    right: gatherRight,
    left: gatherLeft,
    footL: [-0.14, 0, -0.1, 0, 0],
    footR: [0.14, 0, -0.1, 0, 0],
  },
  { at: 0.2, hips: [0, 0.99, 0.05, 0.16, -0.1, 0], chest: [0.26, -0.18, 0], footL: [-0.1, 0, -0.1, 0, 0.5], footR: [0.13, 0.2, -0.1, 0, 0.6] },
  {
    at: 0.42,
    hips: [0, 1.17, 0, -0.12, -0.18, 0.04],
    chest: [-0.24, -0.42, -0.06],
    right: { elbow: [0.75, 0.05, 0.7], fingers: [-0.15, 0.55, 0.8], palm: [-0.35, 0.72, -0.55], shrug: 0.1 },
    left: { hand: [-0.12, 0.2, -0.5], elbow: [-0.8, -0.5, 0.1], fingers: [0.1, 0.35, -0.93], palm: [0.4, -0.85, -0.3], curl: 0.25, spread: 0.7, grip: 0 },
    footL: [-0.12, -0.02, 0.22, 0.05, 1.0],
    footR: [0.15, 0.42, -0.2, -0.05, 0.75],
  },
  {
    at: 0.53,
    hips: [0, 1.17, -0.02, -0.05, -0.08, 0.03],
    chest: [-0.1, -0.16, 0],
    right: { elbow: [0.7, -0.1, 0.2], fingers: [-0.1, 0.72, -0.1], palm: [-0.2, 0.1, -0.97], shrug: 0.24 },
    left: { hand: [-0.2, 0, -0.46] },
    footR: [0.15, 0.36, -0.12, -0.05, 0.8],
  },
  {
    at: DUNK_RELEASE,
    hips: [0, 1.16, -0.03, 0.12, 0.08, 0],
    chest: [0.22, 0.2, 0.05],
    right: { elbow: [0.8, 0, 0.35], fingers: [-0.05, -0.12, -0.99], palm: [0, -0.96, -0.2], curl: 0.35, shrug: 0.3, grip: 1 },
    left: { hand: [-0.32, -0.12, -0.3], elbow: [-0.9, -0.3, 0.3] },
    footL: [-0.13, 0.1, 0.26, 0.05, 1.05],
    footR: [0.15, 0.22, 0.06, -0.05, 0.95],
  },
  {
    // The body drops until it hangs from a straight arm, legs swinging through.
    at: 0.72,
    hips: [-0.06, 0.95, -0.02, -0.16, 0.12, 0.05],
    chest: [-0.04, 0.24, 0.1],
    right: { elbow: [0.9, -0.3, 0.3], fingers: [-0.02, -0.4, -0.9], palm: [0, -0.9, 0.4], curl: 0.95, spread: 0.2 },
    footL: [-0.17, 0.0, -0.24, 0.05, 0.7],
    footR: [0.1, 0.05, -0.32, -0.05, 0.7],
  },
  { at: 0.79, hips: [-0.04, 0.96, -0.05, -0.05, 0.1, 0.03], chest: [0.04, 0.2, 0.08], footL: [-0.17, 0.02, -0.05, 0.05, 0.8], footR: [0.12, 0.05, -0.12, -0.05, 0.8] },
  {
    at: 0.88,
    hips: [0, 1.1, 0, 0.05, 0, 0],
    chest: [0.1, 0.02, 0],
    right: { hand: [0.12, 0.42, -0.36], elbow: [0.8, -0.5, 0.1], fingers: [0, 0.2, -0.98], palm: [0, -0.98, -0.2], curl: 0.4, spread: 0.5, grip: 0, shrug: 0.05 },
    footL: [-0.19, 0.04, -0.06, 0.08, 0.5],
    footR: [0.19, 0.04, -0.12, -0.08, 0.5],
  },
  {
    at: 1,
    hips: [0, 1.02, 0.08, 0.2, 0, 0],
    chest: [0.3, 0, 0],
    right: { hand: [0.16, -0.22, -0.36], elbow: [0.8, -0.6, 0.4], palm: [-0.4, -0.9, 0], loose: 0.4 },
    left: { hand: [-0.16, -0.22, -0.36], elbow: [-0.8, -0.6, 0.4], palm: [0.4, -0.9, 0], loose: 0.4 },
    footL: [-0.22, 0, -0.08, 0.12, 0],
    footR: [0.22, 0, -0.14, -0.12, 0],
  },
]);

/** Center of the ball on the way to the rim. The last stretch is blended toward the rim itself. */
export const dunkBall = createTrack(
  [0, 0.12, 0.24, 0.42, 0.53, DUNK_RELEASE, 1],
  [
    [0.14, 1.02, -0.38],
    [0.17, 0.95, -0.36],
    [0.24, 1.18, -0.3],
    [0.42, 2.06, 0.2],
    [0.3, 2.34, -0.08],
    [0.05, 2.12, -0.46],
    [0.05, 2.12, -0.46],
  ],
);

const relaxedFeet = { footL: [-0.2, 0, -0.08, 0.14, 0], footR: [0.2, 0, -0.14, -0.14, 0] } as const;
const feet = () => ({ footL: [...relaxedFeet.footL] as [number, number, number, number, number], footR: [...relaxedFeet.footR] as [number, number, number, number, number] });
const down = (side: number): ArmKey => ({
  hand: [side * 0.12, -0.46, -0.2],
  elbow: [side * 0.6, -0.4, 0.7],
  fingers: [0, -0.8, -0.6],
  palm: [-side, 0, 0],
  curl: 0.5,
  spread: 0.2,
  grip: 0,
  loose: 1,
});

/** Goggles: both hands around the eyes, held while bouncing backwards. */
const goggles = createClip([
  { at: 0, hips: [0, 1.08, 0.03, 0.06, 0, 0], chest: [0.08, 0, 0], head: [0, 0, 0, 0.5], right: down(1), left: down(-1), ...feet() },
  {
    at: 0.32,
    hips: [0, 1.1, 0, -0.02, 0, 0],
    chest: [-0.06, 0, 0],
    right: { hand: [-0.12, 0.05, -0.17], elbow: [1, -0.75, 0], fingers: [-0.12, 0.96, 0.25], palm: [-0.6, -0.15, 0.78], curl: 0.7, spread: 0.9, loose: 0 },
    left: { hand: [0.12, 0.05, -0.17], elbow: [-1, -0.75, 0], fingers: [0.12, 0.96, 0.25], palm: [0.6, -0.15, 0.78], curl: 0.7, spread: 0.9, loose: 0 },
  },
  { at: 0.7, hips: [0, 1.12, 0, -0.04, 0.1, 0], chest: [-0.1, 0.14, 0] },
  { at: 1.15, hips: [0, 1.1, 0, -0.04, -0.1, 0], chest: [-0.1, -0.14, 0] },
  { at: 1.75, hips: [0, 1.08, 0.03, 0.06, 0, 0], chest: [0.08, 0, 0], head: [0, 0, 0, 0.6], right: down(1), left: down(-1) },
]);

/** Palms up, lifting the noise out of the crowd twice, chest out. */
const lifted = (side: number): ArmKey => ({
  hand: [side * 0.4, 0.4, -0.22],
  elbow: [side * 0.7, -0.8, 0.1],
  fingers: [side * 0.75, 0.6, -0.2],
  palm: [-side * 0.45, 0.8, -0.2],
  curl: 0.2,
  spread: 0.8,
  loose: 0,
});
const lowered = (side: number): ArmKey => ({ hand: [side * 0.34, -0.08, -0.34], elbow: [side * 0.6, -0.8, 0.4], fingers: [side * 0.75, 0.1, -0.6], palm: [0, 1, -0.1] });
const raiseTheCrowd = createClip([
  { at: 0, hips: [0, 1.08, 0.03, 0.06, 0, 0], chest: [0.08, 0, 0], head: [0, 0, 0, 0.3], right: down(1), left: down(-1), ...feet() },
  { at: 0.28, hips: [0, 1.0, 0.05, 0.14, 0.08, 0], chest: [0.2, 0.12, 0], right: { ...lowered(1), curl: 0.2, spread: 0.8, loose: 0 }, left: { ...lowered(-1), curl: 0.2, spread: 0.8, loose: 0 } },
  { at: 0.62, hips: [0, 1.12, -0.02, -0.06, 0.1, 0], chest: [-0.18, 0.16, 0], head: [-0.2, 0, 0, 0.2], right: lifted(1), left: lifted(-1) },
  { at: 0.95, hips: [0, 1.02, 0.04, 0.12, -0.06, 0], chest: [0.12, -0.08, 0], head: [0, 0, 0, 0.2], right: lowered(1), left: lowered(-1) },
  { at: 1.28, hips: [0, 1.12, -0.02, -0.08, -0.1, 0], chest: [-0.22, -0.16, 0], head: [-0.25, 0, 0, 0.2], right: lifted(1), left: lifted(-1) },
  { at: 1.55, chest: [-0.2, -0.05, 0] },
  { at: 2.0, hips: [0, 1.08, 0.03, 0.06, 0, 0], chest: [0.08, 0, 0], head: [0, 0, 0, 0.6], right: down(1), left: down(-1) },
]);

/** Fist pump: wind up high, then rip it down with the whole body. */
const fistPump = createClip([
  { at: 0, hips: [0, 1.08, 0.03, 0.06, 0, 0], chest: [0.08, 0, 0], head: [0, 0, 0, 0.6], right: down(1), left: down(-1), ...feet() },
  {
    at: 0.24,
    hips: [0, 1.13, 0, -0.04, -0.1, 0],
    chest: [-0.12, -0.25, 0],
    right: { hand: [0.12, 0.38, -0.3], elbow: [0.8, -0.5, -0.1], fingers: [-0.3, 0.9, 0.1], palm: [-0.7, -0.2, 0.6], curl: 1.5, spread: 0, loose: 0 },
    left: { hand: [-0.14, -0.28, -0.3], elbow: [-0.8, -0.5, 0.5], curl: 1.4 },
  },
  {
    at: 0.42,
    hips: [0, 0.98, 0.08, 0.2, 0.08, 0],
    chest: [0.36, 0.2, 0],
    head: [0.15, 0, 0, 0.2],
    right: { hand: [0.1, -0.2, -0.24], elbow: [0.7, -0.4, 0.8], fingers: [-0.35, 0.65, -0.65], palm: [-0.65, 0.35, 0.6] },
  },
  { at: 0.8, hips: [0, 1.0, 0.07, 0.17, 0.06, 0], chest: [0.3, 0.16, 0] },
  { at: 1.4, hips: [0, 1.08, 0.03, 0.06, 0, 0], chest: [0.08, 0, 0], head: [0, 0, 0, 0.6], right: down(1), left: down(-1) },
]);

/** Each starts and ends with the arms down, so they can follow one another. */
export const celebrations = [fistPump, goggles, raiseTheCrowd];
export const CELEBRATION_SECONDS = 2.2;
