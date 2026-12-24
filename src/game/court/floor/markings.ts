import { COURT, HOOP } from "@/game/core/constants";

const FOOT = 0.3048;
const INCH = 0.0254;
const L = COURT.line;

/**
 * Where every line sits, in meters from center court. The shader folds both halves together, so
 * each entry covers all four corners. Measured from the NBA rulebook, rule no. 1.
 *
 * The court is 94 by 50 feet inside its boundary lines. The three-point line, lane and free-throw
 * line are measured to their outer edges, and the restricted arc to its inner edge.
 */
const fromBaseline = (feet: number) => COURT.halfLength - feet * FOOT;

export const MARKS = {
  rimZ: HOOP.rimZ,
  boardZ: HOOP.boardZ,
  freeThrowZ: HOOP.boardZ - COURT.freeThrow,
  /** Where the arc meets the straight corner line. */
  threeBreakZ: HOOP.rimZ - Math.sqrt(COURT.threeRadius ** 2 - COURT.threeCornerX ** 2),
  innerCircle: 2 * FOOT,
  coachZ: fromBaseline(28),
  coachLength: 3 * FOOT,
  /** Lower defensive box: ticks on the baseline, and beside the lane 13 feet out. */
  boxX: COURT.laneHalfWidth + 3 * FOOT,
  boxZ: fromBaseline(13),
  tick: 6 * INCH,
  blockNearZ: fromBaseline(7),
  blockFarZ: fromBaseline(8),
  blockDepth: 8 * INCH,
  laneMarkZ: [fromBaseline(11), fromBaseline(14), fromBaseline(17)] as [number, number, number],
  substitutionZ: 4 * FOOT,
  substitutionLength: 2 * FOOT,
  /** Painted border around the court. Beyond it is the dark floor under the seats. */
  apronX: 8.76,
  apronZ: 16.6,
} as const;

/** Constants become GLSL defines, so the shader and the gameplay can never disagree. */
export const markingDefines = (): Record<string, string> => {
  const values: Record<string, number> = {
    LINE: L,
    HALF_WIDTH: COURT.halfWidth,
    HALF_LENGTH: COURT.halfLength,
    LANE_X: COURT.laneHalfWidth,
    FREE_THROW_RADIUS: COURT.freeThrowRadius,
    CENTER_RADIUS: COURT.centerRadius,
    THREE_RADIUS: COURT.threeRadius,
    THREE_X: COURT.threeCornerX,
    RESTRICTED_RADIUS: COURT.restrictedRadius,
    RIM_Z: MARKS.rimZ,
    BOARD_Z: MARKS.boardZ,
    FREE_THROW_Z: MARKS.freeThrowZ,
    THREE_BREAK_Z: MARKS.threeBreakZ,
    INNER_CIRCLE: MARKS.innerCircle,
    COACH_Z: MARKS.coachZ,
    COACH_LENGTH: MARKS.coachLength,
    BOX_X: MARKS.boxX,
    BOX_Z: MARKS.boxZ,
    TICK: MARKS.tick,
    BLOCK_NEAR_Z: MARKS.blockNearZ,
    BLOCK_FAR_Z: MARKS.blockFarZ,
    BLOCK_DEPTH: MARKS.blockDepth,
    SUBSTITUTION_Z: MARKS.substitutionZ,
    SUBSTITUTION_LENGTH: MARKS.substitutionLength,
    APRON_X: MARKS.apronX,
    APRON_Z: MARKS.apronZ,
  };
  const defines = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value.toFixed(5)]));
  defines.LANE_MARK_Z = `vec3(${MARKS.laneMarkZ.map((z) => z.toFixed(5)).join(", ")})`;
  return defines;
};

/**
 * Lines are drawn from their exact distance instead of a texture, so they are sharp at any range.
 * `band` is the share of a pixel that a stripe covers. Far away a line fades and never flickers.
 */
export const MARKINGS_GLSL = /* glsl */ `
struct Pixel {
  /** Folded position, and how far one pixel reaches along each world axis. */
  vec2 at;
  vec2 dx;
  vec2 dy;
  vec2 size;
};

float band(float d, float lo, float hi, float w) {
  return clamp((min(hi, d + 0.5 * w) - max(lo, d - 0.5 * w)) / w, 0.0, 1.0);
}

float rect(Pixel p, vec2 lo, vec2 hi) {
  return band(p.at.x, lo.x, hi.x, p.size.x) * band(p.at.y, lo.y, hi.y, p.size.y);
}

/** A circle's line between two radii. */
float ring(Pixel p, vec2 center, float lo, float hi) {
  vec2 offset = p.at - center;
  float r = max(length(offset), 1e-4);
  vec2 out_ = offset / r;
  return band(r, lo, hi, length(vec2(dot(p.dx, out_), dot(p.dy, out_))) + 1e-5);
}

float whiteLines(Pixel p, float side) {
  float lines = 0.0;

  // Sidelines and baselines, just outside the court.
  float outer = rect(p, vec2(-1.0), vec2(HALF_WIDTH + LINE, HALF_LENGTH + LINE));
  lines = max(lines, outer - rect(p, vec2(-1.0), vec2(HALF_WIDTH, HALF_LENGTH)));

  // Midcourt.
  lines = max(lines, rect(p, vec2(-1.0, -1.0), vec2(HALF_WIDTH, LINE * 0.5)));

  // Lane and free-throw line.
  float lane = rect(p, vec2(-1.0, FREE_THROW_Z), vec2(LANE_X, HALF_LENGTH));
  lines = max(lines, lane - rect(p, vec2(-1.0, FREE_THROW_Z + LINE), vec2(LANE_X - LINE, HALF_LENGTH)));

  // Free-throw circle: solid toward midcourt, dashed toward the basket.
  float circle = ring(p, vec2(0.0, FREE_THROW_Z), FREE_THROW_RADIUS - LINE, FREE_THROW_RADIUS);
  vec2 around = p.at - vec2(0.0, FREE_THROW_Z);
  float arc = atan(max(around.y, 0.0), around.x) / 3.14159265 * 7.0;
  float arcSize = (length(p.dx) + length(p.dy)) / (3.14159265 * FREE_THROW_RADIUS) * 7.0;
  float dash = band(abs(fract(arc) - 0.5), -1.0, 0.25, max(arcSize, 1e-4));
  lines = max(lines, circle * (around.y < 0.0 ? 1.0 : dash));

  // Restricted area: a half circle, then straight to the plane of the backboard.
  float restricted = ring(p, vec2(0.0, RIM_Z), RESTRICTED_RADIUS, RESTRICTED_RADIUS + LINE);
  lines = max(lines, restricted * step(p.at.y, RIM_Z));
  lines = max(lines, rect(p, vec2(RESTRICTED_RADIUS, RIM_Z), vec2(RESTRICTED_RADIUS + LINE, BOARD_Z)));

  // Blocks and marks beside the lane.
  lines = max(lines, rect(p, vec2(LANE_X, BLOCK_FAR_Z), vec2(LANE_X + BLOCK_DEPTH, BLOCK_NEAR_Z)));
  vec3 marks = LANE_MARK_Z;
  for (int i = 0; i < 3; i++) {
    lines = max(lines, rect(p, vec2(LANE_X, marks[i] - LINE), vec2(LANE_X + TICK, marks[i])));
  }

  // Lower defensive box.
  lines = max(lines, rect(p, vec2(BOX_X, HALF_LENGTH - TICK), vec2(BOX_X + LINE, HALF_LENGTH)));
  lines = max(lines, rect(p, vec2(BOX_X, BOX_Z - LINE), vec2(BOX_X + TICK, BOX_Z)));

  // Coach's box, and the substitution box in front of the scorer's table.
  lines = max(lines, rect(p, vec2(HALF_WIDTH - COACH_LENGTH, COACH_Z - LINE), vec2(HALF_WIDTH, COACH_Z)));
  float table = rect(p, vec2(HALF_WIDTH, SUBSTITUTION_Z), vec2(HALF_WIDTH + SUBSTITUTION_LENGTH, SUBSTITUTION_Z + LINE));
  return max(lines, table * step(0.0, side));
}

float threePointLine(Pixel p) {
  // The arc runs a little past the corner, where the straight part already covers it.
  float arc = ring(p, vec2(0.0, RIM_Z), THREE_RADIUS - LINE, THREE_RADIUS);
  arc *= step(p.at.y, THREE_BREAK_Z + 0.01) * band(p.at.x, -1.0, THREE_X, p.size.x);
  return max(arc, rect(p, vec2(THREE_X - LINE, THREE_BREAK_Z), vec2(THREE_X, HALF_LENGTH)));
}

float centerCircles(Pixel p) {
  return max(
    ring(p, vec2(0.0), CENTER_RADIUS - LINE, CENTER_RADIUS),
    ring(p, vec2(0.0), INNER_CIRCLE - LINE, INNER_CIRCLE)
  );
}

float lanePaint(Pixel p) {
  return rect(p, vec2(-1.0, FREE_THROW_Z), vec2(LANE_X, HALF_LENGTH));
}
`;
