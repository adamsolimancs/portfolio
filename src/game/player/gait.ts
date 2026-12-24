import { Vector3 } from "three";

import { approach, clamp, lerp, ramp, wrapAngle } from "@/game/player/math";
import { ARM, CHEST, ELBOW, FOOT, HAND, HIPS, type Pose } from "@/game/player/pose";
import type { FootTarget } from "@/game/player/skeleton";

/** One foot of a captured walk cycle. Lengths are in leg lengths. */
type FootTable = {
  strike: number;
  duty: number;
  mid: number[];
  stancePitch: number[];
  stanceYaw: number;
  /** Swing, from lift to strike. `along` runs from −1 (behind) to 1 (ahead) in the direction of travel. */
  along: number[];
  lift: number[];
  cross: number[];
  pitch: number[];
};

type GaitTable = {
  cycle: number;
  feet: { L: FootTable; R: FootTable };
  /** Hip x, y, pitch, yaw, roll and chest pitch, yaw, roll around their average, per phase step. */
  body: number[][];
  /** Left wrist from shoulder, left elbow direction, then the same for the right. Wrists in arm lengths. */
  arms: number[][];
};

export type GaitTables = { jog: GaitTable; run: GaitTable; back: GaitTable; side: GaitTable };

const LEG = 1.016;
const ARM_LENGTH = 0.653;
/** The captured elbows wander in and out more than looks right under a tank top. */
const ELBOW_SWAY = 0.4;
/** Where each captured body channel lands in the pose, how much of it to use, and its sign in a mirrored cycle. */
const BODY_CHANNELS = [HIPS, HIPS + 1, HIPS + 3, HIPS + 4, HIPS + 5, CHEST, CHEST + 1, CHEST + 2];
const BODY_SCALE = [LEG, LEG, 1, 1, 1, 1.25, 1.25, 1.25];
const MIRROR_BODY = [-1, 1, 1, -1, -1, 1, -1, -1];
const FOOT_NAMES = ["L", "R"] as const;

const sample = (values: number[], t: number) => {
  const x = clamp(t) * (values.length - 1);
  const i = Math.min(values.length - 2, Math.floor(x));
  return lerp(values[i], values[i + 1], x - i);
};

type Layer = { table: GaitTable; mirror: boolean; weight: number };

/** How far hips and feet open toward the direction of travel when he moves sideways. Radians. */
const OPEN_HIPS = 0.5;

const step = { x: 0, z: 0, y: 0, yaw: 0, pitch: 0 };
const timing = { since: 0, duty: 0 };

const fade = (layer: Layer, goal: number, share: number) => {
  layer.weight += (goal - layer.weight) * share;
};

type Foot = FootTarget & {
  planted: boolean;
  /** Had to leave its spot in the middle of a step, and is catching up. */
  late: boolean;
  /** What is left of the jump between where the foot was and where the cycle wants it. */
  offset: Vector3;
  offsetYaw: number;
  offsetPitch: number;
  /** Progress of a single corrective step while standing, or −1. */
  stepping: number;
  from: Vector3;
  fromYaw: number;
};

const createFoot = (): Foot => ({
  position: new Vector3(),
  yaw: 0,
  pitch: 0,
  toePitch: 0,
  planted: true,
  late: false,
  offset: new Vector3(),
  offsetYaw: 0,
  offsetPitch: 0,
  stepping: -1,
  from: new Vector3(),
  fromYaw: 0,
});

const target = new Vector3();
const STEP_TIME = 0.24;
const MOVING = 0.55;

/**
 * Feet in world space. While running they follow captured cycles, stretched to the real speed, and lock to the floor
 * from strike to lift. While standing they stay put and take small steps when the body turns or drifts away.
 */
export class Footwork {
  /** 0 to 1. The left foot strikes at 0. */
  phase = 0;
  moving = false;
  /** 0 standing, 1 running, softened. How much of the pose belongs to the stride. */
  stride = 0;
  /** Velocity in the player's own frame: x to the right, z backwards. Softened, because running into a line stops it dead. */
  readonly local = new Vector3();
  speed = 0;
  private readonly velocity = new Vector3();
  readonly feet: [Foot, Foot] = [createFoot(), createFoot()];
  /** 0 to 1, softened, for hips that must stay within reach of planted feet. */
  readonly planted: [number, number] = [1, 1];
  /** Called when a foot takes weight. */
  onPlant: (foot: Foot, strength: number) => void = () => {};

  private airborne = false;
  private modeChanged = false;
  private placed = false;
  private readonly jog: Layer;
  private readonly run: Layer;
  private readonly back: Layer;
  private readonly left: Layer;
  private readonly right: Layer;
  private readonly layers: Layer[];

  constructor(tables: GaitTables) {
    this.jog = { table: tables.jog, mirror: false, weight: 1 };
    this.run = { table: tables.run, mirror: false, weight: 0 };
    this.back = { table: tables.back, mirror: false, weight: 0 };
    this.left = { table: tables.side, mirror: false, weight: 0 };
    this.right = { table: tables.side, mirror: true, weight: 0 };
    this.layers = [this.jog, this.run, this.back, this.left, this.right];
  }

  /** Puts the feet straight under the body on the next frame. */
  reset() {
    this.placed = false;
    this.moving = false;
    this.stride = 0;
    for (const foot of this.feet) {
      foot.offset.set(0, 0, 0);
      foot.offsetYaw = foot.offsetPitch = foot.pitch = foot.toePitch = 0;
      foot.stepping = -1;
      foot.planted = true;
      foot.late = false;
    }
  }

  /** Hip yaw that goes with moving sideways. Positive turns left. */
  get opening() {
    return (this.left.weight - this.right.weight) * OPEN_HIPS;
  }

  /** Seconds per stride (two steps). */
  get cycle() {
    const forward = lerp(0.72, 0.6, clamp((this.speed - 1.5) / 5.5));
    const backward = lerp(0.7, 0.56, clamp(this.speed / 5));
    const sideways = lerp(0.62, 0.45, clamp(this.speed / 5));
    return (this.jog.weight + this.run.weight) * forward + this.back.weight * backward + (this.left.weight + this.right.weight) * sideways;
  }

  private blendWeights(dt: number) {
    const { local, speed } = this;
    const x = speed > 0.1 ? local.x / speed : 0;
    const z = speed > 0.1 ? local.z / speed : -1;
    const ahead = Math.max(0, -z) ** 1.5;
    const back = Math.max(0, z) ** 1.5;
    const side = Math.abs(x) ** 1.5;
    const sum = ahead + back + side || 1;
    const fast = ramp(speed, 2.6, 6.6);
    const k = approach(12, dt);
    fade(this.jog, (ahead / sum) * (1 - fast), k);
    fade(this.run, (ahead / sum) * fast, k);
    fade(this.back, back / sum, k);
    fade(this.left, x < 0 ? side / sum : 0, k);
    fade(this.right, x > 0 ? side / sum : 0, k);
  }

  private table(layer: Layer, side: number) {
    return layer.table.feet[FOOT_NAMES[layer.mirror ? 1 - side : side]];
  }

  /** Phase since this foot's strike and the share of the cycle it spends on the floor, blended over all layers. */
  private readTiming(side: number) {
    let strike = 0;
    let duty = 0;
    for (const layer of this.layers) {
      const foot = this.table(layer, side);
      // Mirrored cycles start on the other foot.
      let at = layer.mirror ? foot.strike - layer.table.feet.R.strike : foot.strike;
      const nominal = side * 0.5;
      at = nominal + wrapAngle((at - nominal) * Math.PI * 2) / (Math.PI * 2);
      strike += at * layer.weight;
      duty += foot.duty * layer.weight;
    }
    const since = this.phase - strike;
    // Faster running spends less time on the floor.
    timing.since = since - Math.floor(since);
    timing.duty = clamp(duty, 0.2, 0.6);
  }

  /** Where the cycle wants one foot, in the player's frame. */
  private follow(side: number, since: number, duty: number) {
    const stance = since < duty;
    const s = stance ? since / duty : (since - duty) / (1 - duty);
    const reach = (this.speed * this.cycle * duty) / 2;
    const dx = this.speed > 0.05 ? this.local.x / this.speed : 0;
    const dz = this.speed > 0.05 ? this.local.z / this.speed : -1;
    step.x = step.y = step.z = step.yaw = step.pitch = 0;
    for (const layer of this.layers) {
      if (layer.weight < 0.002) continue;
      const foot = this.table(layer, side);
      const m = layer.mirror ? -1 : 1;
      const along = (stance ? 1 - 2 * s : sample(foot.along, s)) * reach;
      const cross = stance ? 0 : sample(foot.cross, s) * LEG;
      // Swing height grows with speed. Slow steps stay close to the floor.
      const lift = stance ? 0 : sample(foot.lift, s) * LEG * lerp(0.55, 1, clamp(this.speed / 4));
      const sideways = layer.table.feet.L.mid[0] < -0.2;
      step.x += (foot.mid[0] * LEG * m * (sideways ? 0.72 : 1) + dx * along + (sideways ? 0 : cross * m)) * layer.weight;
      step.z += (foot.mid[1] * LEG + dz * along + (sideways ? cross : 0)) * layer.weight;
      step.y += lift * layer.weight;
      step.yaw += foot.stanceYaw * m * layer.weight * 0.6;
      step.pitch += (stance ? sample(foot.stancePitch, s) : sample(foot.pitch, s)) * layer.weight;
    }
    step.yaw += this.opening;
    // Keep a little daylight between the ankles.
    const gap = side === 0 ? -0.075 : 0.075;
    if ((step.x - gap) * gap < 0) step.x = lerp(gap, step.x, ramp(Math.abs(dx), 0.25, 0.75));
    return stance;
  }

  /** Pushes off with the foot that is already behind. */
  private begin(velocity: Vector3) {
    const { local } = this;
    const [left, right] = this.feet;
    const leftAhead = (left.position.x - right.position.x) * velocity.x + (left.position.z - right.position.z) * velocity.z;
    if (Math.abs(local.x) > Math.abs(local.z)) this.phase = local.x < 0 ? 0.5 : 0;
    else this.phase = leftAhead < 0 ? 0.36 : 0.86;
  }

  /** Reads the motion and advances the cycle. Call before building the pose. */
  sense(dt: number, heading: number, velocity: Vector3, airborne: boolean) {
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    if (!this.placed) this.velocity.copy(velocity);
    this.velocity.lerp(velocity, approach(16, dt));
    const { x, z } = this.velocity;
    this.local.set(x * cos - z * sin, 0, x * sin + z * cos);
    this.speed = Math.hypot(x, z);

    const moving = !airborne && Math.hypot(velocity.x, velocity.z) > (this.moving ? MOVING * 0.7 : MOVING);
    if (moving && !this.moving && !this.airborne) this.begin(velocity);
    this.modeChanged = moving !== this.moving || airborne !== this.airborne;
    this.moving = moving;
    this.airborne = airborne;
    this.stride += ((moving ? ramp(this.speed, 0.4, 2.8) : 0) - this.stride) * approach(15, dt);
    this.blendWeights(dt);
    if (moving) this.phase = (this.phase + dt / this.cycle) % 1;
  }

  /** Moves the feet. The pose says where they rest when standing and how they hang in the air. */
  place(dt: number, position: Vector3, heading: number, pose: Pose) {
    const { airborne, moving, modeChanged } = this;
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);

    for (const side of [0, 1] as const) {
      const foot = this.feet[side];
      const at = FOOT[side];
      if (!this.placed) {
        this.toWorld(pose[at], 0, pose[at + 2], position, sin, cos, foot.position);
        foot.yaw = heading + pose[at + 3];
      }
      const wasPlanted = foot.planted;
      if (airborne) this.fly(foot, pose, at, dt, wasPlanted || modeChanged, position, heading, sin, cos);
      else if (moving) this.cycleFoot(foot, side, dt, modeChanged, position, heading, sin, cos);
      else this.stand(foot, side, pose, at, dt, modeChanged, position, heading, sin, cos);
      this.planted[side] += ((foot.planted ? 1 : 0) - this.planted[side]) * approach(foot.planted ? 30 : 20, dt);
    }
    this.placed = true;
  }

  private toWorld(x: number, y: number, z: number, position: Vector3, sin: number, cos: number, out: Vector3) {
    return out.set(position.x + x * cos + z * sin, position.y + y, position.z - x * sin + z * cos);
  }

  private release(foot: Foot, yaw: number, pitch: number) {
    foot.offset.subVectors(foot.position, target);
    foot.offsetYaw = wrapAngle(foot.yaw - yaw);
    foot.offsetPitch = foot.pitch - pitch;
    foot.planted = false;
    foot.stepping = -1;
  }

  private settle(foot: Foot, yaw: number, pitch: number, rate: number, dt: number) {
    const keep = Math.exp(-rate * dt);
    foot.offset.multiplyScalar(keep);
    foot.offsetYaw *= keep;
    foot.offsetPitch *= keep;
    foot.position.copy(target).add(foot.offset);
    foot.position.y = Math.max(0, foot.position.y);
    foot.yaw = yaw + foot.offsetYaw;
    foot.pitch = pitch + foot.offsetPitch;
    foot.toePitch = foot.pitch * clamp(foot.position.y / 0.06, 0, 0.75);
  }

  private fly(foot: Foot, pose: Pose, at: number, dt: number, fresh: boolean, position: Vector3, heading: number, sin: number, cos: number) {
    this.toWorld(pose[at], pose[at + 1], pose[at + 2], position, sin, cos, target);
    const yaw = heading + pose[at + 3];
    if (fresh) this.release(foot, yaw, pose[at + 4]);
    this.settle(foot, yaw, pose[at + 4], 11, dt);
  }

  private cycleFoot(foot: Foot, side: number, dt: number, fresh: boolean, position: Vector3, heading: number, sin: number, cos: number) {
    this.readTiming(side);
    let stance = this.follow(side, timing.since, timing.duty);
    this.toWorld(step.x, step.y, step.z, position, sin, cos, target);
    target.y = step.y;
    const yaw = heading + step.yaw;
    const { pitch } = step;

    if (!stance) foot.late = false;
    if (stance && foot.planted) {
      // Give up a plant that the body has left behind, for example after a hard cut.
      const far = Math.hypot(foot.position.x - target.x, foot.position.z - target.z);
      if (far > 0.34 || Math.abs(wrapAngle(foot.yaw - yaw)) > 0.9) {
        stance = false;
        foot.late = true;
      }
    } else if (stance && !fresh && foot.offset.length() < (foot.late ? 0.03 : 0.2)) {
      foot.planted = true;
      foot.late = false;
      foot.offsetPitch = foot.pitch - pitch;
      this.onPlant(foot, clamp(0.25 + this.speed / 8));
    } else stance = false;

    if (stance) {
      foot.position.y *= Math.exp(-45 * dt);
      foot.offsetPitch *= Math.exp(-28 * dt);
      foot.pitch = pitch + foot.offsetPitch;
      foot.toePitch = Math.min(0, foot.pitch);
      return;
    }
    if (foot.planted || fresh) this.release(foot, yaw, pitch);
    this.settle(foot, yaw, pitch, 15, dt);
    // A foot that hurries to a new spot steps over the floor instead of sliding along it.
    foot.position.y += clamp(Math.hypot(foot.offset.x, foot.offset.z) * 0.28, 0, 0.08) * (1 - ramp(step.y, 0.02, 0.1));
  }

  private stand(foot: Foot, side: number, pose: Pose, at: number, dt: number, fresh: boolean, position: Vector3, heading: number, sin: number, cos: number) {
    this.toWorld(pose[at], 0, pose[at + 2], position, sin, cos, target);
    target.y = 0;
    const yaw = heading + pose[at + 3];
    const other = this.feet[1 - side];
    if (foot.stepping < 0) {
      const far = Math.hypot(foot.position.x - target.x, foot.position.z - target.z);
      const lifted = !foot.planted || foot.position.y > 0.004;
      const wants = far > 0.09 || Math.abs(wrapAngle(foot.yaw - yaw)) > 0.32;
      if (lifted || (wants && other.stepping < 0 && other.planted)) {
        foot.stepping = 0;
        foot.from.copy(foot.position);
        foot.fromYaw = foot.yaw;
        foot.offsetPitch = foot.pitch;
        foot.planted = false;
      }
    }
    if (foot.stepping >= 0) {
      foot.stepping = Math.min(1, foot.stepping + dt / STEP_TIME);
      const s = foot.stepping;
      const e = s * s * (3 - 2 * s);
      const travel = Math.hypot(foot.from.x - target.x, foot.from.z - target.z);
      foot.position.lerpVectors(foot.from, target, e);
      foot.position.y = foot.from.y * (1 - e) + Math.sin(Math.PI * s) * clamp(travel * 0.28, 0.02, 0.09);
      foot.yaw = foot.fromYaw + wrapAngle(yaw - foot.fromYaw) * e;
      foot.pitch = foot.offsetPitch * (1 - e) + Math.sin(Math.PI * s) * 0.3;
      foot.toePitch = foot.pitch * 0.5;
      if (s >= 1) {
        foot.stepping = -1;
        foot.position.y = 0;
        foot.planted = true;
        foot.offsetPitch = 0;
        this.onPlant(foot, clamp(0.12 + travel * 0.5));
      }
      return;
    }
    if (fresh) foot.offsetPitch = foot.pitch;
    // Heels may still lift, for example on the way up into a jump.
    foot.offsetPitch *= Math.exp(-16 * dt);
    foot.pitch = foot.offsetPitch + pose[at + 4];
    foot.toePitch = Math.min(0, foot.pitch);
  }

  /** Adds the captured sway of hips and chest, and swings the arms. `arms` fades each arm's swing. */
  addBody(pose: Pose, amount: number, arms: readonly [number, number]) {
    if (amount < 0.002) return;
    for (const layer of this.layers) {
      const share = layer.weight * amount;
      if (share < 0.002) continue;
      const { body, arms: swing } = layer.table;
      const x = this.phase * body.length + (layer.mirror ? layer.table.feet.R.strike * body.length : 0);
      const i = Math.floor(x) % body.length;
      const j = (i + 1) % body.length;
      const f = x - Math.floor(x);
      for (let c = 0; c < BODY_CHANNELS.length; c++) {
        const flip = layer.mirror ? MIRROR_BODY[c] : 1;
        pose[BODY_CHANNELS[c]] += lerp(body[i][c], body[j][c], f) * BODY_SCALE[c] * flip * share;
      }
      for (const side of [0, 1] as const) {
        const weight = share * arms[side];
        if (weight < 0.002) continue;
        const source = (layer.mirror ? 1 - side : side) * 6;
        const m = layer.mirror ? -1 : 1;
        for (let c = 0; c < 3; c++) {
          const flip = c === 0 ? m : 1;
          pose[ARM[side] + HAND + c] += lerp(swing[i][source + c], swing[j][source + c], f) * flip * ARM_LENGTH * weight;
          pose[ARM[side] + ELBOW + c] += lerp(swing[i][source + 3 + c], swing[j][source + 3 + c], f) * flip * weight * (c === 0 ? ELBOW_SWAY : 1);
        }
      }
    }
  }
}
