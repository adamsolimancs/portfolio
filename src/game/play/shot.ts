import { Vector3 } from "three";

import { COURT, GRAVITY, HOOP } from "@/game/core/constants";
import type { Grade } from "@/game/core/events";

/** Seconds of holding the button to reach the perfect release. */
export const CHARGE_TIME = 0.72;
/** Charge at which the ball leaves by itself. */
export const CHARGE_LIMIT = 1.38;
/** The ball has to be above the head before it can leave, however short the tap. */
export const MIN_RELEASE = 0.56;

export const RIM_CENTER = new Vector3(0, HOOP.rimHeight, -HOOP.rimZ);

/** Feet behind the line counts as three. In the corners the line runs straight. */
export const pointsFrom = (x: number, z: number): 2 | 3 => {
  const cornerEnds = -HOOP.rimZ + Math.sqrt(COURT.threeRadius ** 2 - COURT.threeCornerX ** 2);
  if (z < cornerEnds) return Math.abs(x) > COURT.threeCornerX ? 3 : 2;
  return Math.hypot(x, z + HOOP.rimZ) > COURT.threeRadius ? 3 : 2;
};

export const distanceToRim = (x: number, z: number) => Math.hypot(x, z + HOOP.rimZ);

export type Difficulty = { distance: number; /** Player speed in m/s when the shot went up. */ speed: number; streak: number };

/** Half-widths around charge 1, in charge units: inside `perfect` is pure, inside `good` can still drop. */
export const timingWindow = ({ distance, speed, streak }: Difficulty) => {
  const range = Math.min(1, Math.max(0, (distance - 1.5) / 7));
  const deep = Math.max(0, distance - 8.5) * 0.0035;
  const seconds = 0.056 - 0.022 * range - deep - 0.0022 * speed + Math.min(streak, 5) * 0.0022;
  const perfect = Math.max(0.017, seconds) / CHARGE_TIME;
  return { perfect, good: perfect * 2.6 };
};

export const gradeRelease = (charge: number, window: { perfect: number; good: number }): Grade => {
  const error = charge - 1;
  const size = Math.abs(error);
  if (size <= window.perfect) return "perfect";
  if (size <= window.good) return error < 0 ? "slightly-early" : "slightly-late";
  return error < 0 ? "early" : "late";
};

/**
 * Where the ball should come down relative to the middle of the rim. `long` is along the shot,
 * positive past the center, and `side` is across it. The physics decides whether that goes in.
 */
export const missOffset = (
  charge: number,
  window: { perfect: number; good: number },
  difficulty: Difficulty,
  random: () => number,
) => {
  const error = charge - 1;
  const size = Math.abs(error);
  const spread = (random() + random() - 1) * 2;
  if (size <= window.perfect) {
    return { long: spread * 0.018, side: (random() - 0.5) * 0.03 };
  }
  const wobble = 0.03 + 0.012 * difficulty.speed + 0.006 * difficulty.distance;
  if (size <= window.good) {
    const t = (size - window.perfect) / (window.good - window.perfect);
    // The front rim is less forgiving than the back one, so short misses start smaller.
    const long = error < 0 ? -(0.03 + 0.1 * t) : 0.08 + 0.11 * t;
    return { long, side: spread * wobble * (0.6 + t) };
  }
  const t = Math.min(1, (size - window.good) / 0.3);
  if (error < 0) return { long: -(0.32 + 0.6 * t), side: spread * wobble * (1.6 + t) };
  // Far too long would bank in off the glass, so a late release drifts off line instead.
  return { long: 0.29 + 0.1 * t, side: Math.sign(spread || 1) * (0.08 + 0.34 * t) + spread * wobble };
};

/** Launch velocity that carries the ball from `from` through `target` on a natural arc. */
export const solveLaunch = (from: Vector3, target: Vector3, out: Vector3) => {
  const dx = target.x - from.x;
  const dz = target.z - from.z;
  const flat = Math.max(0.05, Math.hypot(dx, dz));
  const rise = target.y - from.y;
  // The angle that needs the least speed, plus a little arc so the rim looks bigger to the ball.
  const cheapest = Math.PI / 4 + Math.atan2(rise, flat) / 2;
  // Never below the cheapest angle: from right under the rim nothing flatter can reach it.
  const angle = Math.max(cheapest, Math.min(1.44, Math.max(cheapest + 0.075, 0.9)));
  const slope = Math.tan(angle);
  const cos = Math.cos(angle);
  const speed = Math.sqrt((GRAVITY * flat * flat) / (2 * cos * cos * (flat * slope - rise)));
  return out.set((dx / flat) * speed * cos, speed * Math.sin(angle), (dz / flat) * speed * cos);
};

/** Velocity that takes the ball from one point to another in a fixed time. */
export const solvePass = (from: Vector3, to: Vector3, seconds: number, out: Vector3) =>
  out.set(
    (to.x - from.x) / seconds,
    (to.y - from.y) / seconds + 0.5 * GRAVITY * seconds,
    (to.z - from.z) / seconds,
  );
