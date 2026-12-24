import { BufferAttribute, BufferGeometry, Color } from "three";

import { ceilingHeight } from "@/game/arena/ceiling";
import type { Point, SurfaceBuilder } from "@/game/arena/surface";

/**
 * GardenVision in plan is a square with bulging sides and cut corners. The main screens lean in
 * toward the bottom so the lower seats look at them straight on, which also makes the corner
 * panels taper. Sizes follow the real one: main screens 28 by 15.7 feet, the ring above 6 feet tall.
 */
type Ring = { y: number; /** Center of a side to the middle of the board. */ reach: number; halfWidth: number };

const CURVE = 13;
const MAIN_BOTTOM: Ring = { y: 10.35, reach: 5.75, halfWidth: 4.27 };
const MAIN_TOP: Ring = { y: 15.13, reach: 6.65, halfWidth: 4.27 };
const RING_BOTTOM: Ring = { y: 15.3, reach: 7, halfWidth: 4.42 };
const RING_TOP: Ring = { y: 17.2, reach: 7, halfWidth: 4.42 };
const BAND_BOTTOM: Ring = { y: 17.32, reach: 7.15, halfWidth: 4.5 };
const BAND_TOP: Ring = { y: 18.42, reach: 7.15, halfWidth: 4.5 };
const INNER_BOTTOM: Ring = { y: 10.3, reach: 5.05, halfWidth: 3.5 };
const INNER_TOP: Ring = { y: 12.2, reach: 3.3, halfWidth: 2.35 };

const FACE_STEPS = 10;
const CORNER_STEPS = 3;

/** A point on a side. `t` runs 0 to 1 from left to right for someone looking at the screen. */
const onFace = (face: number, ring: Ring, t: number, out = 0): Point => {
  const lateral = (t * 2 - 1) * ring.halfWidth;
  const reach = ring.reach + out - (CURVE - Math.sqrt(CURVE * CURVE - lateral * lateral));
  const nx = Math.round(Math.cos((face * Math.PI) / 2));
  const nz = Math.round(Math.sin((face * Math.PI) / 2));
  return [nx * reach + nz * lateral, ring.y, nz * reach - nx * lateral];
};

/** A point on the panel between this side and the one to its left. */
const onCorner = (face: number, ring: Ring, t: number, out = 0): Point => {
  const from = onFace((face + 1) % 4, ring, 1, out);
  const to = onFace(face, ring, 0, out);
  const bulge = Math.sin(t * Math.PI) * 0.12;
  const length = Math.hypot(from[0] + to[0], from[2] + to[2]);
  return [
    from[0] + (to[0] - from[0]) * t + ((from[0] + to[0]) / length) * bulge,
    ring.y,
    from[2] + (to[2] - from[2]) * t + ((from[2] + to[2]) / length) * bulge,
  ];
};

type Uv = readonly [left: number, bottom: number, width: number, height: number];
const WHOLE: Uv = [0, 0, 1, 1];

/** Collects curved screens with texture coordinates and their size in LEDs. */
class ScreenBuilder {
  private readonly positions: number[] = [];
  private readonly uvs: number[] = [];
  private readonly cells: number[] = [];

  panel(place: (t: number, top: boolean) => Point, steps: number, uv: Uv, leds: readonly [number, number]) {
    for (let i = 0; i < steps; i++) {
      const corners = [[i, 0], [i + 1, 0], [i + 1, 1], [i, 0], [i + 1, 1], [i, 1]];
      for (const [column, row] of corners) {
        const t = column / steps;
        this.positions.push(...place(t, row === 1));
        this.uvs.push(uv[0] + uv[2] * t, uv[1] + uv[3] * row);
        this.cells.push(t * leds[0], row * leds[1]);
      }
    }
  }

  build() {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute("uv", new BufferAttribute(new Float32Array(this.uvs), 2));
    geometry.setAttribute("cell", new BufferAttribute(new Float32Array(this.cells), 2));
    return geometry;
  }
}

/** Keeps a small black frame between neighboring screens. */
const inset = (t: number, amount: number) => amount + t * (1 - amount * 2);

const sides = [0, 1, 2, 3];

export const buildMainScreens = () => {
  const out = new ScreenBuilder();
  for (const face of sides) {
    out.panel((t, top) => onFace(face, top ? MAIN_TOP : MAIN_BOTTOM, inset(t, 0.006)), FACE_STEPS, WHOLE, [426, 240]);
  }
  return out.build();
};

/** Screens that show live numbers: the upper ring and the four that look down at the floor. */
export const buildNumberScreens = (ring: Uv, under: Uv) => {
  const out = new ScreenBuilder();
  for (const face of sides) {
    out.panel((t, top) => onFace(face, top ? RING_TOP : RING_BOTTOM, inset(t, 0.006)), FACE_STEPS, ring, [440, 95]);
    // Seen from inside, left and right swap.
    out.panel((t, top) => onFace(face, top ? INNER_TOP : INNER_BOTTOM, 1 - t, -0.16), FACE_STEPS, under, [350, 90]);
  }
  return out.build();
};

export const buildSignScreens = (band: Uv, cornerTop: Uv, cornerMain: Uv) => {
  const out = new ScreenBuilder();
  for (const face of sides) {
    out.panel((t, top) => onFace(face, top ? BAND_TOP : BAND_BOTTOM, t), FACE_STEPS, band, [450, 55]);
    out.panel((t, top) => onCorner(face, top ? RING_TOP : RING_BOTTOM, inset(t, 0.02)), CORNER_STEPS, cornerTop, [128, 95]);
    out.panel((t, top) => onCorner(face, top ? MAIN_TOP : MAIN_BOTTOM, inset(t, 0.03)), CORNER_STEPS, cornerMain, [88, 240]);
  }
  return out.build();
};

/** A flat square screen in the middle of the underside. */
export const buildFloorScreen = () => {
  const half = 2.1;
  const geometry = new BufferGeometry();
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(corners.flatMap(([x, z]) => [x * half, INNER_TOP.y - 0.05, z * half])), 3));
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array(corners.flat()), 2));
  return geometry;
};

const CASE = new Color(0x15161a);
const LAMP = new Color(1, 0.95, 0.88).multiplyScalar(4);

/** The black body behind the screens, the frame that holds it, and the fixtures under it. */
export const addScoreboardBody = (builder: SurfaceBuilder) => {
  const wrap = (bottom: Ring, top: Ring, outBottom: number, outTop: number, light = 1) => {
    for (const face of sides) {
      const panel = (place: (t: number, ring: Ring, out: number) => Point, steps: number) => {
        for (let i = 0; i < steps; i++) {
          const [t0, t1] = [i / steps, (i + 1) / steps];
          builder.quad(place(t0, bottom, outBottom), place(t1, bottom, outBottom), place(t1, top, outTop), place(t0, top, outTop), CASE, light);
        }
      };
      panel((t, ring, out) => onFace(face, ring, t, out), FACE_STEPS);
      panel((t, ring, out) => onCorner(face, ring, t, out), CORNER_STEPS);
    }
  };
  const at = (ring: Ring, dy: number): Ring => ({ ...ring, y: ring.y + dy });
  // Going up the outside. Each pair is one band or ledge, just behind the screens it carries.
  wrap(at(MAIN_BOTTOM, -0.12), at(MAIN_TOP, 0.12), -0.05, -0.05);
  wrap(at(MAIN_TOP, 0.1), at(RING_BOTTOM, -0.08), -0.05, -0.04);
  wrap(at(RING_BOTTOM, -0.08), at(RING_TOP, 0.1), -0.04, -0.04);
  wrap(at(RING_TOP, 0.1), at(BAND_BOTTOM, -0.02), -0.04, -0.04);
  wrap(at(BAND_BOTTOM, -0.02), at(BAND_TOP, 0.05), -0.04, -0.04);
  const lid: Ring = { y: BAND_TOP.y + 0.05, reach: 0.8, halfWidth: 0.4 };
  wrap(at(BAND_TOP, 0.05), lid, -0.04, 0);

  // The underside: a lip, then sloping sides up to a flat middle.
  for (const face of sides) {
    const lip = at(MAIN_BOTTOM, -0.12);
    const inner = at(INNER_BOTTOM, -0.05);
    for (let i = 0; i < FACE_STEPS; i++) {
      const [t0, t1] = [i / FACE_STEPS, (i + 1) / FACE_STEPS];
      builder.quad(onFace(face, lip, t1, -0.05), onFace(face, lip, t0, -0.05), onFace(face, inner, t0), onFace(face, inner, t1), CASE, 0.5);
      builder.quad(onFace(face, inner, t1), onFace(face, inner, t0), onFace(face, INNER_TOP, t0), onFace(face, INNER_TOP, t1), CASE, 0.35);
    }
    // The corners follow the same bulge as the panels above them, or the ceiling shows through a gap.
    for (let i = 0; i < CORNER_STEPS; i++) {
      const [t0, t1] = [i / CORNER_STEPS, (i + 1) / CORNER_STEPS];
      builder.quad(onCorner(face, lip, t1, -0.05), onCorner(face, lip, t0, -0.05), onCorner(face, inner, t0), onCorner(face, inner, t1), CASE, 0.5);
      builder.quad(onCorner(face, inner, t1), onCorner(face, inner, t0), onCorner(face, INNER_TOP, t0), onCorner(face, INNER_TOP, t1), CASE, 0.35);
    }

    // Lights and small speakers on the lip, as on the real one.
    for (const t of [0.18, 0.5, 0.82]) {
      const [x, y, z] = onFace(face, { ...lip, reach: (lip.reach + inner.reach) / 2 }, t);
      const turn = (face * Math.PI) / 2;
      builder.box([x, y - 0.14, z], [0.3, 0.3, t === 0.5 ? 0.8 : 0.3], CASE, turn, 0.8);
      if (t === 0.5) continue;
      const h = 0.1;
      builder.glow([x - h, y - 0.3, z + h], [x - h, y - 0.3, z - h], [x + h, y - 0.3, z - h], [x + h, y - 0.3, z + h], LAMP);
    }
  }
  const size = 3.2;
  const roof = INNER_TOP.y;
  builder.quad([-size, roof, size], [-size, roof, -size], [size, roof, -size], [size, roof, size], CASE, 0.3);

  // Hoist frame and cables up into the hub.
  const top = BAND_TOP.y + 0.05;
  const hub = ceilingHeight(0) - 0.4;
  const corners: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  corners.forEach(([x, z], i) => {
    const [nx, nz] = corners[(i + 1) % 4];
    builder.bar([x * 2.6, top, z * 2.6], [x * 2.6, hub, z * 2.6], 0.22, CASE, 1.5);
    builder.bar([x * 2.6, top, z * 2.6], [nx * 2.6, hub, nz * 2.6], 0.12, CASE, 1.5);
    builder.bar([x * 2.6, hub - 0.3, z * 2.6], [nx * 2.6, hub - 0.3, nz * 2.6], 0.2, CASE, 1.5);
    builder.bar([x * 5.4, top, z * 5.4], [x * 3.4, hub, z * 3.4], 0.04, CASE, 1.5);
  });
};
