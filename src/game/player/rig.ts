import { Object3D, Vector3 } from "three";

import { BALL_RADIUS, HOOP } from "@/game/core/constants";
import { DUNK_RELEASE, type GameContext, type PlayerAction } from "@/game/core/types";
import { CELEBRATION_SECONDS, celebrations, dunkBall, dunkClip, followClip, shotBall, shotClip } from "@/game/player/actions";
import { Cloth } from "@/game/player/cloth";
import { Footwork, type GaitTables } from "@/game/player/gait";
import { Handle, POCKET } from "@/game/player/handle";
import { Spring, approach, clamp, lerp, ramp, smooth, springSpeed, wrapAngle } from "@/game/player/math";
import { ARM, CHEST, CURL, ELBOW, FINGERS, FLEX, FOOT, GRIP, HAND, HEAD, HIPS, Inertia, LOOSE, PALM, SPREAD, blendPose, createClip, createPose, type Pose, type Side } from "@/game/player/pose";
import type { Body } from "@/game/player/skeleton";

const CHEST_REST = new Vector3(0, 1.3, -0.1);
const RIM = new Vector3(0, HOOP.rimHeight, -HOOP.rimZ);
/** Seconds it takes to pull a live dribble into the shot. */
const GATHER = 0.2;
/** A longer jump than this in one frame is a new play, not a movement. */
const TELEPORT = 0.9;
/** A ball farther away than this was handed to him by the game, not caught. */
const ARM_REACH = 2.2;
/** How eagerly the body follows the game's heading, and its top speed in radians per second. */
const TURN_RATE = 22;
const TURN_LIMIT = 11;
const SIDES = [0, 1] as const;

/** Both palms open toward a ball that is about to arrive. */
const catching = createClip([
  {
    at: 0,
    left: { elbow: [-0.6, -0.75, 0.25], fingers: [-0.12, 0.85, -0.5], palm: [0.72, 0.1, -0.68], curl: 0.25, spread: 1, grip: 0.95, loose: 0 },
    right: { elbow: [0.6, -0.75, 0.25], fingers: [0.12, 0.85, -0.5], palm: [-0.72, 0.1, -0.68], curl: 0.25, spread: 1, grip: 0.95, loose: 0 },
  },
  { at: 1 },
])(0, createPose());

const v = new Vector3();
const look = new Vector3();
const nearBall = new Vector3();
const world = new Vector3();
const scratch = new Float32Array(3);

const set3 = (pose: Pose, at: number, x: number, y: number, z: number) => {
  pose[at] = x;
  pose[at + 1] = y;
  pose[at + 2] = z;
};

/** Everything that moves: reads the game state, builds a pose, and places the ball in the hands. */
export class Rig {
  private readonly ctx: GameContext;
  readonly root = new Object3D();
  /** Center of the ball in the player's frame while it is held. */
  private readonly ball = POCKET.clone();
  private readonly handle = new Handle();
  private readonly pose = createPose();
  private readonly extra = createPose();
  private readonly inertia = new Inertia();
  private readonly gripPoint: [Vector3, Vector3] = [new Vector3(), new Vector3()];
  private readonly busy: [number, number] = [0, 1];
  /** How much of the captured arm and body swing the current action lets through. */
  private readonly swingArms: [number, number] = [0, 0];
  private bodySwing = 0;
  private crossing = 0;
  /** 0 to 1: hands going out to meet a ball that is on its way. */
  private reaching = 0;
  private readonly localFeet = SIDES.map(() => ({ position: new Vector3(), yaw: 0, pitch: 0, toePitch: 0 }));

  private footwork: Footwork | null = null;
  private body: Body | null = null;
  private cloth: Cloth | null = null;

  private action: PlayerAction = "dribble";
  private wasHeld = false;
  /** Seconds since the ball came into his hands. */
  private holding = 0;
  private gather = 0;
  private variant = -1;
  private swagger = 0;
  /** Where the body faces. It follows the game's heading, but no faster than a person can turn. */
  private heading = 0;
  private turning = 0;
  private lastY = 0;
  private fallSpeed = 0;
  private airborne = false;
  private squeakWait = 0;
  private pendingSqueak = 0;
  private readonly slowVelocity = new Vector3();
  private readonly lastPosition = new Vector3();
  private readonly leanX = new Spring(0, 10, 0.85);
  private readonly leanZ = new Spring(0, 10, 0.85);
  private readonly landing = new Spring(0, 13, 0.62);
  private readonly drop = new Spring(0, 26);
  private readonly relax = new Spring(1, 5);
  private readonly unsubscribe: (() => void)[];

  constructor(ctx: GameContext) {
    this.ctx = ctx;
    this.handle.onBounce = (strength) => {
      this.toWorld(v.set(this.handle.ball.x, 0, this.handle.ball.z));
      this.ctx.events.emit("dribble", { position: v, strength });
    };
    this.unsubscribe = [
      ctx.events.on("shot:made", () => {
        this.swagger = 1.5;
      }),
    ];
    this.root.name = "player";
  }

  /** Called once the model has loaded. Until then only the ball is simulated. */
  attach(body: Body, gait: GaitTables) {
    this.body = body;
    this.cloth = new Cloth(body);
    this.footwork = new Footwork(gait);
    this.footwork.onPlant = (foot, strength) => {
      v.set(foot.position.x, 0, foot.position.z);
      this.ctx.events.emit("footstep", { position: v, strength });
      if (this.pendingSqueak > 0) this.squeak();
    };
  }

  dispose() {
    this.unsubscribe.forEach((off) => off());
  }

  private squeak() {
    this.ctx.events.emit("squeak", { position: v, strength: this.pendingSqueak });
    this.pendingSqueak = 0;
    this.squeakWait = 0.45;
  }

  private readonly toWorld = (point: Vector3) => {
    const { position } = this.ctx.state.player;
    const { heading } = this;
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    return point.set(position.x + point.x * cos + point.z * sin, position.y + point.y, position.z - point.x * sin + point.z * cos);
  };

  private toLocal(point: Vector3) {
    const { position } = this.ctx.state.player;
    const { heading } = this;
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    const x = point.x - position.x;
    const z = point.z - position.z;
    return point.set(x * cos - z * sin, point.y - position.y, x * sin + z * cos);
  }

  /** World position of the held ball. */
  anchor(out: Vector3) {
    return this.toWorld(out.copy(this.ball));
  }

  update(dt: number) {
    const { player, ball, phase } = this.ctx.state;
    const changed = player.action !== this.action;
    const caught = ball.held && !this.wasHeld;
    if (changed && player.action === "celebrate") this.variant = (this.variant + 1) % celebrations.length;
    if (caught || (changed && ball.held && player.action === "dribble")) {
      this.toLocal(v.copy(caught ? ball.position : this.anchor(v)));
      this.handle.start(v.distanceTo(POCKET) < ARM_REACH ? v : POCKET);
      this.gather = 0;
    }
    this.action = player.action;
    this.wasHeld = ball.held;
    this.holding = caught ? 0 : this.holding + dt;

    if (this.lastPosition.distanceTo(player.position) > TELEPORT) this.restart();
    this.lastPosition.copy(player.position);
    this.relax.step(phase === "menu" ? 1 : 0, dt);
    this.senseMotion(dt);
    this.moveBall(dt);
    if (this.body) this.animate(dt, changed || caught);
  }

  /** The game has moved him somewhere else: start fresh instead of gliding there. */
  private restart() {
    const { player } = this.ctx.state;
    this.footwork?.reset();
    this.cloth?.reset();
    this.inertia.reset();
    this.slowVelocity.copy(player.velocity);
    this.heading = player.heading;
    this.lastY = player.position.y;
    this.airborne = false;
    this.turning = this.fallSpeed = this.pendingSqueak = this.swagger = 0;
    for (const spring of [this.leanX, this.leanZ, this.landing, this.drop]) spring.value = spring.velocity = 0;
  }

  private senseMotion(dt: number) {
    const { position, velocity, heading: wanted } = this.ctx.state.player;
    const gap = wrapAngle(wanted - this.heading);
    this.turning = clamp(springSpeed(this.turning, gap, TURN_RATE, 1, dt), -TURN_LIMIT, TURN_LIMIT);
    this.heading = wrapAngle(this.heading + this.turning * dt);
    const { heading } = this;

    const airborne = position.y > 0.012;
    if (dt > 0 && airborne) this.fallSpeed = (this.lastY - position.y) / dt;
    if (this.airborne && !airborne) {
      this.landing.velocity -= clamp(this.fallSpeed * 0.62, 0.4, 2.4);
      this.footwork?.feet.forEach((foot) => {
        v.set(foot.position.x, 0, foot.position.z);
        this.ctx.events.emit("footstep", { position: v, strength: clamp(this.fallSpeed / 3.6, 0.3, 1) });
      });
    }
    this.airborne = airborne;
    this.lastY = position.y;
    this.landing.step(0, dt);
    this.footwork?.sense(dt, heading, velocity, airborne);

    // Acceleration, seen as the gap between the velocity and a slower copy of it.
    this.slowVelocity.lerp(velocity, approach(7, dt));
    v.subVectors(velocity, this.slowVelocity);
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    const speed = Math.hypot(velocity.x, velocity.z);
    this.leanX.step(clamp((v.x * cos - v.z * sin) * 0.085 - this.turning * speed * 0.012, -0.34, 0.34), dt);
    this.leanZ.step(clamp((v.x * sin + v.z * cos) * 0.075, -0.3, 0.32), dt);

    this.squeakWait -= dt;
    const change = Math.hypot(v.x, v.z);
    const against = -(v.x * this.slowVelocity.x + v.z * this.slowVelocity.z) / (this.slowVelocity.length() + 0.5);
    if (!airborne && this.squeakWait <= 0 && this.pendingSqueak === 0 && change > 2.3 && against > 1.1) this.pendingSqueak = clamp(change / 6, 0.35, 1);
    else if (this.pendingSqueak > 0 && this.footwork && !this.footwork.moving) {
      v.copy(position);
      this.squeak();
    }
  }

  private moveBall(dt: number) {
    const { player } = this.ctx.state;
    const { action, handle, footwork, ball } = this;
    const shooting = action === "charge" || action === "dunk";
    if (!this.ctx.state.ball.held) return;

    handle.gathering = shooting;
    const sin = Math.sin(this.heading);
    const cos = Math.cos(this.heading);
    world.set(player.velocity.x * cos - player.velocity.z * sin, 0, player.velocity.x * sin + player.velocity.z * cos);
    handle.update(dt, {
      local: world,
      speed: world.length(),
      phase: footwork?.moving ? footwork.phase : -1,
      cycle: footwork?.cycle ?? 0.7,
      turning: this.turning,
      chest: this.body?.joint("chest").position ?? CHEST_REST,
    });
    ball.copy(handle.ball);

    if (!shooting) {
      this.gather = 0;
      return;
    }
    if (handle.gathered) this.gather = Math.min(1, this.gather + dt / GATHER);
    if (action === "charge") shotBall(player.charge, scratch);
    else dunkBall(player.progress, scratch);
    v.fromArray(scratch);
    if (action === "dunk") {
      // The last stretch goes to the rim itself, wherever the jump has brought the body.
      this.toLocal(world.set(0, HOOP.rimHeight + 0.12, -HOOP.rimZ));
      v.lerp(world, ramp(player.progress, 0.47, DUNK_RELEASE));
    }
    ball.lerp(v, smooth(this.gather));
    ball.y = Math.max(ball.y, BALL_RADIUS - player.position.y);
  }

  private animate(dt: number, changed: boolean) {
    const { player } = this.ctx.state;
    const { pose } = this;
    const { action } = this;
    pose.fill(0);
    if (action === "charge") shotClip(player.charge, pose);
    else if (action === "follow") this.followThrough(dt);
    else if (action === "dunk") this.dunk(dt);
    else if (action === "celebrate") this.celebrate();
    else this.move(dt);
    this.layerMotion();
    this.inertia.apply(pose, dt, changed, action === "charge" ? 17 : action === "follow" ? 24 : 12);
    this.pointHands(dt);
    this.solve(dt);
  }

  /** Dribbling, running and waiting. */
  private move(dt: number) {
    const { pose, handle, footwork } = this;
    const { ball, time } = this.ctx.state;
    const speed = footwork!.speed;
    const run = footwork!.stride;
    const fast = ramp(speed, 3.5, 7);
    const relax = this.relax.value;
    const live = ball.held;
    const side = live ? handle.side : 0;
    const ahead = speed > 0.1 ? -footwork!.local.z / speed : 1;
    const crouch = live ? 1 - relax * 0.75 : 0.62;

    // Leans into a run, but backs up almost upright, chest over the knees.
    const lean = ahead > 0 ? ahead : ahead * 0.2;
    const height = lerp(lerp(1.085, 0.985, crouch), lerp(1.07, 1.095, fast), run) - run * (1 - Math.max(0, ahead)) * 0.045;
    const bounce = live ? clamp((this.ball.y - 0.75) * 0.05, -0.03, 0.02) * (1 - run) : 0;
    pose[HIPS] = Math.sin(time * 0.9) * 0.014 * (1 - run);
    pose[HIPS + 1] = height + bounce + Math.sin(time * 1.9) * 0.004;
    pose[HIPS + 2] = lerp(0.03 + 0.07 * crouch, 0.02, run);
    pose[HIPS + 3] = lerp(0.06 + 0.17 * crouch, (0.13 + 0.16 * fast) * lean + 0.06, run);
    pose[HIPS + 4] = -side * 0.14 * (1 - run) + footwork!.opening * 0.8 * run;
    pose[CHEST] = lerp(0.1 + 0.26 * crouch, (0.27 + 0.2 * fast) * lean + 0.12, run) + Math.sin(time * 1.9) * 0.012;
    pose[CHEST + 1] = -side * 0.2 * (1 - run * 0.7) + footwork!.opening * 0.3 * run;
    pose[CHEST + 2] = -side * 0.05;
    pose[HEAD] = 0.02;
    pose[HEAD + 3] = live ? 0.75 : 1;

    // Staggered stance: the foot across from the ball leads.
    const width = lerp(0.2, 0.25, crouch);
    set3(pose, FOOT[0], -width, 0, -0.1 - side * 0.1);
    set3(pose, FOOT[1], width, 0, -0.1 + side * 0.1);
    pose[FOOT[0] + 3] = 0.2;
    pose[FOOT[1] + 3] = -0.2;

    // The free arm gives a little with every push of the ball.
    const beat = live ? clamp((this.ball.y - 0.5) * 0.09, -0.03, 0.03) : 0;
    // It swings with the stride going forward, and stays up for balance going sideways or back.
    const forward = ramp(ahead, 0.1, 0.8);
    const free = run * lerp(0.35, 0.9, forward);
    const raised = run * (1 - forward);
    for (const s of SIDES) {
      const m = s === 0 ? -1 : 1;
      const at = ARM[s];
      this.busy[s] += ((live ? handle.busy[s] : 0) - this.busy[s]) * approach(18, dt);
      const work = this.busy[s];
      const swing = free * (1 - work);
      // Free hand: out beside the hip, elbow bent, where it can fend off a defender. At his side when he just waits.
      const ready = 1 - relax;
      set3(
        pose,
        at + HAND,
        m * (lerp(0.1, 0.24, ready) + 0.08 * raised) * (1 - swing) + m * 0.05 * swing,
        (lerp(-0.58, -0.5, ready) + 0.1 * raised + beat * (1 - run)) * (1 - swing),
        lerp(-0.12, -0.15, ready) * (1 - swing),
      );
      set3(pose, at + ELBOW, m * lerp(0.35 - 0.2 * swing, -0.1, work), lerp(-0.35, -0.5, work) * (1 - swing), 0.8 * (1 - swing));
      set3(pose, at + FINGERS, -m * 0.15, -0.35, -0.93);
      set3(pose, at + PALM, -m * lerp(0.75, 0.95, run), -0.65 * (1 - run), 0.1);
      pose[at + CURL] = lerp(0.45, 0.6, run) + Math.sin(time * 1.3 + s * 2) * 0.05;
      pose[at + SPREAD] = lerp(0.3, 0.15, run);
      pose[at + LOOSE] = lerp(0.6, 0.9, run);
      this.palmOnBall(s, m, ahead * run, work, dt);
    }
    this.reachForBall(live, dt);
    const open = 1 - this.reaching;
    this.swing(free * open * (1 - this.busy[0]), free * open * (1 - this.busy[1]));
    this.bodySwing = run * (0.75 + 0.25 * fast);
  }

  /** Both hands go out to an arriving ball, so the catch happens in the hands. */
  private reachForBall(live: boolean, dt: number) {
    const { ball, player } = this.ctx.state;
    let wants = 0;
    if (!live) {
      this.toLocal(v.copy(ball.position));
      world.set(0, 1.3, -0.3).sub(v);
      const distance = world.length();
      this.toWorld(world.add(v));
      world.sub(ball.position).normalize();
      const closing = world.x * (ball.velocity.x - player.velocity.x) + world.y * ball.velocity.y + world.z * (ball.velocity.z - player.velocity.z);
      wants = (1 - ramp(distance - closing * 0.12, 0.7, 2.1)) * ramp(closing, -0.5, 1.5) * ramp(v.y, 0.3, 0.8);
    }
    this.reaching += (wants - this.reaching) * approach(live ? 9 : 13, dt);
    for (const s of SIDES) blendPose(this.pose, catching, this.reaching * (1 - this.busy[s]), ARM[s] + ELBOW, ARM[s] + LOOSE + 1);
  }

  private swing(left: number, right: number) {
    this.swingArms[0] = left;
    this.swingArms[1] = right;
  }

  /**
   * Dribbling hand: cupped over the ball, a little behind it on the run, and outside it during a crossover. The wrist
   * snaps through the push, hangs while the ball is at the floor, and cocks back to meet it.
   */
  private palmOnBall(s: Side, m: number, ahead: number, work: number, dt: number) {
    const { pose, handle } = this;
    const at = ARM[s];
    const cross = handle.crossing ? 1 : 0;
    this.crossing += (cross - this.crossing) * approach(13, dt);
    const forward = Math.max(0, ahead);
    pose[at + PALM] = lerp(pose[at + PALM], -m * lerp(0.16, 0.72, this.crossing * (handle.hand === m ? 1 : 0.6)), work);
    pose[at + PALM + 1] = lerp(pose[at + PALM + 1], -0.95, work);
    pose[at + PALM + 2] = lerp(pose[at + PALM + 2], 0.12 - 0.4 * forward, work);
    pose[at + FINGERS] = lerp(pose[at + FINGERS], -m * 0.08, work);
    pose[at + FINGERS + 1] = lerp(pose[at + FINGERS + 1], -0.16 + 0.1 * forward, work);
    pose[at + FINGERS + 2] = lerp(pose[at + FINGERS + 2], -0.98, work);
    pose[at + FLEX] = 1.1 * work;
    pose[at + CURL] = lerp(pose[at + CURL], 0.4, work);
    pose[at + SPREAD] = lerp(pose[at + SPREAD], 0.7, work);
    pose[at + LOOSE] *= 1 - work;
    pose[at + GRIP] = work;
  }

  private followThrough(dt: number) {
    const { pose, extra } = this;
    const { actionTime } = this.ctx.state.player;
    this.swagger = Math.max(0, this.swagger - dt);
    followClip(actionTime, pose);
    // A made shot keeps the hand up there a while longer, chin raised.
    const proud = smooth(this.swagger * 2) * ramp(actionTime, 0.35, 0.7);
    if (proud > 0) {
      followClip(0.6, extra);
      extra[CHEST] = -0.08;
      extra[HEAD] = -0.25;
      extra[HIPS + 1] = 1.1;
      extra[HIPS + 3] = -0.02;
      blendPose(pose, extra, proud);
    }
  }

  private dunk(dt: number) {
    const { pose, extra } = this;
    const { progress } = this.ctx.state.player;
    dunkClip(progress, pose);
    // The approach is still a run: keep the stride going until the feet leave the floor.
    const run = (1 - ramp(progress, 0.1, 0.24)) * (this.airborne ? 0 : 1);
    if (run > 0) {
      this.move(dt);
      extra.set(pose.subarray(0, ARM[0]));
      dunkClip(progress, pose);
      blendPose(pose, extra, run, 0, ARM[0]);
      this.swing(0, 0);
      this.bodySwing *= run;
    }
  }

  private celebrate() {
    const { actionTime } = this.ctx.state.player;
    const round = Math.floor(actionTime / CELEBRATION_SECONDS);
    celebrations[(this.variant + round) % celebrations.length](actionTime - round * CELEBRATION_SECONDS, this.pose);
    const run = this.footwork!.stride;
    this.bodySwing = run;
    this.swing(0, 0);
  }

  /** Captured body sway, leaning into cuts, landing and breathing, on top of any action. */
  private layerMotion() {
    const { pose, footwork } = this;
    if (this.action === "charge" || this.action === "follow") {
      this.bodySwing = this.action === "charge" ? 0.6 * footwork!.stride * (1 - ramp(this.ctx.state.player.charge, 0.1, 0.4)) : 0;
      this.swing(0, 0);
    }
    footwork!.addBody(pose, this.bodySwing, this.swingArms);

    const grounded = this.airborne ? 0 : 1;
    pose[HIPS] += this.leanX.value * 0.16 * grounded;
    pose[HIPS + 2] += this.leanZ.value * 0.1 * grounded;
    pose[HIPS + 3] -= this.leanZ.value * 0.8;
    pose[HIPS + 5] -= this.leanX.value * 0.8;
    pose[CHEST] -= this.leanZ.value * 0.95;
    pose[CHEST + 2] -= this.leanX.value * 0.9;
    pose[HEAD + 2] -= this.leanX.value * 0.25;

    const land = Math.max(-0.26, this.landing.value);
    pose[HIPS + 1] += land;
    pose[HIPS + 2] -= land * 0.35;
    pose[HIPS + 3] -= land * 1.1;
    pose[CHEST] -= land * 1.6;
  }

  /** Decides which point in space each palm closes on. */
  private pointHands(dt: number) {
    const { gripPoint, handle, action } = this;
    const { player, ball } = this.ctx.state;
    if (!ball.held) {
      if (action === "dunk") this.hang(player.progress);
      else {
        this.toLocal(v.copy(ball.position));
        for (const point of gripPoint) point.lerp(v, approach(12 + 80 * this.reaching, dt));
      }
      return;
    }
    const taken = action === "charge" || action === "dunk" ? smooth(this.gather) : 0;
    const settled = ramp(this.holding, 0.04, 0.3);
    for (const s of SIDES) {
      v.copy(handle.reach[s]).lerp(this.ball, taken);
      // An empty hand drifts to where the ball will come. The closer it is to working, the tighter it follows, but
      // after a catch it takes a moment to close on the ball.
      gripPoint[s].lerp(v, approach(22 + 500 * settled * Math.max(taken, ramp(this.busy[s], 0.4, 1)), dt));
    }
  }

  /** After the slam the right hand holds the front of the rim until the body has swung through. */
  private hang(progress: number) {
    const { pose, gripPoint } = this;
    const at = ARM[1];
    v.set(0, HOOP.rimHeight + 0.045, -HOOP.rimZ + HOOP.rimRadius + 0.03);
    this.toLocal(v);
    // `gripPoint` is where a ball would sit in the hand. Work back from the wrist.
    v.x += pose[at + PALM] * (BALL_RADIUS + 0.026) + pose[at + FINGERS] * 0.098;
    v.y += pose[at + PALM + 1] * (BALL_RADIUS + 0.026) + pose[at + FINGERS + 1] * 0.098;
    v.z += pose[at + PALM + 2] * (BALL_RADIUS + 0.026) + pose[at + FINGERS + 2] * 0.098;
    gripPoint[1].lerp(v, ramp(progress, DUNK_RELEASE, DUNK_RELEASE + 0.05));
  }

  private solve(dt: number) {
    const { body, footwork, pose } = this;
    const { player, ball } = this.ctx.state;
    footwork!.place(dt, player.position, this.heading, pose);

    // Feet are planned in the world and solved in the player's frame.
    for (const s of SIDES) {
      const foot = footwork!.feet[s];
      const local = this.localFeet[s];
      this.toLocal(local.position.copy(foot.position));
      local.position.y += 0.057;
      local.yaw = wrapAngle(foot.yaw - this.heading);
      local.pitch = foot.pitch;
      local.toePitch = foot.toePitch;
    }
    const drop = this.airborne ? 0 : body!.hipDrop(pose, this.localFeet, footwork!.planted);
    pose[HIPS + 1] -= Math.max(drop, this.drop.step(drop, dt));

    if (ball.held) nearBall.copy(this.ball);
    else this.toLocal(nearBall.copy(ball.position));
    if (ball.held) look.copy(this.action === "dribble" ? this.forward() : RIM);
    else look.copy(ball.position);
    this.toLocal(look);
    body!.solve(pose, this.gripPoint, nearBall, look, this.localFeet, dt);
    this.cloth!.update(dt, this.heading, this.toWorld);
    body!.apply();
    this.root.position.copy(player.position);
    this.root.rotation.y = this.heading;
  }

  /** Eyes up: at the rim when it is in front, otherwise where he is going. */
  private forward() {
    const { position } = this.ctx.state.player;
    const { heading } = this;
    world.set(position.x - Math.sin(heading) * 8, 1.75, position.z - Math.cos(heading) * 8);
    v.subVectors(RIM, position).setY(0).normalize();
    const facing = -(v.x * Math.sin(heading) + v.z * Math.cos(heading));
    return world.lerp(RIM, ramp(facing, 0.25, 0.75));
  }
}
