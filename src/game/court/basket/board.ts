import { PlaneGeometry } from "three";

import { COLOR, HOOP } from "@/game/core/constants";
import { createRimMount } from "@/game/court/basket/rim";
import { box, merge, pad, paint, tube, type Triple } from "@/game/court/geometry";

const STEEL = 0x24272d;
const CLOTH = COLOR.blue;
const WHITE = 0xffffff;
const LINE = 0.0508;

const W = HOOP.boardHalfWidth;
const BOTTOM = HOOP.boardBottom - HOOP.rimHeight;
const TOP = HOOP.boardTop - HOOP.rimHeight;
const MIDDLE = (TOP + BOTTOM) / 2;
const HEIGHT = TOP - BOTTOM;
const BACK = -HOOP.boardThickness;

export const CLOCK = { width: 0.78, height: 0.5, depth: 0.1, y: TOP + 0.36, z: -0.1 } as const;

/** Four strips along the inside of a rectangle. */
const frame = (halfWidth: number, bottom: number, top: number, thickness: number, depth: number, z: number, hex: number) => [
  box([halfWidth * 2, thickness, depth], [0, bottom + thickness / 2, z], hex),
  box([halfWidth * 2, thickness, depth], [0, top - thickness / 2, z], hex),
  box([thickness, top - bottom - thickness * 2, depth], [-halfWidth + thickness / 2, (top + bottom) / 2, z], hex),
  box([thickness, top - bottom - thickness * 2, depth], [halfWidth - thickness / 2, (top + bottom) / 2, z], hex),
];

/**
 * Everything solid that moves with the backboard: pads, steel behind the glass, clock case, rim mount.
 * The origin is on the face of the glass at rim height, +z toward the court.
 */
export const createBoardGeometry = () => {
  const parts = frame(W, BOTTOM, TOP, 0.03, 0.035, BACK - 0.018, STEEL);

  // Padding along the bottom edge and around both lower corners.
  parts.push(pad([W * 2 + 0.07, 0.085, 0.105], [0, BOTTOM - 0.012, BACK / 2], CLOTH, 0.03));
  for (const side of [-1, 1]) {
    parts.push(pad([0.075, 0.42, 0.105], [side * W, BOTTOM + 0.17, BACK / 2], CLOTH, 0.03));
    // Uprights behind the glass, carrying the clock.
    parts.push(box([0.05, HEIGHT + 0.16, 0.05], [side * 0.34, MIDDLE + 0.1, BACK - 0.06], STEEL));
    parts.push(tube([side * 0.34, 0.12, BACK - 0.08], [0, 0.32, BACK - 0.24], 0.022, STEEL, 8));
  }
  for (const y of [0.0, 0.42, 0.78]) parts.push(box([W * 2 - 0.05, 0.045, 0.045], [0, y, BACK - 0.045], STEEL));
  parts.push(box([0.26, 0.62, 0.05], [0, 0.22, BACK - 0.11], STEEL));

  const { width, height, depth, y, z } = CLOCK;
  parts.push(pad([width + 0.05, height + 0.05, depth], [0, y, z], 0x0c0d10, 0.02));
  parts.push(...createRimMount());
  return merge(parts);
};

/** White border and target square, painted on the glass. Seen from both sides. */
export const createMarksGeometry = () => {
  const strip = (w: number, h: number, x: number, y: number) =>
    paint(new PlaneGeometry(w, h).translate(x, y, 0.0008), WHITE);
  const outline = (halfWidth: number, bottom: number, top: number) => [
    strip(halfWidth * 2, LINE, 0, bottom + LINE / 2),
    strip(halfWidth * 2, LINE, 0, top - LINE / 2),
    ...[-1, 1].map((side) =>
      strip(LINE, top - bottom - LINE * 2, side * (halfWidth - LINE / 2), (top + bottom) / 2),
    ),
  ];
  return merge([
    ...outline(W, BOTTOM, TOP),
    // 24 by 18 inches, with the top edge of its lower line level with the rim.
    ...outline(0.3048, -LINE, 0.4572 - LINE),
  ]);
};

export const createGlassGeometry = () => {
  const front = new PlaneGeometry(W * 2, HEIGHT).translate(0, MIDDLE, 0);
  const back = new PlaneGeometry(W * 2, HEIGHT).rotateY(Math.PI).translate(0, MIDDLE, BACK);
  return merge([paint(front, 0), paint(back, 0)]);
};

/** The cut edge of tempered glass catches light and looks green. */
export const createGlassEdgeGeometry = () => {
  const t = 0.004;
  const z = BACK / 2;
  const d = HOOP.boardThickness;
  const side = (at: Triple, size: Triple) => box(size, at, 0xffffff);
  return merge([
    side([0, TOP - t / 2, z], [W * 2, t, d]),
    side([W - t / 2, MIDDLE, z], [t, HEIGHT, d]),
    side([-W + t / 2, MIDDLE, z], [t, HEIGHT, d]),
  ]);
};

/** Light strip behind the glass that turns red at the horn. */
export const createLedGeometry = () => merge(frame(W - LINE - 0.006, BOTTOM + LINE + 0.006, TOP - LINE - 0.006, 0.02, 0.006, BACK - 0.003, 0xffffff));
