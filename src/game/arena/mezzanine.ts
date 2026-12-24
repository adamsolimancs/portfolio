import { Color } from "three";

import { at, PALETTE, samplePath, sweep } from "@/game/arena/bowl";
import type { SurfaceBuilder } from "@/game/arena/surface";
import { createRandom } from "@/game/core/random";
import { MEZZANINE } from "@/game/core/seating";

/** Where the LED ribbon sits: distance from the innermost rail, and its bottom and top edge. */
export const RIBBON = { offset: MEZZANINE.innerOffset + 0.1, bottom: 9.98, top: 11.16 } as const;

const SUITE = { floor: MEZZANINE.bottom + 0.25, ceiling: 9.62, back: MEZZANINE.outerOffset + 0.4 };

const COUNTER = new Color(0.02, 0.011, 0.006);
const TELEVISION = new Color(0.35, 0.6, 1).multiplyScalar(0.55);
const PENDANT = new Color(1, 0.62, 0.26).multiplyScalar(2);

/** A bar along the back wall, a television and hanging lamps, so no two suites look alike. */
const addSuiteFittings = (builder: SurfaceBuilder, u0: number, u1: number, random: () => number) => {
  const mix = (t: number) => u0 + (u1 - u0) * t;
  const panel = (from: number, to: number, offset: number, y0: number, y1: number, color: Color) =>
    builder.glow(at(mix(from), offset, y0), at(mix(to), offset, y0), at(mix(to), offset, y1), at(mix(from), offset, y1), color);
  const start = 0.08 + random() * 0.3;
  panel(start, start + 0.35 + random() * 0.25, SUITE.back - 0.3, SUITE.floor, SUITE.floor + 0.78, COUNTER);
  if (random() < 0.45) {
    const left = 0.15 + random() * 0.5;
    panel(left, left + 0.22, SUITE.back - 0.05, SUITE.ceiling - 0.72, SUITE.ceiling - 0.22, TELEVISION);
  }
  for (let i = 0; i < 3; i++) {
    const middle = 0.2 + i * 0.3 + random() * 0.06;
    panel(middle - 0.012, middle + 0.012, SUITE.back - 0.9, SUITE.ceiling - 0.3, SUITE.ceiling - 0.2, PENDANT);
  }
};

/** The lit suites between the tiers, under the tan fascia that carries the ribbon board. */
export const addMezzanine = (builder: SurfaceBuilder, glass: SurfaceBuilder) => {
  const { innerOffset, outerOffset, bottom, top } = MEZZANINE;
  const random = createRandom(31);

  // Ledge behind the last lower row, then the suite floor.
  sweep(builder, [[innerOffset, bottom], [innerOffset, bottom + 0.72], [innerOffset + 0.22, bottom + 0.72], [innerOffset + 0.22, SUITE.floor], [SUITE.back, SUITE.floor]], PALETTE.tanDark, [0, 8], 1.6);

  const warm = new Color();
  const low = new Color();
  const columns = samplePath(0, 8);
  for (let i = 1; i < columns.length; i++) {
    const u0 = columns[i - 1];
    const u1 = columns[i];
    // Some suites are bright, some have the lights down to watch the game.
    const level = random() < 0.25 ? 0.08 : 0.2 + random() * 0.4;
    warm.setRGB(1, 0.42 + random() * 0.08, 0.1 + random() * 0.08).multiplyScalar(level);
    low.copy(warm).multiplyScalar(0.3);
    builder.glow(at(u0, SUITE.back, SUITE.floor), at(u1, SUITE.back, SUITE.floor), at(u1, SUITE.back, SUITE.ceiling), at(u0, SUITE.back, SUITE.ceiling), warm, low);
    low.copy(warm).multiplyScalar(0.55);
    builder.glow(at(u0, SUITE.back, SUITE.ceiling), at(u1, SUITE.back, SUITE.ceiling), at(u1, RIBBON.offset + 0.5, SUITE.ceiling), at(u0, RIBBON.offset + 0.5, SUITE.ceiling), low, warm);

    addSuiteFittings(builder, u0, u1, random);

    const wallFrom = innerOffset + 0.9;
    builder.quad(at(u0, SUITE.back, SUITE.floor), at(u0, wallFrom, SUITE.floor), at(u0, wallFrom, SUITE.ceiling), at(u0, SUITE.back, SUITE.ceiling), PALETTE.tan, 1.6);
    builder.quad(at(u0, wallFrom, SUITE.floor), at(u0, SUITE.back, SUITE.floor), at(u0, SUITE.back, SUITE.ceiling), at(u0, wallFrom, SUITE.ceiling), PALETTE.tan, 1.6);
  }

  // The fascia: a rounded tan lip, a black frame for the LEDs, and a tan cap.
  const front = RIBBON.offset;
  sweep(builder, [[front + 0.6, SUITE.ceiling], [front + 0.18, SUITE.ceiling + 0.02], [front - 0.02, SUITE.ceiling + 0.12], [front - 0.08, RIBBON.bottom - 0.05]], PALETTE.tan, [0, 8], 5.5);
  sweep(builder, [[front - 0.08, RIBBON.bottom - 0.05], [front + 0.03, RIBBON.bottom - 0.04], [front + 0.03, RIBBON.top + 0.04], [front - 0.08, RIBBON.top + 0.05]], PALETTE.black);
  sweep(builder, [[front - 0.08, RIBBON.top + 0.05], [front - 0.1, RIBBON.top + 0.3], [front + 0.02, RIBBON.top + 0.42], [front + 0.4, RIBBON.top + 0.42], [front + 0.4, top], [outerOffset, top]], PALETTE.tan, [0, 8], 5.5);

  // Glass and a steel rail in front of the upper tier.
  const railBottom = RIBBON.top + 0.42;
  for (let i = 1; i < columns.length; i++) {
    const u0 = columns[i - 1];
    const u1 = columns[i];
    const offset = front + 0.2;
    glass.quad(at(u0, offset, railBottom), at(u1, offset, railBottom), at(u1, offset, railBottom + 0.6), at(u0, offset, railBottom + 0.6), PALETTE.steel);
    builder.bar(at(u0, offset, railBottom + 0.62), at(u1, offset, railBottom + 0.62), 0.05, PALETTE.steel, 2.4);
    builder.bar(at(u0, offset, railBottom), at(u0, offset, railBottom + 0.62), 0.035, PALETTE.steel, 1.6);
  }
};
