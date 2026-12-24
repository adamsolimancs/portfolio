/**
 * A pose is a flat list of numbers, so any two poses can be blended channel by channel.
 * Positions and directions are in the player's own frame: origin on the floor between the feet, X right, Y up, −Z ahead.
 * Lengths are in meters and angles in radians.
 */
export const HIPS = 0; // x, y, z, pitch, yaw, roll
export const CHEST = 6; // pitch, yaw, roll
export const HEAD = 9; // pitch, yaw, roll, look (1 = eyes on the target)
export const ARM = [13, 32] as const;
export const FOOT = [51, 56] as const; // ball of the foot x, y, z, yaw, heel-up pitch
export const SIZE = 61;

/** Offsets inside one arm block. Arm 0 is the left. */
export const HAND = 0; // wrist, measured from the shoulder
export const ELBOW = 3; // direction the elbow points
export const FINGERS = 6; // direction the fingers point
export const PALM = 9; // direction the palm faces
export const CURL = 12;
export const SPREAD = 13;
export const GRIP = 14; // 1 = wrist placed so the palm meets the ball
export const LOOSE = 15; // 1 = the hand just follows the forearm
export const SHRUG = 16;
export const REACH = 17;
export const FLEX = 18; // how far the wrist bends toward the palm while the ball is away from it

export type Pose = Float32Array;
export type Side = 0 | 1;
export const createPose = (): Pose => new Float32Array(SIZE);

export type ArmKey = {
  hand?: [number, number, number];
  elbow?: [number, number, number];
  fingers?: [number, number, number];
  palm?: [number, number, number];
  curl?: number;
  spread?: number;
  grip?: number;
  loose?: number;
  shrug?: number;
  reach?: number;
  flex?: number;
};

export type Key = {
  at: number;
  /** x, y, z, pitch, yaw, roll. */
  hips?: [number, number, number, number, number, number];
  chest?: [number, number, number];
  head?: [number, number, number, number];
  left?: ArmKey;
  right?: ArmKey;
  /** x, y, z, yaw, heel-up pitch. */
  footL?: [number, number, number, number, number];
  footR?: [number, number, number, number, number];
};

const ARM_FIELDS: [keyof ArmKey, number][] = [
  ["hand", HAND],
  ["elbow", ELBOW],
  ["fingers", FINGERS],
  ["palm", PALM],
  ["curl", CURL],
  ["spread", SPREAD],
  ["grip", GRIP],
  ["loose", LOOSE],
  ["shrug", SHRUG],
  ["reach", REACH],
  ["flex", FLEX],
];

const write = (row: Float32Array, at: number, value: number | number[] | undefined) => {
  if (value === undefined) return;
  if (typeof value === "number") row[at] = value;
  else row.set(value, at);
};

/** Monotone cubic interpolation over a table of rows. Smooth, and never overshoots a key. */
export const createTrack = (times: number[], rows: ArrayLike<number>[]) => {
  const size = rows[0].length;
  const last = times.length - 1;
  const slope = (i: number, c: number) => (rows[i + 1][c] - rows[i][c]) / (times[i + 1] - times[i]);
  const tangents = rows.map((_, i) =>
    Float32Array.from({ length: size }, (_unused, c) => {
      if (i === 0 || i === last) return 0;
      const a = slope(i - 1, c);
      const b = slope(i, c);
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    }),
  );
  return (t: number, out: Float32Array) => {
    let i = 0;
    while (i < last - 1 && t > times[i + 1]) i++;
    const span = times[i + 1] - times[i];
    const s = Math.min(1, Math.max(0, (t - times[i]) / span));
    const s2 = s * s;
    const s3 = s2 * s;
    const h0 = 2 * s3 - 3 * s2 + 1;
    const h1 = (s3 - 2 * s2 + s) * span;
    const h3 = (s3 - s2) * span;
    const a = rows[i];
    const b = rows[i + 1];
    for (let c = 0; c < size; c++) out[c] = a[c] * h0 + tangents[i][c] * h1 + b[c] * (1 - h0) + tangents[i + 1][c] * h3;
    return out;
  };
};

/** Builds a pose track from sparse keys. A key keeps the previous value of everything it leaves out. */
export const createClip = (keys: Key[]) => {
  const rows: Float32Array[] = [];
  keys.forEach((key, i) => {
    const row = i ? rows[i - 1].slice() : createPose();
    write(row, HIPS, key.hips);
    write(row, CHEST, key.chest);
    write(row, HEAD, key.head);
    write(row, FOOT[0], key.footL);
    write(row, FOOT[1], key.footR);
    [key.left, key.right].forEach((arm, side) => {
      if (arm) for (const [field, offset] of ARM_FIELDS) write(row, ARM[side] + offset, arm[field]);
    });
    rows.push(row);
  });
  return createTrack(
    keys.map((key) => key.at),
    rows,
  );
};

export const blendPose = (out: Pose, target: Pose, amount: number, from = 0, to = SIZE) => {
  for (let i = from; i < to; i++) out[i] += (target[i] - out[i]) * amount;
};

/**
 * Removes pops when the action changes. The jump between the old and the new pose, and the speed the body
 * already had, become an offset that melts away while the new action plays.
 */
export class Inertia {
  private readonly offset = createPose();
  private readonly speed = createPose();
  private readonly last = createPose();
  private readonly lastSpeed = createPose();
  private started = false;
  private rate = 12;

  reset() {
    this.started = false;
    this.offset.fill(0);
    this.speed.fill(0);
    this.lastSpeed.fill(0);
  }

  /** `pose` holds the new target on entry and the blended result on exit. `rate` is how fast a change melts away. */
  apply(pose: Pose, dt: number, changed: boolean, rate: number) {
    if (changed && this.started) {
      this.rate = rate;
      for (let i = 0; i < SIZE; i++) {
        this.offset[i] = this.last[i] - pose[i];
        this.speed[i] = this.lastSpeed[i];
      }
    }
    // Exact solution of a critically damped spring at rest around zero.
    const k = this.rate;
    const keep = Math.exp(-k * dt);
    for (let i = 0; i < SIZE; i++) {
      const push = this.speed[i] + k * this.offset[i];
      this.offset[i] = (this.offset[i] + push * dt) * keep;
      this.speed[i] = (this.speed[i] - k * push * dt) * keep;
      const value = pose[i] + this.offset[i];
      if (this.started && dt > 0) this.lastSpeed[i] = (value - this.last[i]) / dt;
      this.last[i] = value;
      pose[i] = value;
    }
    this.started = true;
  }
}
