import { BALL_RADIUS, GRAVITY, HOOP } from "@/game/core/constants";

export const HOOKS = 12;
/** Rows of knots below the hooks. */
const ROWS = 7;

const STEP = 1 / 480;
const ITERATIONS = 5;
export const CORD_RADIUS = 0.0034;

/** Radius of the hanging net at each row, from the hooks down. The waist is narrower than a ball. */
const RADII = [0.229, 0.21, 0.183, 0.156, 0.134, 0.118, 0.11, 0.113];
/** Share of the net's length taken by each row of diamonds. They get shorter toward the bottom. */
const DROPS = [0.17, 0.165, 0.155, 0.145, 0.13, 0.12, 0.115];
const TOP = -HOOP.rimTube - 0.008;

/** How much of its stretch a cord wins back per pass. Below 1 it gives a little, then snaps back. */
const TENSION = 0.55;
/** Cords buckle easily, but thick braid is not a thread. */
const STIFFNESS = 0.012;
/** Pull toward the resting shape, per second squared. Stands in for the stiffness of the knots. */
const SHAPE = 150;
const DRAG = 2.6;
/** Share of the ball's sliding motion that a cord picks up per step while they touch. */
const GRIP = 0.24;
/** Share of the speed difference between joined nodes that is lost per step, so the net moves as one cloth. */
const FRICTION = 0.014;
const TOUCH = BALL_RADIUS + CORD_RADIUS;
/** Speed limit for a node. Only reached if the ball is teleported into the net. */
const MAX_MOVE = 14 * STEP;

type Cord = { from: number; to: number; length: number };

const buildLayout = () => {
  const rest: number[] = [];
  const cords: Cord[] = [];
  const knot = (row: number, i: number) => row * HOOKS + ((i + HOOKS) % HOOKS);

  let y = TOP;
  for (let row = 0; row <= ROWS; row++) {
    for (let i = 0; i < HOOKS; i++) {
      const angle = ((i + (row % 2) / 2) / HOOKS) * Math.PI * 2;
      rest.push(Math.sin(angle) * RADII[row], y, Math.cos(angle) * RADII[row]);
    }
    y -= (DROPS[row] ?? 0) * (HOOP.netLength + TOP);
  }

  const link = (from: number, to: number) => {
    const length = Math.hypot(...[0, 1, 2].map((axis) => rest[from * 3 + axis] - rest[to * 3 + axis]));
    cords.push({ from, to, length });
  };
  // Every knot drops two cords. Each has a node in the middle so it can bend around the ball.
  for (let row = 0; row < ROWS; row++) {
    for (let i = 0; i < HOOKS; i++) {
      for (const side of row % 2 ? [0, 1] : [-1, 0]) {
        const from = knot(row, i);
        const to = knot(row + 1, i + side);
        const middle = rest.length / 3;
        for (let axis = 0; axis < 3; axis++) rest.push((rest[from * 3 + axis] + rest[to * 3 + axis]) / 2);
        link(from, middle);
        link(middle, to);
      }
    }
  }
  return { rest: new Float32Array(rest), cords };
};

export type NetSimulation = {
  /** Node positions relative to the center of the rim, three numbers each. */
  positions: Float32Array;
  /** Pairs of node indices, one pair per piece of cord. */
  segments: Uint16Array;
  /** Nodes below this index are knots. The rest are cord middles. */
  knots: number;
  awake: boolean;
  /** Moves the hooks. Positions are relative to the center of the rim at rest. */
  setHook: (index: number, x: number, y: number, z: number) => void;
  hookRest: (index: number) => [number, number, number];
  /** Ball center relative to the rim. Call every frame, even when the ball is far away. */
  update: (dt: number, x: number, y: number, z: number) => void;
};

/** A net that has come to rest. Every net ends up the same, so only the first one has to swing. */
let hanging: { positions: Float32Array; previous: Float32Array } | null = null;

/**
 * Cloth simulation of one net: verlet points joined by cords that resist stretching but fold
 * freely. The ball pushes the cords aside and drags them along, and the recoil is the swish.
 */
export const createNetSimulation = (): NetSimulation => {
  const { rest, cords } = buildLayout();
  const count = rest.length / 3;
  const positions = rest.slice();
  const previous = rest.slice();
  const segments = new Uint16Array(cords.flatMap(({ from, to }) => [from, to]));
  const lengths = new Float32Array(cords.map((cord) => cord.length));

  const ball = { x: 0, y: 10, z: 0 };
  let leftover = 0;
  let calm = 0;

  const integrate = () => {
    const keep = 1 - DRAG * STEP;
    const pull = SHAPE * STEP * STEP;
    const fall = GRAVITY * STEP * STEP;
    for (let i = HOOKS * 3; i < count * 3; i++) {
      const now = positions[i];
      let move = (now - previous[i]) * keep;
      move = Math.max(-MAX_MOVE, Math.min(MAX_MOVE, move));
      previous[i] = now;
      positions[i] = now + move + (rest[i] - now) * pull - (i % 3 === 1 ? fall : 0);
    }
  };

  const satisfyCords = () => {
    for (let c = 0; c < lengths.length; c++) {
      const a = segments[c * 2] * 3;
      const b = segments[c * 2 + 1] * 3;
      const dx = positions[b] - positions[a];
      const dy = positions[b + 1] - positions[a + 1];
      const dz = positions[b + 2] - positions[a + 2];
      const length = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      const error = length - lengths[c];
      const fix = (error / length) * (error > 0 ? TENSION : STIFFNESS);
      // Hooks are fixed to the rim, so the other end takes the whole correction.
      const shareA = a < HOOKS * 3 ? 0 : 0.5;
      const shareB = 1 - shareA;
      positions[a] += dx * fix * shareA;
      positions[a + 1] += dy * fix * shareA;
      positions[a + 2] += dz * fix * shareA;
      positions[b] -= dx * fix * shareB;
      positions[b + 1] -= dy * fix * shareB;
      positions[b + 2] -= dz * fix * shareB;
    }
  };

  const calmNeighbors = () => {
    for (let c = 0; c < lengths.length; c++) {
      const a = segments[c * 2] * 3;
      const b = segments[c * 2 + 1] * 3;
      for (let axis = 0; axis < 3; axis++) {
        const difference = positions[b + axis] - previous[b + axis] - positions[a + axis] + previous[a + axis];
        if (a >= HOOKS * 3) previous[a + axis] -= difference * FRICTION;
        previous[b + axis] += difference * FRICTION;
      }
    }
  };

  const pushOut = (bx: number, by: number, bz: number) => {
    for (let i = HOOKS * 3; i < count * 3; i += 3) {
      const dx = positions[i] - bx;
      const dy = positions[i + 1] - by;
      const dz = positions[i + 2] - bz;
      const squared = dx * dx + dy * dy + dz * dz;
      if (squared >= TOUCH * TOUCH || squared < 1e-9) continue;
      const push = TOUCH / Math.sqrt(squared) - 1;
      positions[i] += dx * push;
      positions[i + 1] += dy * push;
      positions[i + 2] += dz * push;
    }
  };

  /** Drags touching cords along with the ball. `mx..mz` is how far it moved this step. */
  const grip = (bx: number, by: number, bz: number, mx: number, my: number, mz: number) => {
    const near = (TOUCH + 0.0015) ** 2;
    for (let i = HOOKS * 3; i < count * 3; i += 3) {
      const dx = positions[i] - bx;
      const dy = positions[i + 1] - by;
      const dz = positions[i + 2] - bz;
      const squared = dx * dx + dy * dy + dz * dz;
      if (squared > near) continue;
      const slipX = mx - (positions[i] - previous[i]);
      const slipY = my - (positions[i + 1] - previous[i + 1]);
      const slipZ = mz - (positions[i + 2] - previous[i + 2]);
      // Only the part along the surface: the rest is handled by pushing out.
      const into = (slipX * dx + slipY * dy + slipZ * dz) / squared;
      previous[i] -= (slipX - dx * into) * GRIP;
      previous[i + 1] -= (slipY - dy * into) * GRIP;
      previous[i + 2] -= (slipZ - dz * into) * GRIP;
    }
  };

  const isMoving = () => {
    for (let i = HOOKS * 3; i < count * 3; i++) {
      if (Math.abs(positions[i] - previous[i]) > 0.012 * STEP) return true;
    }
    return false;
  };

  const net: NetSimulation = {
    positions,
    segments,
    knots: (ROWS + 1) * HOOKS,
    awake: true,
    setHook(index, x, y, z) {
      const i = index * 3;
      positions[i] = previous[i] = x;
      positions[i + 1] = previous[i + 1] = y;
      positions[i + 2] = previous[i + 2] = z;
    },
    hookRest: (index) => [rest[index * 3], rest[index * 3 + 1], rest[index * 3 + 2]],
    update(dt, x, y, z) {
      const jumped = Math.abs(x - ball.x) + Math.abs(y - ball.y) + Math.abs(z - ball.z) > 1.5;
      const near = Math.hypot(x, z) < 0.6 && y < 0.5 && y > -0.9;
      if (near) net.awake = true;
      if (!net.awake || jumped) {
        ball.x = x;
        ball.y = y;
        ball.z = z;
        if (!net.awake) return;
      }

      leftover = Math.min(leftover + dt, 0.05);
      const steps = Math.floor(leftover / STEP);
      leftover -= steps * STEP;
      if (steps === 0) return;
      const mx = (x - ball.x) / steps;
      const my = (y - ball.y) / steps;
      const mz = (z - ball.z) / steps;
      for (let step = 0; step < steps; step++) {
        ball.x += mx;
        ball.y += my;
        ball.z += mz;
        calmNeighbors();
        integrate();
        for (let pass = 0; pass < ITERATIONS; pass++) {
          satisfyCords();
          if (near) pushOut(ball.x, ball.y, ball.z);
        }
        if (near) grip(ball.x, ball.y, ball.z, mx, my, mz);
      }

      calm = near || isMoving() ? 0 : calm + dt;
      if (calm > 0.6) {
        net.awake = false;
        calm = 0;
      }
    },
  };

  // Let it hang before anyone sees it, so the first frame is already still.
  if (hanging) {
    positions.set(hanging.positions);
    previous.set(hanging.previous);
    net.awake = false;
  } else {
    for (let i = 0; i < 240; i++) net.update(1 / 120, 0, 10, 0);
    hanging = { positions: positions.slice(), previous: previous.slice() };
  }
  return net;
};
