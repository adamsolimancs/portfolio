import { Vector3 } from "three";

import { BALL_RADIUS, COURT, GRAVITY, HOOP } from "@/game/core/constants";
import type { GameEvents, Surface } from "@/game/core/events";
import { BOWL } from "@/game/core/seating";
import type { BallState } from "@/game/core/types";

const STEP = 1 / 240;
/** A thin hollow ball: tangential impulse that would make the contact roll, per unit of slip speed. */
const ROLL_SHARE = 0.4;
/** Inverse moment of inertia of that ball, per unit of mass. */
const SPIN_PER_TORQUE = 1.5 / BALL_RADIUS ** 2;

type Bounce = { restitution: number; friction: number };
const FLOOR: Bounce = { restitution: 0.76, friction: 0.55 };
const RIM: Bounce = { restitution: 0.52, friction: 0.35 };
const BOARD: Bounce = { restitution: 0.68, friction: 0.3 };
const PADDING: Bounce = { restitution: 0.35, friction: 0.6 };

type Box = { min: Vector3; max: Vector3; surface: Surface; bounce: Bounce };

/** Mirrored for the basket at +Z. All z values are positive distances from center court. */
const basketBoxes = (side: 1 | -1): Box[] => {
  const box = (x: number, y0: number, y1: number, z0: number, z1: number, surface: Surface, bounce: Bounce): Box => ({
    min: new Vector3(-x, y0, Math.min(side * z0, side * z1)),
    max: new Vector3(x, y1, Math.max(side * z0, side * z1)),
    surface,
    bounce,
  });
  const { boardHalfWidth, boardBottom, boardTop, boardZ, boardThickness, rimHeight, rimZ, rimRadius } = HOOP;
  return [
    box(boardHalfWidth, boardBottom, boardTop, boardZ, boardZ + boardThickness, "backboard", BOARD),
    // The plate that joins the rim to the glass.
    box(0.07, rimHeight - 0.05, rimHeight + 0.005, rimZ + rimRadius, boardZ, "rim", RIM),
    // Arm and padded base behind the glass.
    box(0.15, 2.5, 3.2, boardZ + 0.1, COURT.halfLength + 1.6, "stanchion", PADDING),
    box(0.5, 0, 2.1, COURT.halfLength + 1.2, COURT.halfLength + 2.9, "stanchion", PADDING),
  ];
};

const BOXES = [...basketBoxes(-1), ...basketBoxes(1)];

/** People and chairs stop a loose ball softly. */
const WALL_X = 8.75;
const WALL_Z = Math.min(16.6, BOWL.halfZ);

export type ShotTrack = {
  live: boolean;
  touchedRim: boolean;
  touchedBoard: boolean;
  made: boolean;
  /** The ball came down past the rim, bounced on the floor or left play without going in. */
  missed: boolean;
};

export class BallPhysics {
  readonly shot: ShotTrack = { live: false, touchedRim: false, touchedBoard: false, made: false, missed: false };
  /** Floor bounces since the ball was last launched. */
  floorHits = 0;

  private remainder = 0;
  private wasAboveRim = false;
  private inHoop = false;
  private netTouched = false;
  private stuckFor = 0;
  private readonly normal = new Vector3();
  private readonly closest = new Vector3();
  private readonly slip = new Vector3();
  private readonly arm = new Vector3();

  private readonly ball: BallState;
  private readonly events: GameEvents;

  constructor(ball: BallState, events: GameEvents) {
    this.ball = ball;
    this.events = events;
  }

  /** Puts the ball in flight from where it is. `shot` tracks it as an attempt at the basket. */
  launch(velocity: Vector3, spin: Vector3, shot: boolean) {
    this.ball.held = false;
    this.ball.velocity.copy(velocity);
    this.ball.spin.copy(spin);
    this.remainder = 0;
    this.floorHits = 0;
    this.stuckFor = 0;
    this.netTouched = false;
    this.wasAboveRim = this.ball.position.y > HOOP.rimHeight;
    this.inHoop = false;
    Object.assign(this.shot, { live: shot, touchedRim: false, touchedBoard: false, made: false, missed: false });
  }

  update(dt: number) {
    if (this.ball.held) return;
    this.remainder += dt;
    while (this.remainder >= STEP) {
      this.remainder -= STEP;
      this.step();
    }
  }

  private step() {
    const { position, velocity } = this.ball;
    velocity.y -= GRAVITY * STEP;
    // Half a gravity step keeps the path on the exact parabola the shot was solved for.
    position.addScaledVector(velocity, STEP);
    position.y += 0.5 * GRAVITY * STEP * STEP;

    this.hitFloorAndWalls();
    if (position.y > 1.8 || Math.abs(position.z) > COURT.halfLength) this.hitBaskets();
    if (this.shot.live) this.followShot();
    this.passThroughNet();
    this.freeStuckBall();
  }

  private hitFloorAndWalls() {
    const { position, velocity } = this.ball;
    if (position.y < BALL_RADIUS) {
      position.y = BALL_RADIUS;
      if (velocity.y < 0) {
        const speed = -velocity.y;
        this.normal.set(0, 1, 0);
        this.collide(FLOOR, "floor", 0.6);
        if (speed < 0.35) {
          velocity.y = 0;
          velocity.multiplyScalar(1 - 0.9 * STEP);
        } else {
          this.floorHits++;
        }
      }
    }
    if (Math.abs(position.x) > WALL_X && position.x * velocity.x > 0) {
      velocity.x *= -0.35;
      velocity.z *= 0.7;
    }
    if (Math.abs(position.z) > WALL_Z && position.z * velocity.z > 0) {
      velocity.z *= -0.35;
      velocity.x *= 0.7;
    }
  }

  private hitBaskets() {
    const { position } = this.ball;
    for (const box of BOXES) {
      this.closest.copy(position).clamp(box.min, box.max);
      this.normal.subVectors(position, this.closest);
      const distance = this.normal.length();
      if (distance >= BALL_RADIUS || distance === 0) continue;
      this.normal.divideScalar(distance);
      position.addScaledVector(this.normal, BALL_RADIUS - distance);
      if (box.surface === "backboard") this.shot.touchedBoard = true;
      if (box.surface === "rim") this.shot.touchedRim = true;
      this.collide(box.bounce, box.surface, 0.25);
    }

    const rimZ = Math.sign(position.z) * HOOP.rimZ;
    const dx = position.x;
    const dz = position.z - rimZ;
    const flat = Math.hypot(dx, dz);
    const reach = BALL_RADIUS + HOOP.rimTube;
    if (flat < 1e-6 || Math.abs(flat - HOOP.rimRadius) > reach) return;
    const scale = HOOP.rimRadius / flat;
    this.closest.set(dx * scale, HOOP.rimHeight, rimZ + dz * scale);
    this.normal.subVectors(position, this.closest);
    const distance = this.normal.length();
    if (distance >= reach || distance === 0) return;
    this.normal.divideScalar(distance);
    position.addScaledVector(this.normal, reach - distance);
    this.shot.touchedRim = true;
    this.collide(RIM, "rim", 0.25);
  }

  /** Bounces off `this.normal`, trading slip for spin. Contacts slower than `quiet` make no event. */
  private collide(bounce: Bounce, surface: Surface, quiet: number) {
    const { velocity, spin, position } = this.ball;
    const into = -velocity.dot(this.normal);
    if (into <= 0) return;

    const restitution = into < 0.6 ? bounce.restitution * (into / 0.6) : bounce.restitution;
    const push = into * (1 + restitution);
    velocity.addScaledVector(this.normal, push);

    this.arm.copy(this.normal).multiplyScalar(-BALL_RADIUS);
    this.slip.crossVectors(spin, this.arm).add(velocity);
    this.slip.addScaledVector(this.normal, -this.slip.dot(this.normal));
    const slipSpeed = this.slip.length();
    if (slipSpeed > 1e-5) {
      const impulse = Math.min(slipSpeed * ROLL_SHARE, bounce.friction * push);
      this.slip.multiplyScalar(-impulse / slipSpeed);
      velocity.add(this.slip);
      spin.addScaledVector(this.arm.cross(this.slip), SPIN_PER_TORQUE);
    }
    if (into > quiet) this.events.emit("ball:hit", { surface, speed: into, position });
  }

  private followShot() {
    const { position, velocity } = this.ball;
    const inside = Math.hypot(position.x, position.z + HOOP.rimZ) < HOOP.rimRadius;
    if (position.y > HOOP.rimHeight) {
      this.wasAboveRim = true;
      this.inHoop = false;
      return;
    }
    if (this.wasAboveRim) {
      // Only the moment it crosses the rim counts. A ball can also drift in under the rim.
      this.wasAboveRim = false;
      this.inHoop = inside;
    }
    if (this.inHoop && position.y < HOOP.rimHeight - 0.04) {
      this.shot.made = true;
      this.shot.live = false;
      return;
    }
    const below = position.y < HOOP.rimHeight - BALL_RADIUS * 2 && velocity.y < 0;
    if ((below && !inside) || this.floorHits > 0) {
      this.shot.missed = true;
      this.shot.live = false;
    }
  }

  /** The net narrows, so it centers the ball and takes speed off it. */
  private passThroughNet() {
    const { position, velocity } = this.ball;
    const depth = HOOP.rimHeight - position.y;
    if (depth < 0.02 || depth > HOOP.netLength + BALL_RADIUS * 0.5) return;
    const rimZ = Math.sign(position.z) * HOOP.rimZ;
    const dx = position.x;
    const dz = position.z - rimZ;
    const flat = Math.hypot(dx, dz);
    if (flat > HOOP.rimRadius) return;

    // Coming up from below, the net closes and turns the ball away.
    if (velocity.y > 0) {
      velocity.y *= -0.25;
      return;
    }
    if (!this.netTouched) {
      this.netTouched = true;
      const clean = !this.shot.touchedRim && !this.shot.touchedBoard;
      this.events.emit("ball:net", { speed: velocity.length(), clean });
    }
    const pull = 150 * STEP;
    velocity.x = (velocity.x - dx * pull) * (1 - 26 * STEP);
    velocity.z = (velocity.z - dz * pull) * (1 - 26 * STEP);
    if (velocity.y < -2.2) velocity.y *= 1 - 5.5 * STEP;
  }

  /** A ball can wedge between the rim and the glass. Nobody has a broom, so tip it out. */
  private freeStuckBall() {
    const { position, velocity } = this.ball;
    const slow = position.y > 2 && velocity.lengthSq() < 0.05;
    this.stuckFor = slow ? this.stuckFor + STEP : 0;
    if (this.stuckFor < 0.6) return;
    this.stuckFor = 0;
    velocity.set((position.x >= 0 ? 1 : -1) * 0.7, 1.6, -Math.sign(position.z) * 1.3);
  }
}
