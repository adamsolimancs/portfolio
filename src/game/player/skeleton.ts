import { Quaternion, Vector3, type Bone, type Skeleton } from "three";

import { BALL_RADIUS } from "@/game/core/constants";
import { approach, basis, clamp, lerp, smooth, turn } from "@/game/player/math";
import { ARM, CHEST, CURL, ELBOW, FINGERS, GRIP, HAND, HEAD, HIPS, LOOSE, PALM, REACH, SHRUG, SPREAD, type Pose, type Side } from "@/game/player/pose";

const SIDES = ["L", "R"] as const;
const DIGITS = ["thumb", "index", "middle", "ring", "pinky"] as const;
/** Share of the curl each knuckle takes. */
const THUMB_CURL = [0.25, 0.4, 0.5];
const FINGER_CURL = [0.75, 1, 0.7];
/** How eagerly an elbow or knee swings around to where it should point, and its top speed in radians per second. */
const BEND_RATE = 34;
const BEND_LIMIT = 15;
/** Closest a wrist comes to its own shoulder, empty and with the ball. */
const FREE_ROOM = 0.32;
const GRIP_ROOM = 0.22;
/** Distance from the wrist to the middle of the palm, and from the wrist bone to the skin of the palm. */
const PALM_LENGTH = 0.098;
const PALM_DEPTH = 0.026;

export type Joint = { bone: Bone; parent: Joint | null; rest: Vector3; offset: Vector3; position: Vector3; rotation: Quaternion };

type Limb = { upper: Joint; lower: Joint; end: Joint; upperLength: number; lowerLength: number; restUpper: Quaternion; restLower: Quaternion; /** Which way the middle joint pointed last frame. */ bend: Vector3 };

type Arm = Limb & {
  clavicle: Joint;
  upperTwist: Joint;
  lowerTwist: Joint;
  restHand: Quaternion;
  /** Fingers and palm at rest, in the hand's own frame. */
  restFingers: Vector3;
  restPalm: Vector3;
  restForearm: Vector3;
  digits: { joints: Joint[]; axis: Vector3; splay: number }[];
};

type Leg = Limb & { toes: Joint; ankleFromToes: Vector3 };

export type FootTarget = { position: Vector3; yaw: number; pitch: number; toePitch: number };

const UP = new Vector3(0, 1, 0);
const AHEAD = new Vector3(0, 0, -1);

const a = new Vector3();
const b = new Vector3();
const c = new Vector3();
const d = new Vector3();
const pole = new Vector3();
const fingers = new Vector3();
const palm = new Vector3();
const wrist = new Vector3();
const normal = new Vector3();
const q = new Quaternion();
const q2 = new Quaternion();
const q3 = new Quaternion();
const swing = new Quaternion();

/**
 * Turns a pose into bone rotations. Every bone of the model rests with no rotation of its own, so a bone's rotation in
 * the player's frame is simply "how far from the rest pose". Limbs are solved with two-bone IK.
 */
export class Body {
  private readonly joints: Joint[] = [];
  /** Bones that hang off the body and are moved by the cloth springs. */
  readonly sway: Joint[] = [];
  private readonly byName = new Map<string, Joint>();
  private readonly arms: [Arm, Arm];
  private readonly legs: [Leg, Leg];
  private lookYaw = 0;
  private lookPitch = 0;

  constructor(skeleton: Skeleton, tips: Record<string, number[]>) {
    for (const bone of skeleton.bones) {
      const parent = this.byName.get(bone.parent?.name ?? "") ?? null;
      const rest = bone.position.clone();
      if (parent) rest.add(parent.rest);
      const joint: Joint = { bone, parent, rest, offset: bone.position.clone(), position: rest.clone(), rotation: new Quaternion() };
      (/^(shorts|shirt)/.test(bone.name) ? this.sway : this.joints).push(joint);
      this.byName.set(bone.name, joint);
    }
    this.arms = [this.buildArm(0, tips), this.buildArm(1, tips)];
    this.legs = [this.buildLeg(0), this.buildLeg(1)];
  }

  joint(name: string) {
    const joint = this.byName.get(name);
    if (!joint) throw new Error(`Player model has no bone named ${name}`);
    return joint;
  }

  private buildLimb(upper: Joint, lower: Joint, end: Joint, bend: Vector3): Limb {
    return {
      upper,
      lower,
      end,
      upperLength: upper.rest.distanceTo(lower.rest),
      lowerLength: lower.rest.distanceTo(end.rest),
      restUpper: basis(a.subVectors(lower.rest, upper.rest), bend, new Quaternion()).invert(),
      restLower: basis(a.subVectors(end.rest, lower.rest), bend, new Quaternion()).invert(),
      bend: new Vector3(),
    };
  }

  private buildArm(side: Side, tips: Record<string, number[]>): Arm {
    const s = SIDES[side];
    const [upper, lower, hand] = [this.joint(`upperArm${s}`), this.joint(`foreArm${s}`), this.joint(`hand${s}`)];
    b.subVectors(lower.rest, upper.rest);
    c.subVectors(hand.rest, lower.rest);
    const bend = new Vector3().crossVectors(b, c).normalize();

    const restFingers = new Vector3().subVectors(this.joint(`middle1${s}`).rest, hand.rest).normalize();
    b.subVectors(this.joint(`index1${s}`).rest, hand.rest);
    c.subVectors(this.joint(`pinky1${s}`).rest, hand.rest);
    const restPalm = new Vector3().crossVectors(b, c).normalize();
    if (side === 1) restPalm.negate();
    const across = new Vector3().crossVectors(restFingers, restPalm).normalize();

    const digits = DIGITS.map((name, i) => {
      const joints = [1, 2, 3].map((k) => this.joint(`${name}${k}${s}`));
      const along = new Vector3().fromArray(tips[`${name}${s}`]).sub(joints[0].rest).normalize();
      // Curling turns a finger toward the palm. The thumb closes across it instead.
      const toward = i === 0 ? restPalm.clone().addScaledVector(across, side === 0 ? 0.7 : -0.7) : restPalm;
      return { joints, axis: new Vector3().crossVectors(along, toward).normalize(), splay: [0, -1, -0.15, 0.6, 1.3][i] * (side === 0 ? 1 : -1) };
    });

    return {
      ...this.buildLimb(upper, lower, hand, bend),
      clavicle: this.joint(`clavicle${s}`),
      upperTwist: this.joint(`upperArmTwist${s}`),
      lowerTwist: this.joint(`foreArmTwist${s}`),
      restHand: basis(restFingers, restPalm, new Quaternion()).invert(),
      restFingers,
      restPalm,
      restForearm: new Vector3().subVectors(hand.rest, lower.rest).normalize(),
      digits,
    };
  }

  private buildLeg(side: Side): Leg {
    const s = SIDES[side];
    const [upper, lower, end, toes] = [this.joint(`thigh${s}`), this.joint(`shin${s}`), this.joint(`foot${s}`), this.joint(`toes${s}`)];
    b.subVectors(end.rest, upper.rest);
    const bend = new Vector3().crossVectors(AHEAD, b).normalize();
    return { ...this.buildLimb(upper, lower, end, bend), toes, ankleFromToes: new Vector3().subVectors(end.rest, toes.rest) };
  }

  /** Places a joint from its parent's transform. Its own rotation must already be set or follow later. */
  private place(joint: Joint) {
    if (joint.parent) joint.position.copy(joint.offset).applyQuaternion(joint.parent.rotation).add(joint.parent.position);
  }

  /** Bends a two-bone limb so its end reaches `target`, with the middle joint pushed toward `pole`. */
  private reach(limb: Limb, target: Vector3, dt: number) {
    const { upper, lower, end, upperLength, lowerLength, bend } = limb;
    const from = upper.position;
    a.subVectors(target, from);
    const full = upperLength + lowerLength;
    let distance = a.length();
    a.divideScalar(distance || 1);
    // Ease into full extension. A hard limit makes elbows and knees snap.
    const soft = full * 0.95;
    if (distance > soft) distance = soft + full * 0.048 * (1 - Math.exp(-(distance - soft) / (full * 0.048)));
    distance = Math.max(distance, Math.abs(upperLength - lowerLength) + 0.02);

    b.copy(pole).addScaledVector(a, -pole.dot(a));
    const certainty = b.length() / pole.length();
    b.normalize();
    // Swing the joint around the limb toward its pole instead of jumping there, and slower when the pole lies almost
    // along the limb, where the smallest move would otherwise flip an elbow inside out.
    d.copy(bend).addScaledVector(a, -bend.dot(a));
    if (d.lengthSq() > 1e-4) {
      d.normalize();
      const angle = Math.atan2(c.crossVectors(d, b).dot(a), d.dot(b));
      const share = clamp(angle * approach(BEND_RATE * certainty, dt), -BEND_LIMIT * dt, BEND_LIMIT * dt);
      b.copy(d).multiplyScalar(Math.cos(share)).addScaledVector(c.crossVectors(a, d), Math.sin(share));
    }
    bend.copy(b);
    const cos = clamp((upperLength * upperLength + distance * distance - lowerLength * lowerLength) / (2 * upperLength * distance), -1, 1);
    c.copy(a).multiplyScalar(cos).addScaledVector(b, Math.sqrt(1 - cos * cos));
    lower.position.copy(from).addScaledVector(c, upperLength);
    end.position.copy(from).addScaledVector(a, distance);
    normal.crossVectors(c, d.subVectors(end.position, lower.position)).normalize();

    basis(c, normal, upper.rotation).multiply(limb.restUpper);
    basis(d, normal, lower.rotation).multiply(limb.restLower);
  }

  private solveTorso(pose: Pose, look: Vector3, dt: number) {
    const hips = this.joint("hips");
    hips.position.set(pose[HIPS], pose[HIPS + 1], pose[HIPS + 2]);
    turn(pose[HIPS + 3], pose[HIPS + 4], pose[HIPS + 5], hips.rotation);

    const chest = this.joint("chest");
    turn(pose[CHEST], pose[CHEST + 1], pose[CHEST + 2], chest.rotation);
    const [low, high] = [this.joint("spine1"), this.joint("spine2")];
    low.rotation.slerpQuaternions(hips.rotation, chest.rotation, 0.3);
    high.rotation.slerpQuaternions(hips.rotation, chest.rotation, 0.68);
    this.place(low);
    this.place(high);
    this.place(chest);

    const neck = this.joint("neck");
    const head = this.joint("head");
    this.place(neck);
    // Look at the target as far as a neck can turn from the chest.
    a.copy(look).sub(neck.position);
    a.y -= 0.12;
    const yaw = clamp(Math.atan2(-a.x, -a.z) - pose[CHEST + 1], -1.25, 1.25) + pose[CHEST + 1];
    const pitch = clamp(-Math.atan2(a.y, Math.hypot(a.x, a.z)), -0.85, 0.7);
    const follow = approach(11, dt);
    this.lookYaw += (yaw - this.lookYaw) * follow;
    this.lookPitch += (pitch - this.lookPitch) * follow;
    const share = pose[HEAD + 3];
    turn(
      lerp(pose[HEAD], this.lookPitch + pose[HEAD] * 0.3, share),
      lerp(pose[HEAD + 1], this.lookYaw, share),
      pose[HEAD + 2],
      head.rotation,
    );
    neck.rotation.slerpQuaternions(chest.rotation, head.rotation, 0.5);
    this.place(head);
  }

  private solveArm(side: Side, pose: Pose, grip: Vector3, dt: number) {
    const arm = this.arms[side];
    const at = ARM[side];
    const sign = side === 0 ? -1 : 1;
    const chest = this.joint("chest");
    const { clavicle, upper, end: hand } = arm;

    fingers.fromArray(pose, at + FINGERS).normalize();
    palm.fromArray(pose, at + PALM).normalize();
    this.place(clavicle);
    clavicle.rotation.copy(chest.rotation);
    this.place(upper);
    wrist.fromArray(pose, at + HAND);
    b.copy(grip).addScaledVector(palm, -(BALL_RADIUS + PALM_DEPTH)).addScaledVector(fingers, -PALM_LENGTH);
    const gripping = clamp(pose[at + GRIP]);
    wrist.lerp(b.sub(upper.position).clampLength(0, arm.upperLength + arm.lowerLength), gripping);
    // On its way between overhead and the hip, a hand travels around the shoulder, not through it.
    wrist.z -= Math.max(0, lerp(FREE_ROOM, GRIP_ROOM, gripping) - wrist.length());
    wrist.add(upper.position);

    // The shoulder blade lifts and slides forward as the hand goes up and out.
    a.subVectors(wrist, upper.position);
    const lift = pose[at + SHRUG] + smooth((a.y + 0.05) / 0.6) * 0.42;
    const reach = pose[at + REACH] + clamp(-a.z / 0.6, -0.5, 1) * 0.16;
    q.setFromAxisAngle(AHEAD, -sign * lift);
    q2.setFromAxisAngle(UP, sign * reach);
    clavicle.rotation.multiply(q2).multiply(q);
    this.place(upper);

    pole.fromArray(pose, at + ELBOW);
    this.reach(arm, wrist, dt);

    // Hand: either set by the pose or hanging loosely off the forearm.
    basis(fingers, palm, hand.rotation).multiply(arm.restHand);
    swing.copy(arm.lower.rotation);
    hand.rotation.slerp(swing, clamp(pose[at + LOOSE]));

    // Forearm skin follows half of the hand's roll. The deltoid ignores the upper arm's own roll.
    this.spreadTwist(arm.lower.rotation, hand.rotation, arm.restForearm, 0.55, arm.lowerTwist.rotation);
    a.subVectors(arm.lower.rest, upper.rest).normalize();
    arm.upperTwist.rotation.copy(upper.rotation);
    b.copy(a).applyQuaternion(clavicle.rotation);
    c.copy(a).applyQuaternion(upper.rotation);
    q.setFromUnitVectors(b, c).multiply(clavicle.rotation);
    upper.rotation.slerp(q, 0.7);
    this.place(arm.upperTwist);
    this.place(arm.lowerTwist);

    const curl = pose[at + CURL];
    const spread = pose[at + SPREAD];
    for (let i = 0; i < arm.digits.length; i++) {
      const { joints, axis, splay } = arm.digits[i];
      for (let k = 0; k < joints.length; k++) {
        const joint = joints[k];
        const amount = curl * (i === 0 ? THUMB_CURL : FINGER_CURL)[k] * (1 + (i - 2) * 0.06);
        q.setFromAxisAngle(axis, amount);
        if (k === 0) q.premultiply(q2.setFromAxisAngle(arm.restPalm, splay * spread * (i === 0 ? 0 : 0.2)));
        joint.rotation.copy(k === 0 ? hand.rotation : joints[k - 1].rotation).multiply(q);
        this.place(joint);
      }
    }
  }

  /** Copies `base` plus a share of the roll that `tip` has around `axis` relative to it. */
  private spreadTwist(base: Quaternion, tip: Quaternion, axis: Vector3, share: number, out: Quaternion) {
    q.copy(base).invert().multiply(tip);
    const dot = q.x * axis.x + q.y * axis.y + q.z * axis.z;
    q.set(axis.x * dot, axis.y * dot, axis.z * dot, q.w).normalize();
    if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
    out.copy(base).multiply(q2.identity().slerp(q, share));
  }

  private ankle(leg: Leg, foot: FootTarget, out: Vector3) {
    turn(foot.pitch, foot.yaw, 0, leg.end.rotation);
    return out.copy(leg.ankleFromToes).applyQuaternion(leg.end.rotation).add(foot.position);
  }

  /** Lowers the hips when a planted foot would otherwise be out of reach. Returns the drop in meters. */
  hipDrop(pose: Pose, feet: readonly FootTarget[], planted: readonly number[]) {
    turn(pose[HIPS + 3], pose[HIPS + 4], pose[HIPS + 5], q3);
    let drop = 0;
    for (let i = 0; i < 2; i++) {
      const leg = this.legs[i];
      if (planted[i] <= 0) continue;
      this.ankle(leg, feet[i], d);
      a.copy(leg.upper.offset).applyQuaternion(q3);
      a.x += pose[HIPS];
      a.y += pose[HIPS + 1];
      a.z += pose[HIPS + 2];
      const reach = (leg.upperLength + leg.lowerLength) * 0.985;
      const flat = (a.x - d.x) ** 2 + (a.z - d.z) ** 2;
      const highest = d.y + Math.sqrt(Math.max(0.09, reach * reach - flat));
      drop = Math.max(drop, (a.y - highest) * planted[i]);
    }
    return Math.min(drop, 0.35);
  }

  private solveLeg(side: Side, foot: FootTarget, hipsYaw: number, dt: number) {
    const leg = this.legs[side];
    this.place(leg.upper);
    this.ankle(leg, foot, wrist);
    // Knees point between the hips and the toes, a little outward.
    const yaw = lerp(hipsYaw, foot.yaw, 0.6) + (side === 0 ? 0.07 : -0.07);
    pole.set(-Math.sin(yaw), 0.12, -Math.cos(yaw));
    this.reach(leg, wrist, dt);
    turn(foot.toePitch, foot.yaw, 0, leg.toes.rotation);
    this.place(leg.toes);
  }

  /** `grips` are the points each palm closes on, as if a ball were centered there. */
  solve(pose: Pose, grips: readonly [Vector3, Vector3], look: Vector3, feet: readonly FootTarget[], dt: number) {
    this.solveTorso(pose, look, dt);
    this.solveArm(0, pose, grips[0], dt);
    this.solveArm(1, pose, grips[1], dt);
    this.solveLeg(0, feet[0], pose[HIPS + 4], dt);
    this.solveLeg(1, feet[1], pose[HIPS + 4], dt);
  }

  /** Writes the solved frame to the bones. */
  apply() {
    for (const { bone, parent, position, rotation } of this.joints) {
      if (!parent) {
        bone.position.copy(position);
        bone.quaternion.copy(rotation);
      } else {
        bone.quaternion.copy(q.copy(parent.rotation).invert()).multiply(rotation);
      }
    }
  }
}
