import { Vector3 } from "three";

import { BALL_RADIUS, GRAVITY } from "@/game/core/constants";
import { approach, clamp, hermite, lerp, ramp } from "@/game/player/math";

/** Share of the speed a ball keeps when it bounces on hardwood. */
const RESTITUTION = 0.79;

/** Where the ball sits before the first push, in the player's frame. */
export const POCKET = new Vector3(0.3, 0.95, -0.25);

const pocket = new Vector3();

export type HandleInput = {
  /** Velocity in the player's frame. */
  local: Vector3;
  speed: number;
  /** Gait phase, or −1 when standing. */
  phase: number;
  cycle: number;
  /** Turning speed, radians per second. Positive turns left. */
  turning: number;
  /** Middle of the chest in the player's frame. */
  chest: Vector3;
};

/** The space around the chest a carried ball stays out of. Its center sits behind the spine, so the way past is in front. */
const CHEST_ROOM = 0.46;
const CHEST_BACK = 0.12;

/**
 * A live dribble in the player's frame. The hand pushes the ball, gravity and the floor do the rest, and the hand
 * meets it again on the way up. Crossovers happen on the floor side of the bounce, from one hand to the other.
 */
export class Handle {
  readonly ball = POCKET.clone();
  /** −1 left, 1 right. The hand that pushes, or that will receive the ball. */
  hand: -1 | 1 = 1;
  /** Where each hand wants the ball to be: on it while pushing, following through after, then rising to meet it. */
  readonly reach: [Vector3, Vector3] = [new Vector3(-0.3, 0.9, -0.25), new Vector3(0.3, 0.9, -0.25)];
  /** Which hands are busy with the dribble, 0 or 1. */
  readonly busy: [number, number] = [0, 1];
  /** −1 to 1, softened: which side of the body the ball lives on. */
  side = 1;
  /** Called at each floor contact. */
  onBounce: (strength: number) => void = () => {};

  private stage: "hand" | "down" | "up" = "hand";
  private t = 0;
  private span = 0.3;
  private readonly from = POCKET.clone();
  private readonly fromSpeed = new Vector3();
  private receiver: -1 | 1 = 1;
  private lastSwitch = 0;
  /** 0 to 1. Moving sideways, a leg swings through the space under the ball, so an empty hand stays higher and farther out. */
  private sideways = 0;
  private pushSpeed = 4.4;
  private downTime = 0.14;
  private upTime = 0.16;
  private bounceSpeed = 4;
  private catchHeight = 0.7;
  /** Set while a shot is being gathered: finish this bounce quickly and do not start another. */
  gathering = false;

  /** Start dribbling with the ball at `position` (player's frame), as when picking up a loose ball. */
  start(position: Vector3) {
    this.from.copy(position);
    this.fromSpeed.set(0, 0, 0);
    this.ball.copy(position);
    this.hand = this.receiver = position.x < -0.05 ? -1 : 1;
    this.side = this.hand;
    this.stage = "hand";
    this.t = 0;
    this.span = 0.42;
    this.gathering = false;
  }

  private at(hand: number) {
    return this.reach[hand < 0 ? 0 : 1];
  }

  /** Release and catch point beside the body for one hand. */
  private spot(hand: number, input: HandleInput, height: number, out: Vector3) {
    const ahead = clamp(-input.local.z / 6, -0.5, 1);
    const across = clamp(input.local.x / 5, -1, 1);
    return out.set(hand * (0.35 + 0.11 * Math.abs(ahead)) + across * 0.06, height, -0.24 - 0.2 * Math.max(0, ahead) + 0.05 * Math.min(0, ahead));
  }

  /** A high catch comes down around the body, not through it. */
  private goAround(chest: Vector3) {
    const { ball } = this;
    const x = ball.x - chest.x;
    const z = ball.z - chest.z - CHEST_BACK;
    const distance = Math.hypot(x, z);
    const room = CHEST_ROOM * ramp(ball.y, 0.92, 1.15) * ramp(this.t, 0, 0.1);
    if (distance >= room || distance < 1e-3) return;
    ball.x += (x / distance) * (room - distance);
    ball.z += (z / distance) * (room - distance);
  }

  private release(input: HandleInput) {
    const quick = ramp(input.speed, 1, 6);
    this.receiver = this.hand;
    const cross = input.local.x;
    const wants = cross < -1.3 || input.turning > 3.2 ? -1 : cross > 1.3 || input.turning < -3.2 ? 1 : this.hand;
    if (wants !== this.hand && this.lastSwitch > 0.5) {
      this.receiver = wants;
      this.lastSwitch = 0;
    }
    const crossing = this.receiver !== this.hand;
    this.pushSpeed = crossing ? 3.6 : lerp(4.3, 5, quick);
    const drop = this.ball.y - BALL_RADIUS;
    const impact = Math.sqrt(this.pushSpeed ** 2 + 2 * GRAVITY * drop);
    this.downTime = (impact - this.pushSpeed) / GRAVITY;
    this.bounceSpeed = impact * RESTITUTION;
    const highest = BALL_RADIUS + this.bounceSpeed ** 2 / (2 * GRAVITY);
    this.catchHeight = Math.min(crossing ? 0.62 : lerp(0.7, 0.8, quick), highest - 0.12);
    this.upTime = (this.bounceSpeed - Math.sqrt(this.bounceSpeed ** 2 - 2 * GRAVITY * (this.catchHeight - BALL_RADIUS))) / GRAVITY;
    this.from.copy(this.ball);
    this.stage = "down";
    this.t = 0;
  }

  private catchBall(input: HandleInput) {
    const flight = this.downTime + this.upTime;
    this.hand = this.receiver;
    this.fromSpeed.set((this.ball.x - this.from.x) / flight, this.bounceSpeed - GRAVITY * this.upTime, (this.ball.z - this.from.z) / flight);
    this.from.copy(this.ball);
    this.stage = "hand";
    this.t = 0;
    this.span = 0.27;
    if (input.phase >= 0) {
      // One bounce per stride: the ball lands with the foot on the other side of the body.
      const wanted = this.hand > 0 ? 0.04 : 0.54;
      let wait = wanted - (input.phase + (this.span + this.downTime) / input.cycle);
      wait -= Math.round(wait);
      this.span = clamp(this.span + wait * input.cycle, 0.2, 0.42);
    }
  }

  update(dt: number, input: HandleInput) {
    this.lastSwitch += dt;
    this.t += this.gathering && this.stage !== "hand" ? dt * 1.35 : dt;
    const { ball, from } = this;
    // The legs are widest just as he changes direction, so this lingers when the sideways speed drops to zero.
    const drifting = clamp(Math.abs(input.local.x) / 3);
    this.sideways += (drifting - this.sideways) * approach(drifting > this.sideways ? 20 : 3, dt);

    if (this.stage === "hand") {
      if (this.gathering) return;
      const s = Math.min(1, this.t / this.span);
      this.spot(this.hand, input, lerp(0.8, 0.88, ramp(input.speed, 1, 6)), pocket);
      // Starts with the speed of the catch and ends with the speed of the push.
      ball.x = hermite(from.x, this.fromSpeed.x, pocket.x, 0, this.span, s);
      ball.y = hermite(from.y, this.fromSpeed.y, pocket.y, -this.pushSpeed, this.span, s);
      ball.z = hermite(from.z, this.fromSpeed.z, pocket.z, 0, this.span, s);
      this.goAround(input.chest);
      if (s >= 1) this.release(input);
    }

    if (this.stage !== "hand") {
      const flight = this.downTime + this.upTime;
      if (this.stage === "down" && this.t >= this.downTime) {
        this.stage = "up";
        this.onBounce(clamp(0.45 + input.speed / 12 + (this.receiver !== this.hand ? 0.15 : 0)));
      }
      const t = Math.min(this.t, flight);
      this.spot(this.receiver, input, this.catchHeight, pocket);
      const s = t / flight;
      ball.x = lerp(from.x, pocket.x, s);
      ball.z = lerp(from.z, pocket.z, s) - (this.receiver !== this.hand ? Math.sin(Math.PI * s) * 0.1 : 0);
      if (t < this.downTime) ball.y = from.y - this.pushSpeed * t - (GRAVITY * t * t) / 2;
      else {
        const u = t - this.downTime;
        ball.y = BALL_RADIUS + this.bounceSpeed * u - (GRAVITY * u * u) / 2;
      }
      ball.y = Math.max(BALL_RADIUS, ball.y);
      // The empty hand follows the push down, then rises to meet the ball.
      const up = this.bounceSpeed - GRAVITY * this.upTime;
      const meeting = hermite(from.y, -this.pushSpeed * lerp(0.7, 0.3, this.sideways), this.catchHeight, up, flight, s);
      const around = this.receiver * this.sideways * 0.12 * Math.sin(Math.PI * s);
      this.at(this.receiver).set(lerp(from.x, pocket.x, s) + around, meeting, lerp(from.z, pocket.z, s));
      if (this.receiver !== this.hand) {
        // The other hand waits wide of the leg he pushes off from, and closes in with the ball.
        const waiting = hermite(this.catchHeight + 0.18, 0, this.catchHeight, up, flight, s);
        this.at(this.receiver).set(pocket.x + this.receiver * 0.12 * (1 - s), waiting, pocket.z);
        this.at(this.hand).set(from.x * (1 - 0.4 * s), Math.max(meeting, this.catchHeight), from.z - 0.2 * s);
      }
      if (this.t >= flight) this.catchBall(input);
    }
    const inHand = this.stage === "hand";
    if (inHand) this.at(this.hand).copy(ball);
    // The pushing hand finishes its move before it goes free.
    const pushing = !inHand && this.t < 0.12;
    this.busy[0] = this.receiver < 0 || (pushing && this.hand < 0) ? 1 : 0;
    this.busy[1] = this.receiver > 0 || (pushing && this.hand > 0) ? 1 : 0;
    const lean = inHand ? this.hand : this.receiver;
    this.side += (lean - this.side) * approach(9, dt);
  }

  /** The ball is in reach of the hands, so a shot can take it from here. */
  get gathered() {
    return this.stage !== "down";
  }

  /** The ball is on its way from one hand to the other. */
  get crossing() {
    return this.receiver !== this.hand;
  }
}
