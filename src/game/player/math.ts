import { Matrix4, Quaternion, Vector3 } from "three";

export const clamp = (x: number, lo = 0, hi = 1) => (x < lo ? lo : x > hi ? hi : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};
/** 0 below `from`, 1 above `to`, eased between. */
export const ramp = (x: number, from: number, to: number) => smooth((x - from) / (to - from));
/** Frame-rate independent share of the way to a target. */
export const approach = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
export const wrapAngle = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

/** Cubic through p0 and p1 with the given end velocities, `s` from 0 to 1 over `span` seconds. */
export const hermite = (p0: number, v0: number, p1: number, v1: number, span: number, s: number) => {
  const s2 = s * s;
  const s3 = s2 * s;
  return p0 * (2 * s3 - 3 * s2 + 1) + v0 * span * (s3 - 2 * s2 + s) + p1 * (3 * s2 - 2 * s3) + v1 * span * (s3 - s2);
};

/** New speed of a damped spring `gap` away from its target. Implicit, so it stays calm at any frame rate. */
export const springSpeed = (speed: number, gap: number, rate: number, damping: number, dt: number) =>
  (speed + rate * rate * gap * dt) / (1 + 2 * damping * rate * dt + rate * rate * dt * dt);

/** Damped spring that chases a moving target. `damping` 1 settles without overshoot. */
export class Spring {
  velocity = 0;
  value: number;
  private readonly rate: number;
  private readonly damping: number;

  constructor(value: number, rate: number, damping = 1) {
    this.value = value;
    this.rate = rate;
    this.damping = damping;
  }

  step(target: number, dt: number) {
    this.velocity = springSpeed(this.velocity, target - this.value, this.rate, this.damping, dt);
    this.value += this.velocity * dt;
    return this.value;
  }
}

const X = new Vector3();
const Y = new Vector3();
const Z = new Vector3();
const M = new Matrix4();

/** Rotation whose Y axis is `main` and whose Z axis leans toward `side`. */
export const basis = (main: Vector3, side: Vector3, out: Quaternion) => {
  Y.copy(main).normalize();
  X.crossVectors(Y, side).normalize();
  Z.crossVectors(X, Y);
  return out.setFromRotationMatrix(M.makeBasis(X, Y, Z));
};

const AXIS_X = new Vector3(1, 0, 0);
const AXIS_Y = new Vector3(0, 1, 0);
const AXIS_Z = new Vector3(0, 0, 1);
const step = new Quaternion();

/** Turn left by yaw, dip the front by pitch, then tip toward the left by roll. Radians. */
export const turn = (pitch: number, yaw: number, roll: number, out: Quaternion) =>
  out
    .setFromAxisAngle(AXIS_Y, yaw)
    .multiply(step.setFromAxisAngle(AXIS_X, -pitch))
    .multiply(step.setFromAxisAngle(AXIS_Z, roll));
