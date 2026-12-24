import { Color } from "three";

import { PALETTE } from "@/game/arena/bowl";
import { ceilingHeight } from "@/game/arena/ceiling";
import type { Point, SurfaceBuilder } from "@/game/arena/surface";

/** Same places as the court spotlights in core/lighting, so light has a visible source. */
export const COURT_RIGS: readonly Point[] = [
  [-10, 19.5, 15],
  [10, 19.5, -15],
  [10, 19.5, 15],
  [-10, 19.5, -15],
];

const LAMP_FACE = new Color(1, 0.93, 0.82).multiplyScalar(6);
const BLACK_METAL = new Color(0x1b1b20);

const TRUSS_HALF = 3;

/** A box truss with a row of lamps that point at the floor. */
const addTruss = (builder: SurfaceBuilder, [x, y, z]: Point) => {
  // Trusses hang square to the line from center court.
  const angle = Math.atan2(z, x);
  const along = [-Math.sin(angle), Math.cos(angle)];
  const at = (s: number, dy: number, out: number): Point => [
    x + along[0] * s + Math.cos(angle) * out,
    y + dy,
    z + along[1] * s + Math.sin(angle) * out,
  ];
  const low = 0.35;
  const high = 0.85;
  for (const out of [-0.25, 0.25]) {
    builder.bar(at(-TRUSS_HALF, low, out), at(TRUSS_HALF, low, out), 0.07, BLACK_METAL, 1.4);
    builder.bar(at(-TRUSS_HALF, high, out), at(TRUSS_HALF, high, out), 0.07, BLACK_METAL, 1.4);
    for (let i = 0; i < 8; i++) {
      const s = -TRUSS_HALF + (i * TRUSS_HALF) / 4;
      builder.bar(at(s, i % 2 ? low : high, out), at(s + TRUSS_HALF / 4, i % 2 ? high : low, out), 0.045, BLACK_METAL, 1.4);
    }
  }
  for (const s of [-2.2, 2.2]) builder.bar(at(s, high, 0), at(s, ceilingHeight(Math.hypot(x, z)) - y, 0), 0.03, BLACK_METAL);

  for (let i = 0; i < 6; i++) {
    const s = -2.5 + i;
    const center = at(s, 0.05, 0);
    builder.box(center, [0.5, 0.42, 0.5], BLACK_METAL, -angle);
    const face = (ds: number, out: number): Point => at(s + ds, -0.17, out);
    builder.glow(face(-0.19, 0.19), face(0.19, 0.19), face(0.19, -0.19), face(-0.19, -0.19), LAMP_FACE);
  }
};

/** Speaker arrays and lighting pods that hang in a ring around the scoreboard. */
const addPods = (builder: SurfaceBuilder) => {
  const count = 12;
  for (let i = 0; i < count; i++) {
    const angle = ((i + 0.5) / count) * Math.PI * 2;
    const radius = i % 2 ? 15.4 : 20.6;
    const top = ceilingHeight(radius) - 0.5;
    const [x, z] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
    if (i % 2) {
      // A curved line array: each cabinet leans a little further.
      for (let j = 0; j < 4; j++) {
        const back = radius + j * j * 0.05;
        builder.box([Math.cos(angle) * back, top - 0.65 - j * 0.42, Math.sin(angle) * back], [0.75, 0.38, 1.25], BLACK_METAL, -angle, 1.3);
      }
    } else {
      builder.box([x, top - 0.55, z], [1.5, 0.12, 0.12], BLACK_METAL, -angle + Math.PI / 2, 1.3);
      for (const s of [-0.55, 0, 0.55]) {
        builder.box([x - Math.sin(angle) * s, top - 0.9, z + Math.cos(angle) * s], [0.34, 0.5, 0.34], BLACK_METAL, -angle, 1.3);
      }
    }
    builder.bar([x, top + 0.5, z], [x, top - 0.5, z], 0.05, BLACK_METAL);
  }
};

const BRIDGE = { x: 40.4, halfWidth: 2, halfLength: 33, bottom: 18.1 };

/** The two sky bridges that hang from the ceiling above the upper bowl, along the sidelines. */
const addBridges = (builder: SurfaceBuilder, glass: SurfaceBuilder) => {
  const { x, halfWidth, halfLength, bottom } = BRIDGE;
  const lamp = new Color(1, 0.7, 0.4).multiplyScalar(1.4);
  for (const side of [-1, 1]) {
    const inner = side * (x - halfWidth);
    const deck: Point = [side * x, bottom + 0.35, 0];
    builder.box(deck, [halfWidth * 2, 0.5, halfLength * 2], PALETTE.tanDark, 0, 1.5);
    // Rounded tan fascia toward the court.
    const lip = (out: number, y: number, z: number): Point => [inner - side * out, y, z];
    const profile = [[0, bottom + 0.05], [0.16, bottom + 0.2], [0.2, bottom + 0.55], [0.12, bottom + 1.05], [-0.1, bottom + 1.12]];
    for (let i = 1; i < profile.length; i++) {
      const [outA, yA] = profile[i - 1];
      const [outB, yB] = profile[i];
      const z = side * halfLength;
      builder.quad(lip(outA, yA, -z), lip(outA, yA, z), lip(outB, yB, z), lip(outB, yB, -z), PALETTE.tan, 2.6);
    }
    const seat = side * (x - halfWidth + 0.75);
    builder.box([seat, bottom + 1, 0], [0.5, 0.75, halfLength * 2 - 1], PALETTE.dark, 0, 1.2);

    for (let i = 0; i <= 11; i++) {
      const z = -halfLength + (i * halfLength * 2) / 11;
      const post = inner - side * 0.05;
      builder.bar([post, bottom + 1.1, z], [post, bottom + 1.75, z], 0.04, PALETTE.steel, 2);
      for (const rod of [inner + side * 0.3, side * (x + halfWidth - 0.2)]) {
        builder.bar([rod, bottom + 0.6, z], [rod, ceilingHeight(Math.hypot(rod, z)), z], 0.07, PALETTE.tanDark, 1.4);
      }
      if (i === 11) continue;
      const next = z + (halfLength * 2) / 11;
      const middle = (z + next) / 2;
      builder.glow([side * x - 0.22, bottom + 0.08, middle + 0.22], [side * x - 0.22, bottom + 0.08, middle - 0.22], [side * x + 0.22, bottom + 0.08, middle - 0.22], [side * x + 0.22, bottom + 0.08, middle + 0.22], lamp);
    }
    builder.bar([inner - side * 0.05, bottom + 1.77, -halfLength], [inner - side * 0.05, bottom + 1.77, halfLength], 0.06, PALETTE.steel, 2.4);
    const pane = inner - side * 0.05;
    const z = side * halfLength;
    glass.quad([pane, bottom + 1.1, -z], [pane, bottom + 1.1, z], [pane, bottom + 1.75, z], [pane, bottom + 1.75, -z], PALETTE.steel);
  }
};

export const addRigging = (builder: SurfaceBuilder, glass: SurfaceBuilder) => {
  COURT_RIGS.forEach((rig) => addTruss(builder, rig));
  addPods(builder);
  addBridges(builder, glass);
};
