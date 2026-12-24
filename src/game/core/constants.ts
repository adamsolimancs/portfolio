/**
 * Real NBA dimensions in meters.
 *
 * World axes: origin at center court on the floor, Y up, sidelines at ±X, baselines at ±Z.
 * The basket you shoot at is at −Z, so the default camera looks down −Z.
 */
export const COURT = {
  halfWidth: 7.62,
  halfLength: 14.325,
  line: 0.0508,
  laneHalfWidth: 2.4384,
  /** Backboard face to free-throw line. */
  freeThrow: 4.572,
  freeThrowRadius: 1.8288,
  centerRadius: 1.8288,
  threeRadius: 7.239,
  /** Distance of the straight corner-three line from the middle of the court. */
  threeCornerX: 6.7056,
  restrictedRadius: 1.2192,
} as const;

const boardZ = COURT.halfLength - 1.2192;

/** `boardZ` and `rimZ` are positive distances: negate them for the −Z basket. */
export const HOOP = {
  rimHeight: 3.048,
  rimRadius: 0.2286,
  /** Radius of the steel tube. The ball collides with a torus of rimRadius + rimTube. */
  rimTube: 0.0095,
  boardZ,
  rimZ: boardZ - 0.381,
  boardHalfWidth: 0.9144,
  boardBottom: 2.8956,
  boardTop: 3.9624,
  boardThickness: 0.03,
  netLength: 0.43,
} as const;

export const BALL_RADIUS = 0.1213;
export const GRAVITY = 9.81;

/**
 * Objects are on layer 0 by default. Enable the others as well to appear in the extra renders:
 * REFLECT is the glossy floor reflection, FEED is the live camera shown on the scoreboard.
 */
export const LAYER = { MAIN: 0, REFLECT: 1, FEED: 2 } as const;

/** sRGB hex values. */
export const COLOR = {
  blue: 0x006bb6,
  blueDeep: 0x00407a,
  orange: 0xf58426,
  silver: 0xbec0c2,
  navy: 0x0b1f3f,
  cream: 0xf5f1e6,
} as const;
