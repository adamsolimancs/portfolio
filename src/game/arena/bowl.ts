import { BufferAttribute, BufferGeometry, Color, ShaderMaterial } from "three";

import { SurfaceBuilder, HAZE, type Point, type SharedUniforms } from "@/game/arena/surface";
import {
  AISLES,
  AISLE_WIDTH,
  arcLength,
  BOWL_BACK,
  pathPoint,
  PORTALS,
  PORTAL_WIDTH,
  ROWS,
  type Row,
} from "@/game/core/seating";

export const PALETTE = {
  concrete: new Color(0x4a4650),
  riser: new Color(0x2f2c35),
  /** Aisle stairs at the Garden are pale oak against black seats. */
  stair: new Color(0xc79a6c),
  /** The tan plaster of the ceiling, the fascias and the bridges. */
  tan: new Color(0xc79f60),
  tanDark: new Color(0x7f5a36),
  dark: new Color(0x17161c),
  black: new Color(0x08080a),
  steel: new Color(0x8d929c),
  navy: new Color(0x0a1a38),
};

const GLOW = {
  step: new Color(1, 0.62, 0.3).multiplyScalar(0.24),
  tunnel: new Color(1, 0.46, 0.13).multiplyScalar(0.6),
  tunnelLow: new Color(1, 0.46, 0.16).multiplyScalar(0.12),
  strip: new Color(1, 0.8, 0.55).multiplyScalar(2.2),
  exit: new Color(1, 0.06, 0.03).multiplyScalar(1.5),
};

type Span = [from: number, to: number];

/** `u` values from one point to another, dense enough for the curve and the baked light. */
export const samplePath = (from: number, to: number) => {
  const points = [from];
  for (let segment = Math.floor(from); segment < to; segment++) {
    const steps = segment % 2 === 1 ? 14 : segment % 4 === 0 ? 8 : 5;
    for (let i = 0; i <= steps; i++) {
      const u = segment + i / steps;
      if (u > points[points.length - 1] + 1e-4 && u < to - 1e-4) points.push(u);
    }
  }
  points.push(to);
  return points;
};

export const at = (u: number, offset: number, y: number): Point => {
  const { x, z } = pathPoint(u, offset);
  return [x, y, z];
};

/** Half a width in meters, expressed as a share of `u` at this distance from the court. */
const halfSpan = (u: number, offset: number, width: number) => {
  const segment = Math.floor(u - 1e-6);
  return width / 2 / arcLength(segment, segment + 1, offset);
};

const portalsIn = (row: Row) =>
  PORTALS.filter((portal) => portal.tier === row.tier && row.index >= portal.firstRow && row.index <= portal.lastRow);

/** The parts of a row that are not cut away by a tunnel. */
const openSpans = (row: Row): Span[] => {
  const cuts = portalsIn(row)
    .map((portal): Span => {
      const half = halfSpan(portal.u, row.offset + row.depth / 2, PORTAL_WIDTH);
      return [portal.u - half, portal.u + half];
    })
    .sort((a, b) => a[0] - b[0]);
  const spans: Span[] = [];
  let from = 0;
  for (const [start, end] of cuts) {
    spans.push([from, start]);
    from = end;
  }
  spans.push([from, 8]);
  return spans;
};

/** Pulls a profile of [offset, height] points around part of the bowl. Rising steps face the court. */
export const sweep = (
  builder: SurfaceBuilder,
  profile: readonly (readonly [offset: number, y: number])[],
  albedo: Color,
  [from, to]: Span = [0, 8],
  light = 1,
) => {
  const columns = samplePath(from, to);
  for (let i = 1; i < columns.length; i++) {
    for (let j = 1; j < profile.length; j++) {
      const [offsetA, yA] = profile[j - 1];
      const [offsetB, yB] = profile[j];
      builder.quad(
        at(columns[i - 1], offsetA, yA),
        at(columns[i], offsetA, yA),
        at(columns[i], offsetB, yB),
        at(columns[i - 1], offsetB, yB),
        albedo,
        light,
      );
    }
  }
};

const addTreads = (builder: SurfaceBuilder) => {
  ROWS.forEach((row, i) => {
    const below = ROWS[i - 1];
    const floor = below?.tier === row.tier ? below.height : row.tier === "upper" ? row.height : 0;
    for (const span of openSpans(row)) {
      if (row.height > floor) sweep(builder, [[row.offset, floor], [row.offset, row.height]], PALETTE.riser, span);
      sweep(builder, [[row.offset, row.height], [row.offset + row.depth, row.height]], PALETTE.concrete, span);
    }
  });
};

const addAisles = (builder: SurfaceBuilder) => {
  const half = AISLE_WIDTH / 2;
  ROWS.forEach((row, i) => {
    const next = ROWS[i + 1]?.tier === row.tier ? ROWS[i + 1] : null;
    const cut = portalsIn(row);
    for (const u of AISLES[row.tier]) {
      if (cut.some((portal) => portal.u === u)) continue;
      const { nx, nz } = pathPoint(u, 0);
      const place = (offset: number, y: number, side: number): Point => {
        const { x, z } = pathPoint(u, offset);
        return [x - nz * side * half, y, z + nx * side * half];
      };
      const step = (from: number, to: number, bottom: number, top: number) => {
        builder.quad(place(from, bottom, -1), place(from, bottom, 1), place(from, top, 1), place(from, top, -1), PALETTE.stair, 0.55);
        builder.quad(place(from, top, -1), place(from, top, 1), place(to, top, 1), place(to, top, -1), PALETTE.stair, 1.5);
        // A thin lit nosing on every step, like the real aisles during a game.
        builder.glow(
          place(from - 0.006, top - 0.045, -0.92),
          place(from - 0.006, top - 0.045, 0.92),
          place(from - 0.006, top - 0.01, 0.92),
          place(from - 0.006, top - 0.01, -0.92),
          GLOW.step,
        );
      };
      const surface = row.height + 0.012;
      const middle = row.offset + row.depth * 0.5;
      // Right above a tunnel the lintel is the front of the first step.
      const overTunnel = PORTALS.some((portal) => portal.tier === row.tier && portal.u === u && portal.lastRow + 1 === row.index);
      if (!overTunnel) step(row.offset - 0.004, middle, row.height - 0.12, surface);
      if (next) step(middle, row.offset + row.depth, surface, surface + (next.height - row.height) / 2);
    }
  });
};

/** A cut through the rows with a lit doorway at the back, side walls and a rail around the top. */
const addPortals = (builder: SurfaceBuilder, glass: SurfaceBuilder) => {
  for (const portal of PORTALS) {
    const rows = ROWS.filter((row) => row.tier === portal.tier);
    const first = rows[portal.firstRow];
    const last = rows[portal.lastRow];
    const lintel = rows[portal.lastRow + 1].height;
    const floor = first.height;
    const back = last.offset + last.depth;
    const { nx, nz } = pathPoint(portal.u, 0);
    const half = PORTAL_WIDTH / 2;
    const place = (offset: number, y: number, side: number): Point => {
      const { x, z } = pathPoint(portal.u, offset);
      return [x - nz * side * half, y, z + nx * side * half];
    };

    builder.quad(place(first.offset, floor, -1), place(first.offset, floor, 1), place(back + 3, floor, 1), place(back + 3, floor, -1), PALETTE.concrete, 0.8);
    for (let i = portal.firstRow; i <= portal.lastRow; i++) {
      const row = rows[i];
      const end = row.offset + row.depth;
      const top = row.height + 0.5;
      builder.quad(place(end, floor, -1), place(row.offset, floor, -1), place(row.offset, top, -1), place(end, top, -1), PALETTE.tan, 1.1);
      builder.quad(place(row.offset, floor, 1), place(end, floor, 1), place(end, top, 1), place(row.offset, top, 1), PALETTE.tan, 1.1);
    }

    const door = Math.min(floor + 2.15, lintel - 0.18);
    const wall = (from: number, to: number, y0: number, y1: number, albedo: Color) =>
      builder.quad(place(back, y0, from), place(back, y0, to), place(back, y1, to), place(back, y1, from), albedo, 1.2);
    wall(-1, -0.86, floor, lintel + 0.5, PALETTE.tan);
    wall(0.86, 1, floor, lintel + 0.5, PALETTE.tan);
    wall(-0.86, 0.86, door, lintel + 0.5, PALETTE.tan);

    // Light comes from the concourse behind, brightest near the ceiling of the tunnel.
    const depth = back + 3;
    builder.glow(place(depth, floor, -0.86), place(depth, floor, 0.86), place(depth, door, 0.86), place(depth, door, -0.86), GLOW.tunnel, GLOW.tunnelLow);
    builder.glow(place(depth, floor, -0.86), place(back, floor, -0.86), place(back, door, -0.86), place(depth, door, -0.86), GLOW.tunnelLow);
    builder.glow(place(back, floor, 0.86), place(depth, floor, 0.86), place(depth, door, 0.86), place(back, door, 0.86), GLOW.tunnelLow);
    builder.glow(place(back, door, -0.86), place(back, door, 0.86), place(depth, door, 0.86), place(depth, door, -0.86), GLOW.tunnel);

    // A strip light across the ceiling of the tunnel.
    builder.glow(place(depth - 0.05, door - 0.2, -0.5), place(depth - 0.05, door - 0.2, 0.5), place(depth - 0.05, door - 0.1, 0.5), place(depth - 0.05, door - 0.1, -0.5), GLOW.strip);

    const sign = door + 0.14;
    builder.glow(place(back - 0.03, sign, -0.2), place(back - 0.03, sign, 0.2), place(back - 0.03, sign + 0.2, 0.2), place(back - 0.03, sign + 0.2, -0.2), GLOW.exit);

    const railBase = lintel + 0.5;
    builder.bar(place(back, railBase + 0.5, -1), place(back, railBase + 0.5, 1), 0.06, PALETTE.steel, 2);
    glass.quad(place(back, railBase, -1), place(back, railBase, 1), place(back, railBase + 0.48, 1), place(back, railBase + 0.48, -1), PALETTE.steel);
    for (const side of [-1, 1]) {
      builder.bar(place(first.offset, floor + 0.95, side), place(back, railBase + 0.5, side), 0.05, PALETTE.steel, 2);
      builder.bar(place(first.offset, floor, side), place(first.offset, floor + 0.95, side), 0.05, PALETTE.steel, 2);
    }
  }
};

/** Closes the bowl behind the last row: a parapet, the lit upper concourse and the wall above it. */
const addBackWall = (builder: SurfaceBuilder) => {
  const { offset, height } = BOWL_BACK;
  sweep(builder, [[offset, height], [offset, height + 1], [offset + 0.2, height + 1]], PALETTE.tanDark);
  sweep(builder, [[offset + 1.2, height + 2.7], [offset, height + 2.7], [offset, height + 3.3], [offset + 0.4, height + 7.6]], PALETTE.tanDark, [0, 8], 1.4);

  const columns = samplePath(0, 8);
  const depth = offset + 2.4;
  const lamp = new Color();
  const low = new Color();
  for (let i = 1; i < columns.length; i++) {
    // Uneven light, as if there were bars, doorways and dark stretches back there.
    const level = 0.12 + 0.2 * Math.abs(Math.sin(columns[i] * 9.1) * Math.sin(columns[i] * 3.7 + 1));
    lamp.setRGB(1, 0.45, 0.14).multiplyScalar(level);
    low.copy(lamp).multiplyScalar(0.35);
    builder.glow(at(columns[i - 1], depth, height), at(columns[i], depth, height), at(columns[i], depth, height + 2.7), at(columns[i - 1], depth, height + 2.7), lamp, low);
    if (i % 2 === 0) {
      builder.bar(at(columns[i], offset + 0.5, height + 0.9), at(columns[i], offset + 0.5, height + 2.8), 0.4, PALETTE.tanDark);
    }
  }
  for (const u of AISLES.upper) {
    const half = halfSpan(u + 1e-3, offset, 0.9);
    builder.glow(at(u - half, offset - 0.02, height + 2.82), at(u + half, offset - 0.02, height + 2.82), at(u + half, offset - 0.02, height + 3.1), at(u - half, offset - 0.02, height + 3.1), GLOW.exit);
  }
};

export const addBowl = (builder: SurfaceBuilder, glass: SurfaceBuilder) => {
  addTreads(builder);
  addAisles(builder);
  addPortals(builder, glass);
  addBackWall(builder);
};

export const SEAT_PITCH = 0.54;

/** Calls back with every unbroken run of seats in a row, between the aisles and the portals. */
export const eachBlock = (row: Row, visit: (from: number, to: number) => void) => {
  const aisles = AISLES[row.tier];
  const gap = (u: number, width: number) => halfSpan(u, row.offset + row.depth * 0.6, width);
  aisles.forEach((from, index) => {
    const to = aisles[index + 1] ?? 8;
    let start = from + gap(from + 1e-3, AISLE_WIDTH);
    let end = to - gap(to - 1e-3, AISLE_WIDTH);
    for (const portal of portalsIn(row)) {
      const half = gap(portal.u, PORTAL_WIDTH + 0.3);
      if (portal.u === from) start = Math.max(start, from + half);
      if (portal.u === to) end = Math.min(end, to - half);
    }
    visit(start, end);
  });
};

/** Continuous strips of seat back and cushion per row. A shader cuts them into single seats. */
const buildSeatStrips = () => {
  const positions: number[] = [];
  const seats: number[] = [];
  const shades: number[] = [];
  const push = (corners: Point[], along: [number, number], shade: number) => {
    const [a, b, c, d] = corners;
    for (const [p, seat] of [[a, along[0]], [b, along[1]], [c, along[1]], [a, along[0]], [c, along[1]], [d, along[0]]] as [Point, number][]) {
      positions.push(...p);
      seats.push(seat);
      shades.push(shade);
    }
  };

  const addBlock = (row: Row, from: number, to: number) => {
    const middle = row.offset + row.depth * 0.75;
    const count = Math.floor(arcLength(from, to, middle) / SEAT_PITCH);
    if (count < 1) return;
    const columns = samplePath(from, to);
    const spill = 0.3 + 1.3 * Math.exp(-row.offset / 7);
    for (let i = 1; i < columns.length; i++) {
      const u0 = columns[i - 1];
      const u1 = columns[i];
      const along: [number, number] = [((u0 - from) / (to - from)) * count, ((u1 - from) / (to - from)) * count];
      const front = row.offset + row.depth * 0.42;
      const back = row.offset + row.depth * 0.88;
      const { height } = row;
      push([at(u0, back - 0.06, height + 0.42), at(u1, back - 0.06, height + 0.42), at(u1, back, height + 0.86), at(u0, back, height + 0.86)], along, spill);
      push([at(u0, front, height + 0.44), at(u1, front, height + 0.44), at(u1, back, height + 0.42), at(u0, back, height + 0.42)], along, spill * 1.25);
      push([at(u0, front, height + 0.32), at(u1, front, height + 0.32), at(u1, front, height + 0.44), at(u0, front, height + 0.44)], along, spill * 0.7);
    }
  };

  for (const row of ROWS) eachBlock(row, (from, to) => addBlock(row, from, to));

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("seat", new BufferAttribute(new Float32Array(seats), 1));
  geometry.setAttribute("shade", new BufferAttribute(new Float32Array(shades), 1));
  return geometry;
};

export const createSeats = (shared: SharedUniforms) => ({
  geometry: buildSeatStrips(),
  material: new ShaderMaterial({
    uniforms: shared,
    vertexShader: `
      attribute float seat;
      attribute float shade;
      varying float vSeat;
      varying float vShade;
      varying float vDepth;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vSeat = seat;
        vShade = shade;
        vDepth = -view.z;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform vec3 uWash;
      varying float vSeat;
      varying float vShade;
      varying float vDepth;
      ${HAZE}
      void main() {
        float edge = abs(fract(vSeat) - 0.5) * 2.0;
        float soft = fwidth(vSeat) * 2.0;
        // Beyond the point where single seats are visible, fall back to their average.
        float body = mix(1.0 - smoothstep(0.84 - soft, 0.92 + soft, edge), 0.86, smoothstep(0.4, 1.0, soft));
        vec3 color = mix(vec3(0.0016, 0.0016, 0.002), vec3(0.0145, 0.0145, 0.019), body) * vShade;
        color += uWash * 0.012 * body;
        gl_FragColor = vec4(addHaze(color, vDepth), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }),
});
