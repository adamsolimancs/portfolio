import { COURT } from "@/game/core/constants";
import { createRandom } from "@/game/core/random";

/**
 * One description of the seating bowl, shared by the concrete (arena) and the people (crowd).
 *
 * Every row follows a rounded rectangle. `u` runs once around it from 0 to 8: even segments are
 * straight, odd segments are corners. `offset` is the distance outward from the innermost rail.
 *   0 side +X, 1 corner +X+Z, 2 end +Z, 3 corner −X+Z, 4 side −X, 5 corner −X−Z, 6 end −Z, 7 corner +X−Z
 */
export const BOWL = {
  halfX: COURT.halfWidth + 4.6,
  halfZ: COURT.halfLength + 6,
  radius: 4.5,
} as const;

/** The scorer's table and team benches are on the +X sideline. */
export const SCORER_X = 9.5;

export type Tier = "lower" | "upper";
export type Row = {
  tier: Tier;
  index: number;
  /** Front edge of the tread. */
  offset: number;
  depth: number;
  /** Height of the tread people's feet are on. */
  height: number;
};

const LOWER_ROWS = 22;
const UPPER_ROWS = 18;
const LOWER_DEPTH = 0.86;
const UPPER_DEPTH = 0.82;

const buildRows = (): Row[] => {
  const rows: Row[] = [];
  let height = 0.55;
  for (let i = 0; i < LOWER_ROWS; i++) {
    rows.push({ tier: "lower", index: i, offset: i * LOWER_DEPTH, depth: LOWER_DEPTH, height });
    height += 0.24 + i * 0.012;
  }
  const start = LOWER_ROWS * LOWER_DEPTH + 2.6;
  height += 2.6;
  for (let i = 0; i < UPPER_ROWS; i++) {
    rows.push({ tier: "upper", index: i, offset: start + i * UPPER_DEPTH, depth: UPPER_DEPTH, height });
    height += 0.5;
  }
  return rows;
};

export const ROWS: readonly Row[] = buildRows();

/** The gap between the tiers: suites, fascia and the LED ribbon go here. */
export const MEZZANINE = (() => {
  const last = ROWS[LOWER_ROWS - 1];
  const first = ROWS[LOWER_ROWS];
  return {
    innerOffset: last.offset + last.depth,
    outerOffset: first.offset,
    bottom: last.height,
    top: first.height,
  };
})();

export const BOWL_BACK = (() => {
  const last = ROWS[ROWS.length - 1];
  return { offset: last.offset + last.depth, height: last.height };
})();

/** Aisle positions as `u` values, constant along a tier so the stairs run straight up. */
export const AISLES: Record<Tier, readonly number[]> = {
  lower: [0, 0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.25, 4.5, 4.75, 5, 5.5, 6, 6.5, 7, 7.5],
  upper: [
    0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 3.25, 3.5, 3.75, 4, 4.25, 4.5, 4.75, 5, 5.25,
    5.5, 5.75, 6, 6.5, 7, 7.25, 7.5, 7.75,
  ],
};
export const AISLE_WIDTH = 1.15;

/** Tunnels that open into the bowl. No seats are placed in these rows. */
export const PORTAL_WIDTH = 2.6;
export const PORTALS: readonly { tier: Tier; u: number; firstRow: number; lastRow: number }[] = [
  ...[0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5].map((u) => ({ tier: "lower" as const, u, firstRow: 13, lastRow: 18 })),
  ...[0.25, 0.75, 1.5, 2.5, 3.5, 4.25, 4.75, 5.5, 6.5, 7.5].map((u) => ({
    tier: "upper" as const,
    u,
    firstRow: 3,
    lastRow: 7,
  })),
];

export type PathPoint = { x: number; z: number; /** Unit normal pointing away from the court. */ nx: number; nz: number };

const HALF_PI = Math.PI / 2;
const straightX = BOWL.halfX - BOWL.radius;
const straightZ = BOWL.halfZ - BOWL.radius;

export const pathPoint = (u: number, offset: number): PathPoint => {
  const wrapped = ((u % 8) + 8) % 8;
  const segment = Math.floor(wrapped);
  const t = wrapped - segment;
  const reach = BOWL.radius + offset;
  switch (segment) {
    case 0:
      return { x: BOWL.halfX + offset, z: straightZ * (2 * t - 1), nx: 1, nz: 0 };
    case 2:
      return { x: straightX * (1 - 2 * t), z: BOWL.halfZ + offset, nx: 0, nz: 1 };
    case 4:
      return { x: -(BOWL.halfX + offset), z: straightZ * (1 - 2 * t), nx: -1, nz: 0 };
    case 6:
      return { x: straightX * (2 * t - 1), z: -(BOWL.halfZ + offset), nx: 0, nz: -1 };
    default: {
      const angle = ((segment - 1) / 2 + t) * HALF_PI;
      const nx = Math.cos(angle);
      const nz = Math.sin(angle);
      const cx = segment === 1 || segment === 7 ? straightX : -straightX;
      const cz = segment === 1 || segment === 3 ? straightZ : -straightZ;
      return { x: cx + nx * reach, z: cz + nz * reach, nx, nz };
    }
  }
};

/** Length in meters of the piece of a row between two `u` values in the same segment. */
export const arcLength = (fromU: number, toU: number, offset: number) => {
  const segment = Math.floor(fromU);
  const share = toU - fromU;
  if (segment % 2 === 1) return share * HALF_PI * (BOWL.radius + offset);
  return share * 2 * (segment % 4 === 0 ? straightZ : straightX);
};

/** Heading (see PlayerState) that faces the court from a point on the path. */
export const headingFrom = ({ nx, nz }: { nx: number; nz: number }) => Math.atan2(nx, nz);

export type Seat = {
  x: number;
  y: number;
  z: number;
  heading: number;
  tier: Tier;
  row: number;
  /** Index of the block between two aisles, unique within a tier. Use it to chunk for culling. */
  block: number;
  /** Position around the bowl, for effects that travel such as the wave. */
  u: number;
};

const SEAT_PITCH = 0.54;

/** Every seat in the bowl, about 15,000. `y` is the floor under the person's feet. */
export const buildSeats = (): Seat[] => {
  const seats: Seat[] = [];
  for (const row of ROWS) {
    const aisles = AISLES[row.tier];
    const offset = row.offset + row.depth * 0.6;
    aisles.forEach((from, block) => {
      const to = aisles[block + 1] ?? 8;
      const length = arcLength(from, to, offset);
      const usable = length - AISLE_WIDTH;
      const count = Math.floor(usable / SEAT_PITCH);
      const margin = (length - (count - 1) * SEAT_PITCH) / 2;
      for (let i = 0; i < count; i++) {
        const u = from + ((margin + i * SEAT_PITCH) / length) * (to - from);
        const point = pathPoint(u, offset);
        const blocked = PORTALS.some((portal) => {
          if (portal.tier !== row.tier || row.index < portal.firstRow || row.index > portal.lastRow) return false;
          const center = pathPoint(portal.u, offset);
          return Math.hypot(center.x - point.x, center.z - point.z) < PORTAL_WIDTH / 2 + 0.3;
        });
        if (blocked) continue;
        seats.push({
          x: point.x,
          y: row.height,
          z: point.z,
          heading: headingFrom(point),
          tier: row.tier,
          row: row.index,
          block,
          u,
        });
      }
    });
  }
  return seats;
};

export type FloorRole = "courtside" | "bench" | "scorer" | "photographer";
export type FloorSeat = { x: number; z: number; heading: number; role: FloorRole };

/** Chairs and people at floor level. The court places the chairs, the crowd places the people. */
export const buildFloorSeats = (): FloorSeat[] => {
  const seats: FloorSeat[] = [];
  const random = createRandom(7);
  const faceMinusX = Math.PI / 2;

  for (let z = -13; z <= 13.01; z += 0.65) {
    seats.push({ x: -9.1, z, heading: -faceMinusX, role: "courtside" });
    seats.push({ x: -10.15, z: z + 0.2, heading: -faceMinusX, role: "courtside" });
    if (Math.abs(z) > 0.4) seats.push({ x: 11.3, z, heading: faceMinusX, role: "courtside" });
  }
  for (let i = 0; i < 7; i++) {
    seats.push({ x: SCORER_X + 0.75, z: -3.6 + i * 1.2, heading: faceMinusX, role: "scorer" });
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 11; i++) {
      seats.push({ x: SCORER_X + 0.1, z: side * (5.7 + i * 0.7), heading: faceMinusX, role: "bench" });
    }
    for (const end of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        const x = side * (2.5 + i * 0.62);
        const heading = end < 0 ? Math.PI : 0;
        seats.push({ x, z: end * 17.1, heading, role: "courtside" });
        seats.push({ x: x + 0.2, z: end * 18.2, heading, role: "courtside" });
      }
      for (let i = 0; i < 4; i++) {
        const x = side * (2.6 + i * 1.15 + random() * 0.3);
        seats.push({ x, z: end * 15.75, heading: end < 0 ? Math.PI : 0, role: "photographer" });
      }
    }
  }
  return seats;
};
