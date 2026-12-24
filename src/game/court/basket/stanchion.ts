import { COLOR, COURT, HOOP } from "@/game/core/constants";
import { beam, box, merge, pad, tube } from "@/game/court/geometry";

const STEEL = 0x2b2f36;
const CLOTH = 0x0a4a9a;
const NAVY = COLOR.navy;

/** Distance from the glass to the baseline. Everything heavy stays behind it. */
const BASELINE = -(COURT.halfLength - HOOP.boardZ);
/** Front of the base pad, about 2 m behind the baseline like a real arena unit. */
export const BASE_FRONT = BASELINE - 1.95;
/** Middle and lean of the padded mast, for the lettering on its front. */
export const MAST = { width: 0.44, bottom: 0.5, top: 2.62, zBottom: BASE_FRONT - 0.32, zTop: BASE_FRONT - 0.16, depth: 0.34 } as const;

/**
 * Portable basket support: a weighted base, a padded mast, and a long arm that holds the board out
 * over the court. The origin is on the floor below the glass, +z toward the court.
 */
export const createStanchionGeometry = () => {
  const mastZ = BASE_FRONT - 0.3;
  const parts = [
    // Base with its wheels tucked under, padded in front.
    box([1.02, 0.3, 2.3], [0, 0.24, BASE_FRONT - 1.3], STEEL),
    pad([1.12, 0.52, 0.22], [0, 0.28, BASE_FRONT - 0.11], CLOTH, 0.07, 3),
    pad([1.08, 0.12, 2.1], [0, 0.45, BASE_FRONT - 1.24], NAVY, 0.04),
    box([0.8, 0.34, 0.8], [0, 0.62, BASE_FRONT - 1.85], STEEL),

    beam([0, MAST.bottom, MAST.zBottom], [0, MAST.top, MAST.zTop], MAST.width, MAST.depth, CLOTH, 0.07),
    beam([0, 2.5, mastZ + 0.1], [0, 3.5, mastZ + 0.06], 0.2, 0.2, STEEL),

    // Lower arm wrapped in padding, upper arm in bare steel.
    beam([0, 3.06, -0.16], [0, 2.86, mastZ], 0.17, 0.17, STEEL),
    beam([0, 3.03, -0.62], [0, 2.87, mastZ + 0.24], 0.26, 0.25, CLOTH, 0.06),
    beam([0, 3.5, -0.16], [0, 3.42, mastZ - 0.02], 0.13, 0.13, STEEL),
    // Struts that lock the arms and carry the load to the back of the base.
    beam([0, 3.06, -0.9], [0, 3.47, -1.7], 0.06, 0.06, STEEL),
  ];
  for (const side of [-1, 1]) {
    parts.push(
      tube([side * 0.16, 3.32, mastZ], [side * 0.34, 0.7, BASE_FRONT - 1.9], 0.045, STEEL, 10),
      tube([side * 0.36, 0.12, BASE_FRONT - 0.5], [side * 0.46, 0.12, BASE_FRONT - 0.5], 0.11, 0x101114, 14),
      tube([side * 0.36, 0.12, BASE_FRONT - 2.2], [side * 0.46, 0.12, BASE_FRONT - 2.2], 0.11, 0x101114, 14),
    );
  }
  return merge(parts);
};
