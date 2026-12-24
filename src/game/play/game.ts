import { Vector3 } from "three";

import { BALL_RADIUS, COURT, HOOP } from "@/game/core/constants";
import type { GameEvents, Grade } from "@/game/core/events";
import { DUNK_RELEASE, type FrameState, type Mode, type PlayerAction } from "@/game/core/types";
import type { Controls } from "@/game/play/input";
import { BallPhysics } from "@/game/play/physics";
import {
  CHARGE_LIMIT,
  CHARGE_TIME,
  MIN_RELEASE,
  RIM_CENTER,
  distanceToRim,
  gradeRelease,
  missOffset,
  pointsFrom,
  solveLaunch,
  solvePass,
  timingWindow,
} from "@/game/play/shot";

/** Down 20 with a minute left. Seven threes wins it by one. */
export const COMEBACK = { home: 86, away: 106, seconds: 60, overtime: 15 } as const;
/** The camera flies in while the clock waits. */
export const INTRO_SECONDS = 2.4;

const RUN_SPEED = 4.4;
const SPRINT_SPEED = 6.6;
const ACCELERATION = 26;
const BACKPEDAL = 0.75;

const TAKEOFF = 0.45;
const JUMP_HEIGHT = 0.55;
const RISE_TIME = (1 - TAKEOFF) * CHARGE_TIME;
const JUMP_GRAVITY = (2 * JUMP_HEIGHT) / RISE_TIME ** 2;
const JUMP_SPEED = JUMP_GRAVITY * RISE_TIME;

const DUNK_RANGE = 4.9;
const DUNK_MIN = 1.3;
const DUNK_SPEED = 2.4;
/** Where the feet are when the ball goes through the rim. */
const DUNK_FEET = { height: 1.05, gap: 0.45 };

const CATCH_RADIUS = 1.15;
const CHEST = 1.25;
const CATCH_BLEND = 0.16;

const HOME = new Vector3(0, 0, -HOOP.rimZ + 8.1);

const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

export type ShotReport = { grade: Grade; distance: number; points: 2 | 3; id: number };

/**
 * The rules, the player's body in space and the ball's owner. Poses belong to the player rig and
 * flight belongs to BallPhysics.
 */
export class Game {
  readonly physics: BallPhysics;
  /** Timing window of the shot being charged, for the meter. */
  window = { perfect: 0.05, good: 0.13 };
  lastShot: ShotReport | null = null;
  /** Below 1 while a last-second shot hangs in the air. */
  timeScale = 1;

  private readonly state: FrameState;
  private readonly events: GameEvents;
  private readonly controls: Controls;
  private readonly random = Math.random;

  private excitement = 0;
  private hasLed = false;
  private lastTick = 11;
  private hornSounded = false;
  private clockWait = 0;
  private consumedPress = 0;

  private airborne = false;
  private jumpTime = 0;
  private pendingRelease: number | null = null;
  private shotPoints: 2 | 3 = 2;
  private shotDistance = 0;
  private dunking = false;
  private dunkSeconds = 1;
  private readonly dunkFrom = new Vector3();
  private readonly dunkTo = new Vector3();

  /** Seconds since the last shot was decided, or -1 while there is nothing to fetch. */
  private looseFor = -1;
  private passLeft = -1;
  private catchTime = CATCH_BLEND;
  private readonly catchFrom = new Vector3();

  private readonly forward = new Vector3();
  private readonly wish = new Vector3();
  private readonly target = new Vector3();
  private readonly velocity = new Vector3();
  private readonly spin = new Vector3();

  constructor(state: FrameState, events: GameEvents, controls: Controls) {
    this.state = state;
    this.events = events;
    this.controls = controls;
    this.physics = new BallPhysics(state.ball, events);
    this.goHome();
  }

  start(mode: Mode) {
    const { state } = this;
    state.phase = "playing";
    state.mode = mode;
    state.home = mode === "comeback" ? COMEBACK.home : 0;
    state.away = mode === "comeback" ? COMEBACK.away : 0;
    state.clock = mode === "comeback" ? COMEBACK.seconds : Infinity;
    state.overtime = false;
    state.streak = state.makes = state.attempts = 0;
    this.excitement = 0;
    this.hasLed = false;
    this.lastTick = 11;
    this.hornSounded = false;
    this.clockWait = INTRO_SECONDS;
    this.timeScale = 1;
    this.lastShot = null;
    this.consumedPress = this.controls.shootPressedAt;
    this.goHome();
    this.events.emit("game:start", { mode });
  }

  showMenu() {
    this.state.phase = "menu";
    this.state.clock = Infinity;
    this.timeScale = 1;
    this.goHome();
  }

  /** `now` is the frame's timestamp in ms, on the same clock as input events. */
  update(dt: number, now: number) {
    const { state } = this;
    const { player } = state;
    player.actionTime += dt;

    if (state.phase === "playing") this.runClock(dt);
    const inControl = state.phase === "playing" && !this.hornSounded;
    this.steer(dt, inControl);
    if (inControl) this.handleShooting(dt, now);
    else if (player.action === "charge") this.setAction("dribble");
    if (player.action === "dunk") this.flyToRim(dt);
    this.jump(dt);
    if (player.action === "follow" && !this.airborne && player.actionTime > 0.75) this.setAction("free");

    if (this.passLeft >= 0) this.flyPass(dt);
    else this.physics.update(dt);
    this.judgeShot();
    this.recoverBall(dt);
    this.updateHype(dt);
  }

  /** Called once the rig has posed: puts a held ball in the hands. */
  carryBall(anchor: Vector3, dt: number) {
    const { ball } = this.state;
    if (!ball.held) return;
    this.catchTime += dt;
    const t = Math.min(1, this.catchTime / CATCH_BLEND);
    ball.position.lerpVectors(this.catchFrom, anchor, t * t * (3 - 2 * t));
    if (this.pendingRelease !== null && this.state.player.charge >= MIN_RELEASE) this.release(this.pendingRelease);
  }

  private setAction(action: PlayerAction) {
    this.state.player.action = action;
    this.state.player.actionTime = 0;
  }

  private goHome() {
    const { player, ball } = this.state;
    player.position.copy(HOME);
    player.velocity.set(0, 0, 0);
    player.heading = 0;
    player.charge = 0;
    player.progress = 0;
    this.airborne = false;
    this.dunking = false;
    this.pendingRelease = null;
    this.looseFor = -1;
    this.passLeft = -1;
    this.catchTime = CATCH_BLEND;
    ball.held = true;
    this.setAction("dribble");
  }

  private runClock(dt: number) {
    const { state } = this;
    if (state.clock === Infinity) return;
    if (this.clockWait > 0) {
      this.clockWait -= dt;
      return;
    }
    state.clock = Math.max(0, state.clock - dt);
    const seconds = Math.ceil(state.clock);
    if (seconds < this.lastTick && seconds > 0 && seconds <= 10) this.events.emit("clock:tick", { seconds });
    this.lastTick = Math.min(seconds, 11);
    if (state.clock > 0) return;

    const inAir = this.physics.shot.live || this.dunking;
    if (!this.hornSounded) {
      this.hornSounded = true;
      this.events.emit("clock:zero", { shotInAir: inAir });
    }
    this.timeScale = inAir ? 0.45 : 1;
    if (!inAir) this.finish();
  }

  private finish() {
    const { state } = this;
    if (state.home === state.away) {
      state.overtime = true;
      state.clock = COMEBACK.overtime;
      this.hornSounded = false;
      this.lastTick = 11;
      this.events.emit("game:overtime", { seconds: COMEBACK.overtime });
      return;
    }
    const won = state.home > state.away;
    state.phase = "over";
    if (won) {
      this.excitement = 1;
      if (state.ball.held) this.physics.launch(this.velocity.set(0.8, 8, -0.6), this.spin.set(-8, 0, 0), false);
      this.setAction("celebrate");
    }
    this.events.emit("game:buzzer", { won, home: state.home, away: state.away });
  }

  private steer(dt: number, inControl: boolean) {
    const { player } = this.state;
    const { x, y, sprint } = this.controls;
    const planted = player.action === "charge" || player.action === "dunk" || this.airborne;

    // Move relative to a camera that always looks at the basket. The aim point sits behind the
    // rim so directions stay steady when the player is right under it.
    this.forward.set(-player.position.x, 0, -(HOOP.rimZ + 2.5) - player.position.z).normalize();
    this.wish.set(0, 0, 0);
    if (inControl && !planted) {
      this.wish.set(this.forward.x * y - this.forward.z * x, 0, this.forward.z * y + this.forward.x * x);
    }
    const asked = this.wish.length();
    player.sprinting = sprint && asked > 0.5;
    const towardBasket = asked > 0.01 ? this.wish.dot(this.forward) / asked : 1;
    let speed = player.sprinting ? SPRINT_SPEED : RUN_SPEED;
    if (towardBasket < -0.4 && !player.sprinting) speed *= BACKPEDAL;
    this.wish.multiplyScalar(speed);

    if (player.action !== "dunk") {
      const rate = planted ? 3.2 : ACCELERATION;
      const dx = this.wish.x - player.velocity.x;
      const dz = this.wish.z - player.velocity.z;
      const gap = Math.hypot(dx, dz);
      if (gap > 1e-4) {
        const change = Math.min(1, ((planted ? gap * rate : rate) * dt) / gap);
        player.velocity.x += dx * change;
        player.velocity.z += dz * change;
      }
      player.position.x += player.velocity.x * dt;
      player.position.z += player.velocity.z * dt;
      const limitX = COURT.halfWidth + 0.35;
      const limitZ = COURT.halfLength + 0.2;
      if (Math.abs(player.position.x) > limitX) {
        player.position.x = Math.sign(player.position.x) * limitX;
        player.velocity.x = 0;
      }
      if (Math.abs(player.position.z) > limitZ) {
        player.position.z = Math.sign(player.position.z) * limitZ;
        player.velocity.z = 0;
      }
    }

    const moving = Math.hypot(player.velocity.x, player.velocity.z);
    let facing = Math.atan2(player.position.x, player.position.z + HOOP.rimZ);
    let turn = 9;
    if (player.action === "charge" || player.action === "follow") turn = 16;
    else if (moving > 0.8 && (player.sprinting || towardBasket > 0.2)) {
      facing = Math.atan2(-player.velocity.x, -player.velocity.z);
      turn = 12;
    }
    if (distanceToRim(player.position.x, player.position.z) > 0.6 || moving > 0.8) {
      player.heading = wrap(player.heading + wrap(facing - player.heading) * damp(turn, dt));
    }
  }

  private handleShooting(dt: number, now: number) {
    const { player, ball } = this.state;
    const { controls } = this;

    if (player.action === "dribble" && ball.held && controls.shootPressedAt > this.consumedPress) {
      this.consumedPress = controls.shootPressedAt;
      if (this.canDunk()) return this.startDunk();
      player.charge = Math.min(0.06, Math.max(0, now - controls.shootPressedAt) / 1000) / CHARGE_TIME;
      this.pendingRelease = null;
      this.jumpTime = 0;
      this.setAction("charge");
      this.window = timingWindow(this.difficulty());
    }
    if (player.action !== "charge") return;

    player.charge += dt / CHARGE_TIME;
    if (this.pendingRelease === null) {
      const released = !controls.shooting || controls.shootPressedAt > this.consumedPress;
      if (released) {
        const late = Math.max(0, now - controls.shootReleasedAt) / 1000;
        this.pendingRelease = player.charge - Math.min(late, dt) / CHARGE_TIME;
      } else if (player.charge >= CHARGE_LIMIT) {
        this.pendingRelease = player.charge;
      }
    }
  }

  private difficulty() {
    const { player, streak } = this.state;
    return {
      distance: distanceToRim(player.position.x, player.position.z),
      speed: Math.hypot(player.velocity.x, player.velocity.z),
      streak,
    };
  }

  private release(charge: number) {
    const { player, ball } = this.state;
    const difficulty = this.difficulty();
    const { long, side } = missOffset(charge, this.window, difficulty, this.random);
    this.forward.set(RIM_CENTER.x - ball.position.x, 0, RIM_CENTER.z - ball.position.z).normalize();
    this.target.copy(RIM_CENTER).addScaledVector(this.forward, long);
    this.target.x -= this.forward.z * side;
    this.target.z += this.forward.x * side;
    solveLaunch(ball.position, this.target, this.velocity);
    // Backspin: the top of the ball turns toward the shooter.
    this.spin.set(-this.forward.z, 0, this.forward.x).multiplyScalar(-13);

    const { x, z } = player.position;
    this.shotPoints = pointsFrom(x, z);
    this.shotDistance = distanceToRim(x, z);
    this.pendingRelease = null;
    this.physics.launch(this.velocity, this.spin, true);
    this.looseFor = -1;
    this.state.attempts++;
    this.setAction("follow");
    const grade = gradeRelease(charge, this.window);
    this.lastShot = { grade, distance: this.shotDistance, points: this.shotPoints, id: this.state.attempts };
    this.events.emit("shot:release", {
      grade,
      distance: this.shotDistance,
      points: this.shotPoints,
      position: ball.position,
    });
  }

  private jump(dt: number) {
    const { player } = this.state;
    if (player.action === "dunk") return;
    if (player.action === "charge" && !this.airborne && player.charge >= TAKEOFF) {
      this.airborne = true;
      this.jumpTime = (player.charge - TAKEOFF) * CHARGE_TIME;
    } else if (this.airborne) {
      this.jumpTime += dt;
    }
    if (!this.airborne) return;
    player.position.y = Math.max(0, JUMP_SPEED * this.jumpTime - 0.5 * JUMP_GRAVITY * this.jumpTime ** 2);
    if (this.jumpTime > 0.1 && player.position.y === 0 && player.action !== "charge") this.airborne = false;
  }

  private canDunk() {
    const { position, velocity } = this.state.player;
    const distance = distanceToRim(position.x, position.z);
    if (distance > DUNK_RANGE || distance < DUNK_MIN || position.z < -HOOP.rimZ + 0.3) return false;
    const closing = -(velocity.x * position.x + velocity.z * (position.z + HOOP.rimZ)) / distance;
    return closing > DUNK_SPEED;
  }

  private startDunk() {
    const { player } = this.state;
    this.dunking = true;
    this.dunkFrom.copy(player.position);
    this.dunkTo.set(player.position.x, 0, player.position.z + HOOP.rimZ).setLength(DUNK_FEET.gap);
    this.dunkTo.z -= HOOP.rimZ;
    this.dunkSeconds = 0.8 + Math.min(0.35, this.dunkFrom.distanceTo(this.dunkTo) * 0.08);
    player.progress = 0;
    this.shotPoints = 2;
    this.shotDistance = distanceToRim(player.position.x, player.position.z);
    this.setAction("dunk");
  }

  private flyToRim(dt: number) {
    const { player, ball } = this.state;
    const before = player.progress;
    player.progress = Math.min(1, before + dt / this.dunkSeconds);
    const p = player.progress;

    const travel = Math.min(1, p / DUNK_RELEASE);
    player.position.lerpVectors(this.dunkFrom, this.dunkTo, travel * (1.35 - 0.35 * travel));
    const lift = 0.2;
    if (p < DUNK_RELEASE) {
      const t = Math.max(0, (p - lift) / (DUNK_RELEASE - lift));
      player.position.y = DUNK_FEET.height * Math.sin((t * Math.PI) / 2);
    } else {
      // Hang on the rim for a beat, then drop.
      const t = Math.max(0, (p - 0.76) / 0.24);
      player.position.y = DUNK_FEET.height * (1 - t * t);
    }
    player.heading += wrap(Math.atan2(player.position.x, player.position.z + HOOP.rimZ) - player.heading) * damp(14, dt);

    if (before < DUNK_RELEASE && p >= DUNK_RELEASE) {
      ball.position.set(0, HOOP.rimHeight + BALL_RADIUS + 0.02, -HOOP.rimZ);
      this.velocity.set(0, -6.5, 0);
      this.spin.set(-6, 0, 0);
      this.physics.launch(this.velocity, this.spin, true);
      this.looseFor = -1;
      this.state.attempts++;
      this.lastShot = null;
      this.events.emit("shot:release", {
        grade: "perfect",
        distance: this.shotDistance,
        points: 2,
        position: ball.position,
      });
    }
    if (p >= 1) {
      this.dunking = false;
      player.position.y = 0;
      player.velocity.set(0, 0, 0);
      if (ball.held) this.setAction("dribble");
      else this.setAction("free");
    }
  }

  private judgeShot() {
    const { state } = this;
    const { shot } = this.physics;
    if (shot.made) {
      shot.made = false;
      const before = state.home;
      state.home += this.shotPoints;
      state.makes++;
      state.streak++;
      const takesLead =
        state.mode === "comeback" && !this.hasLed && before <= state.away && state.home > state.away;
      if (takesLead) this.hasLed = true;
      const clean = !shot.touchedRim && !shot.touchedBoard;
      this.excitement = Math.min(
        1,
        this.excitement + 0.3 + (this.shotPoints === 3 ? 0.15 : 0) + (takesLead ? 0.5 : 0) + state.streak * 0.04,
      );
      this.looseFor = 0;
      this.events.emit("shot:made", {
        points: this.shotPoints,
        clean,
        dunk: this.dunking,
        distance: this.shotDistance,
        streak: state.streak,
        takesLead,
        buzzerBeater: this.hornSounded,
      });
    } else if (shot.missed) {
      shot.missed = false;
      const streakLost = state.streak;
      state.streak = 0;
      this.excitement *= 0.4;
      this.looseFor = 0;
      this.events.emit("shot:missed", {
        distance: this.shotDistance,
        points: this.shotPoints,
        airball: !shot.touchedRim && !shot.touchedBoard,
        streakLost,
      });
    }
  }

  /** Grab the ball if it is close. Otherwise it is passed back so nobody has to chase it. */
  private recoverBall(dt: number) {
    if (this.state.phase !== "playing" || this.looseFor < 0 || this.passLeft >= 0) return;
    this.looseFor += dt;
    const { player, ball } = this.state;
    const ready = !this.airborne && player.action !== "dunk" && player.actionTime > 0.15;
    const flat = Math.hypot(ball.position.x - player.position.x, ball.position.z - player.position.z);
    if (ready && flat < CATCH_RADIUS && ball.position.y < 2.6) return this.catchBall();

    const settled = this.physics.floorHits > 0 ? 0.3 : 1.7;
    if (this.looseFor > settled && player.action !== "dunk") {
      this.passLeft = 0.5 + Math.min(0.5, flat * 0.03);
      ball.spin.set(0, 0, 0);
    }
  }

  private flyPass(dt: number) {
    const { player, ball } = this.state;
    // Aim again every frame, so the pass finds a player who keeps moving.
    this.target.set(player.position.x, player.position.y + CHEST, player.position.z);
    this.velocity.subVectors(this.target, ball.position).setY(0).normalize();
    this.target.addScaledVector(this.velocity, -0.35);
    const left = Math.max(this.passLeft, dt);
    solvePass(ball.position, this.target, left, ball.velocity);
    ball.spin.set(ball.velocity.z, 0, -ball.velocity.x).multiplyScalar(-1.2);
    ball.position.addScaledVector(ball.velocity, dt);
    ball.position.y = Math.max(BALL_RADIUS, ball.position.y - 0.5 * 9.81 * dt * dt);
    this.passLeft -= dt;
    if (this.passLeft <= 0) this.catchBall();
  }

  private catchBall() {
    const { player, ball } = this.state;
    this.passLeft = -1;
    this.looseFor = -1;
    this.catchFrom.copy(ball.position);
    this.catchTime = 0;
    ball.held = true;
    ball.velocity.set(0, 0, 0);
    if (player.action !== "dunk") this.setAction("dribble");
    // A press made before the catch should not fire a shot the player did not see coming.
    if (!this.controls.shooting) this.consumedPress = this.controls.shootPressedAt;
    this.events.emit("ball:caught", { position: ball.position });
  }

  private updateHype(dt: number) {
    const { state } = this;
    this.excitement *= Math.exp(-dt / (state.phase === "over" ? 30 : 5));
    let level = 0.2;
    if (state.phase === "playing") {
      level = 0.32 + 0.07 * Math.min(state.streak, 5);
      if (state.mode === "comeback") {
        const gap = Math.abs(state.home - state.away);
        if (gap <= 6) level += 0.15;
        if (state.clock < 12) level += 0.15;
      }
    }
    level = Math.min(1, level + this.excitement * 0.7);
    state.hype += (level - state.hype) * damp(level > state.hype ? 7 : 0.8, dt);
  }
}
