import { Quaternion, Vector3 } from "three";

import type { Body, Joint } from "@/game/player/skeleton";

type Tip = {
  joint: Joint;
  position: Vector3;
  velocity: Vector3;
  /** Where the body wanted the tip last frame. */
  previous: Vector3;
  rate: number;
  damping: number;
  limit: number;
  /** Unit direction away from the leg or torso at rest. Cloth may lift off the body but not sink into it. */
  outward: Vector3;
};

const target = new Vector3();
const offset = new Vector3();
const carried = new Vector3();
const inverse = new Quaternion();
/** Air slows the cloth a little, so it trails even at a steady speed. */
const CARRY = 0.85;

/** Springs at the hems of the shorts and the loose part of the shirt. They trail the body and swing past it. */
export class Cloth {
  private readonly tips: Tip[];
  private started = false;

  constructor(body: Body) {
    this.tips = body.sway.map((joint) => {
      const shorts = joint.bone.name.startsWith("shorts");
      const outward = new Vector3(0, 0, joint.bone.name.includes("Front") ? -1 : 1);
      if (joint.bone.name.includes("Side")) outward.set(joint.bone.name.endsWith("L") ? -1 : 1, 0, 0);
      return {
        joint,
        position: new Vector3(),
        velocity: new Vector3(),
        previous: new Vector3(),
        rate: shorts ? 17 : 15,
        damping: shorts ? 0.3 : 0.34,
        limit: shorts ? 0.075 : 0.035,
        outward,
      };
    });
  }

  reset() {
    this.started = false;
    this.tips.forEach((tip) => tip.velocity.set(0, 0, 0));
  }

  /** `toWorld` turns a point in the player's frame into world space, in place. */
  update(dt: number, heading: number, toWorld: (point: Vector3) => Vector3) {
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    const steps = Math.max(1, Math.ceil(dt / 0.012));
    const h = dt / steps;
    carried.set(0, 0, 0);
    for (const tip of this.tips) {
      const { joint, position, velocity } = tip;
      const parent = joint.parent!;
      toWorld(target.copy(joint.offset).applyQuaternion(parent.rotation).add(parent.position));
      if (!this.started) position.copy(target);
      else carried.subVectors(target, tip.previous).multiplyScalar(CARRY / Math.max(dt, 1e-3));
      tip.previous.copy(target);
      for (let i = 0; i < steps; i++) {
        const pull = tip.rate * tip.rate * h;
        const drag = 2 * tip.damping * tip.rate * h;
        velocity.addScaledVector(offset.subVectors(target, position), pull).addScaledVector(carried, drag);
        velocity.divideScalar(1 + drag + pull * h);
        position.addScaledVector(velocity, h);
      }
      offset.subVectors(position, target);
      if (offset.length() > tip.limit) {
        offset.setLength(tip.limit);
        position.copy(target).add(offset);
        velocity.multiplyScalar(0.8);
      }
      // World to the player's frame, then to the limb.
      offset.set(offset.x * cos - offset.z * sin, offset.y, offset.x * sin + offset.z * cos);
      offset.applyQuaternion(inverse.copy(parent.rotation).invert());
      const inside = offset.dot(tip.outward);
      if (inside < -0.012) offset.addScaledVector(tip.outward, -0.012 - inside);
      joint.bone.position.copy(joint.offset).add(offset);
    }
    this.started = true;
  }
}
