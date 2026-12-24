import type { Vector3 } from "three";

import { layForward, MeshBuilder, type LoftOptions, type Ring } from "@/game/crowd/body/meshBuilder";
import { BODY, BONE, PART, SKULL } from "@/game/crowd/rig";

/** From a figure a few pixels tall on a phone, over the upper bowl and the first rows, to courtside. */
export const DETAIL = { tiny: 0, far: 1, middle: 2, full: 3 } as const;
export type Detail = (typeof DETAIL)[keyof typeof DETAIL];

const TORSO: Ring[] = [
  { y: -0.145, rx: 0.13, rz: 0.09, parent: 1, ao: 0.35, detail: 3 },
  { y: -0.165, rx: 0.183, rz: 0.13, parent: 1, ao: 0.6 },
  { y: -0.09, rx: 0.184, rz: 0.13, parent: 0.95, ao: 0.72, detail: 3 },
  { y: 0.02, rx: 0.171, rz: 0.121, parent: 0.6, ao: 0.82, detail: 2 },
  { y: 0.1, rx: 0.166, rz: 0.116, parent: 0.2, ao: 0.88, detail: 3 },
  { y: 0.19, rx: 0.176, rz: 0.121, ao: 0.92, detail: 3 },
  { y: 0.28, rx: 0.191, rz: 0.127, cz: -0.004 },
  { y: 0.34, rx: 0.2, rz: 0.114, detail: 3 },
  { y: 0.38, rx: 0.184, rz: 0.097, detail: 2 },
  { y: 0.41, rx: 0.132, rz: 0.083, detail: 3 },
  { y: 0.43, rx: 0.07, rz: 0.068, ao: 0.7 },
  { y: 0.436, rx: 0.02, rz: 0.02, ao: 0.6, detail: 3 },
];

/** Trousers under the hem of the shirt. */
const PELVIS: Ring[] = [
  { y: -0.13, rx: 0.166, rz: 0.114, parent: 1, ao: 0.5 },
  { y: -0.18, rx: 0.17, rz: 0.112, parent: 1, ao: 0.75 },
  { y: -0.2, rx: 0.12, rz: 0.08, parent: 1, ao: 0.6, detail: 3 },
  { y: -0.204, rx: 0.02, rz: 0.02, parent: 1, ao: 0.5 },
];

const ARM: Ring[] = [
  { y: -0.045, rx: 0.02, rz: 0.02, detail: 3 },
  { y: -0.03, rx: 0.046, rz: 0.046 },
  { y: 0.025, rx: 0.06, rz: 0.058, detail: 2 },
  { y: 0.1, rx: 0.055, rz: 0.056, detail: 3 },
  { y: 0.2, rx: 0.047, rz: 0.049, detail: 3 },
  { y: 0, rx: 0.044, rz: 0.046, bone: BONE.forearm, parent: 0.5 },
  { y: 0.06, rx: 0.044, rz: 0.046, bone: BONE.forearm, parent: 0.08, detail: 3 },
  { y: 0.15, rx: 0.039, rz: 0.04, bone: BONE.forearm, detail: 3 },
  { y: 0.235, rx: 0.032, rz: 0.035, bone: BONE.forearm },
  { y: 0.25, rx: 0.018, rz: 0.022, bone: BONE.forearm, detail: 3 },
];

/** A mitten, for people too far away to count fingers. */
const MITTEN: Ring[] = [
  { y: 0.235, rx: 0.018, rz: 0.026 },
  { y: 0.33, rx: 0.017, rz: 0.044, detail: 2 },
  { y: 0.43, rx: 0.009, rz: 0.028, cx: 0.012 },
];

const PALM: Ring[] = [
  { y: 0.235, rx: 0.018, rz: 0.024 },
  { y: 0.272, rx: 0.02, rz: 0.034 },
  { y: 0.31, rx: 0.018, rz: 0.042 },
  { y: 0.35, rx: 0.014, rz: 0.043, cx: 0.002 },
  { y: 0.36, rx: 0.006, rz: 0.036, cx: 0.003 },
];

const finger = (z: number, length: number, spread: number): Ring[] => [
  { y: 0.335, rx: 0.0105, rz: 0.0105, cx: 0.002, cz: z },
  { y: 0.335 + length * 0.55, rx: 0.0098, rz: 0.0098, cx: 0.006, cz: z + spread * 0.6 },
  { y: 0.335 + length * 0.92, rx: 0.008, rz: 0.008, cx: 0.014, cz: z + spread },
  { y: 0.335 + length, rx: 0.002, rz: 0.002, cx: 0.016, cz: z + spread },
];

const FINGERS: Ring[][] = [
  finger(-0.032, 0.092, -0.008),
  finger(-0.011, 0.102, -0.002),
  finger(0.011, 0.096, 0.003),
  finger(0.031, 0.078, 0.01),
  [
    { y: 0.262, rx: 0.011, rz: 0.012, cz: -0.022 },
    { y: 0.3, rx: 0.012, rz: 0.014, cz: -0.046 },
    { y: 0.345, rx: 0.01, rz: 0.011, cz: -0.066 },
    { y: 0.364, rx: 0.003, rz: 0.004, cz: -0.071 },
  ],
];

const LEG: Ring[] = [
  { y: -0.05, rx: 0.04, rz: 0.04, ao: 0.6, detail: 3 },
  { y: 0, rx: 0.088, rz: 0.092, ao: 0.7 },
  { y: 0.12, rx: 0.088, rz: 0.09, ao: 0.85, detail: 3 },
  { y: 0.27, rx: 0.077, rz: 0.079, detail: 3 },
  { y: 0.38, rx: 0.067, rz: 0.069, detail: 3 },
  { y: 0, rx: 0.063, rz: 0.066, bone: BONE.shin, parent: 0.5 },
  { y: 0.08, rx: 0.059, rz: 0.063, cz: -0.006, bone: BONE.shin, parent: 0.05, detail: 3 },
  { y: 0.18, rx: 0.057, rz: 0.061, cz: -0.012, bone: BONE.shin, detail: 2 },
  { y: 0.32, rx: 0.051, rz: 0.055, cz: -0.004, bone: BONE.shin, ao: 0.85, detail: 3 },
  { y: 0.415, rx: 0.05, rz: 0.057, bone: BONE.shin, ao: 0.7 },
  { y: 0.42, rx: 0.02, rz: 0.02, bone: BONE.shin, ao: 0.5, detail: 3 },
];

/** Far away both legs are one shape, a lap when seated and a column when standing. */
const LEG_PAIR: Ring[] = [
  { y: 0, rx: 0.17, rz: 0.085, ao: 0.6 },
  { y: 0, rx: 0.155, rz: 0.066, bone: BONE.shin, parent: 0.5, ao: 0.9 },
  // The tiny shape is only used in the stands, where the row in front hides the shins.
  { y: 0.47, rx: 0.14, rz: 0.06, bone: BONE.shin, ao: 0.5, detail: DETAIL.far },
];

/** Heel to toe, with a flat sole. Turned to point forward by `layForward`. */
const SHOE: Ring[] = [
  { y: -0.082, rx: 0.016, rz: 0.018, cz: -0.048 },
  { y: -0.07, rx: 0.036, rz: 0.036, cz: -0.034, detail: 2 },
  { y: -0.02, rx: 0.041, rz: 0.049, cz: -0.021, detail: 3 },
  { y: 0.04, rx: 0.043, rz: 0.043, cz: -0.027, detail: 3 },
  { y: 0.09, rx: 0.048, rz: 0.031, cz: -0.039, detail: 2 },
  { y: 0.15, rx: 0.048, rz: 0.027, cz: -0.043, detail: 3 },
  { y: 0.186, rx: 0.037, rz: 0.021, cz: -0.049 },
  { y: 0.197, rx: 0.018, rz: 0.012, cz: -0.056, detail: 3 },
  { y: 0.199, rx: 0.002, rz: 0.002, cz: -0.057, detail: 3 },
];

const NECK: Ring[] = [
  { y: -0.04, rx: 0.062, rz: 0.06, cz: 0.004, parent: 1, ao: 0.6 },
  { y: 0.02, rx: 0.053, rz: 0.054, parent: 0.6, ao: 0.62, detail: 3 },
  { y: 0.09, rx: 0.053, rz: 0.055, parent: 0.1, ao: 0.6 },
];

const NOSE: Ring[] = [
  { y: -0.026, rx: 0.013, rz: 0.008, cz: -0.094 },
  { y: -0.02, rx: 0.016, rz: 0.016, cz: -0.1 },
  { y: -0.006, rx: 0.011, rz: 0.014, cz: -0.1 },
  { y: 0.022, rx: 0.006, rz: 0.006, cz: -0.092 },
].map((ring) => ({ ...ring, y: ring.y + BODY.headY }));

/** Hood, scarf or collar around the neck. The shader hides it on garments without one. */
const COLLAR: Ring[] = [
  { y: 0.36, rx: 0.098, rz: 0.09, cz: 0.01, ao: 0.8 },
  { y: 0.405, rx: 0.104, rz: 0.104, cz: 0.016 },
  { y: 0.445, rx: 0.09, rz: 0.098, cz: 0.022 },
  { y: 0.455, rx: 0.072, rz: 0.076, cz: 0.016, ao: 0.7 },
  { y: 0.425, rx: 0.055, rz: 0.055, cz: 0.006, ao: 0.4 },
];

/** Egg-shaped skull with a jaw, a flatter face and a fuller back. */
const skull = (direction: Vector3) => {
  const down = Math.max(0, -direction.y);
  const front = Math.max(0, -direction.z);
  const jaw = 1 - 0.26 * down ** 1.3;
  direction.x *= SKULL.x * jaw;
  direction.z *= SKULL.z * (direction.z < 0 ? 0.95 : 1 - 0.28 * down);
  direction.z -= 0.012 * down * front;
  direction.y *= SKULL.y;
  direction.y += BODY.headY;
  return direction;
};

type Shape = {
  /** Segments around each part. */
  torso: number;
  arm: number;
  leg: number;
  neck: number;
  hand: number;
  shoe: number;
  head: number;
  hair: number;
  /** Rings of the head, from the chin up, and of the hair, from the crown down. */
  headRings: number;
  hairRings: number[];
};

const SHAPES: Record<Detail, Shape> = {
  0: { torso: 3, arm: 3, leg: 3, neck: 0, hand: 0, shoe: 0, head: 3, hair: 3, headRings: 2, hairRings: [0, 0.42, 1] },
  1: { torso: 5, arm: 3, leg: 4, neck: 0, hand: 3, shoe: 0, head: 5, hair: 5, headRings: 3, hairRings: [0, 0.42, 1] },
  2: { torso: 8, arm: 5, leg: 5, neck: 5, hand: 4, shoe: 4, head: 8, hair: 8, headRings: 5, hairRings: [0, 0.35, 0.6, 1] },
  3: {
    torso: 18,
    arm: 9,
    leg: 10,
    neck: 12,
    hand: 8,
    shoe: 10,
    head: 18,
    hair: 20,
    headRings: 13,
    hairRings: [0, 0.12, 0.26, 0.4, 0.52, 0.6, 0.72, 0.86, 1],
  },
};

/** One spectator, about 60, 110, 400 or 2,900 triangles. Clothes, hair and pose come from the shader. */
export const buildPersonGeometry = (detail: Detail) => {
  const builder = new MeshBuilder();
  const count = SHAPES[detail];
  const full = detail === DETAIL.full;
  const loft = (rings: Ring[], options: LoftOptions) =>
    builder.loft(
      rings.filter((ring) => (ring.detail ?? 0) <= detail),
      options,
    );

  loft(TORSO, { bone: BONE.chest, part: PART.torso, segments: count.torso, power: 2.35, span: [-0.2, 0.44] });
  builder.ball(count.headRings, count.head, skull, {
    bone: BONE.head,
    part: PART.face,
    ao: (direction) => (direction.y < -0.75 ? 0.6 : 1),
  });
  builder.parametric(count.hairRings, count.hair, BONE.head, PART.hair);

  if (full) {
    loft(COLLAR, { bone: BONE.chest, part: PART.collar, segments: 14 });
    loft(NOSE, { bone: BONE.head, part: PART.skin, segments: 6 });
  }
  if (detail <= DETAIL.far) {
    loft(LEG_PAIR, {
      bone: BONE.thigh,
      part: PART.leg,
      segments: count.leg,
      side: 0,
      boneStart: { [BONE.shin]: BODY.thigh },
      power: 3,
    });
  } else {
    loft(NECK, { bone: BONE.head, part: PART.skin, segments: count.neck });
    loft([...PELVIS].reverse(), { bone: BONE.chest, part: PART.leg, segments: full ? 14 : 6, span: [0, 2] });
  }

  for (const side of [1, -1] as const) {
    loft(ARM, {
      bone: BONE.upperArm,
      part: PART.arm,
      segments: count.arm,
      side,
      boneStart: { [BONE.forearm]: BODY.upperArm },
      span: [0, 0.53],
    });
    const hand = { bone: BONE.forearm, part: PART.skin, segments: count.hand, side };
    if (full) {
      loft(PALM, hand);
      for (const rings of FINGERS) loft(rings, { ...hand, segments: 5 });
    } else if (count.hand) {
      loft(MITTEN, hand);
    }
    if (detail <= DETAIL.far) continue;
    loft(LEG, {
      bone: BONE.thigh,
      part: PART.leg,
      segments: count.leg,
      side,
      boneStart: { [BONE.shin]: BODY.thigh },
      span: [0, BODY.thigh + BODY.shin],
    });
    loft(SHOE, { bone: BONE.foot, part: PART.shoe, segments: count.shoe, side, power: 3, span: [-0.12, 0.31], orient: layForward });
  }
  return builder.build();
};
