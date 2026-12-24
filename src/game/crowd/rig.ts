/**
 * The one skeleton every spectator shares. The geometry is built around it in TypeScript and the
 * vertex shader poses it, so both read their numbers from here.
 *
 * Body space is a 1.75 m person facing −Z with the feet at y = 0. Limbs are modelled on the right
 * side with y running down the limb, and mirrored by the shader.
 */
export const BONE = {
  chest: 0,
  head: 1,
  upperArm: 2,
  forearm: 3,
  thigh: 4,
  shin: 5,
  foot: 6,
  /** Poster held between both hands. */
  sign: 7,
  /** Object in the right hand that stays upright. */
  held: 8,
  /** Towel trailing from the right hand. x runs along the cloth, y across it. */
  cloth: 9,
} as const;

/** What a vertex is made of. The shader picks colors and an atlas cell from it. */
export const PART = {
  torso: 0,
  arm: 1,
  skin: 2,
  face: 3,
  hair: 4,
  leg: 5,
  shoe: 6,
  collar: 7,
  plain: 8,
  trim: 9,
  screen: 10,
  poster: 11,
} as const;

export const ROLE = { fan: 0, courtside: 1, bench: 2, visitor: 3, official: 4, photographer: 5 } as const;
export const PROP = { none: 0, towel: 1, foam: 2, phone: 3, cup: 4, sign: 5, camera: 6 } as const;
export const HAIR = {
  short: 0,
  buzz: 1,
  long: 2,
  bob: 3,
  curly: 4,
  cap: 5,
  beanie: 6,
  bald: 7,
  ponytail: 8,
  capBack: 9,
} as const;
/** How a garment covers the arms. */
export const SLEEVE = { long: 0, short: 1, none: 2, longContrast: 3, shirtCuff: 4 } as const;
export const LEGS = { trousers: 0, jeans: 1, shorts: 2 } as const;

export type Value<T> = T[keyof T];

/** In the order of their drawings in the atlas. */
export const GARMENT = {
  jersey: 0,
  jerseyAlt: 1,
  jerseyClassic: 2,
  hoodieCity: 3,
  hoodieTeam: 4,
  teeCity: 5,
  tee: 6,
  sweater: 7,
  openJacket: 8,
  suit: 9,
  puffer: 10,
  flannel: 11,
  varsity: 12,
  stripes: 13,
  warmup: 14,
  dress: 15,
} as const;

export const BODY = {
  /** Hip joint above the floor when standing. */
  hip: 0.93,
  /** Hip joint above the seat cushion. */
  hipOnSeat: 0.085,
  seat: 0.45,
  thigh: 0.44,
  shin: 0.42,
  ankle: 0.07,
  hipX: 0.088,
  /** Waist above the hip joint. The chest turns around the waist. */
  waist: 0.1,
  shoulderX: 0.18,
  shoulderY: 0.338,
  neck: 0.42,
  upperArm: 0.28,
  /** Elbow to the middle of the palm. */
  forearm: 0.33,
  headY: 0.15,
} as const;

/** Radii of the skull, used for the head mesh and for the hair that wraps it. */
export const SKULL = { x: 0.082, y: 0.121, z: 0.104 } as const;

const glslNumber = (value: number) => (Number.isInteger(value) ? value.toFixed(1) : String(value));

const defineInts = (prefix: string, table: Record<string, number>) =>
  Object.entries(table).map(([name, value]) => `#define ${prefix}_${name.toUpperCase()} ${value}`);

/** The tables above as GLSL defines, for example BONE_FOREARM and BODY_HIPX. */
export const RIG_GLSL = [
  ...defineInts("BONE", BONE),
  ...defineInts("PART", PART),
  ...defineInts("ROLE", ROLE),
  ...defineInts("PROP", PROP),
  ...defineInts("HAIR", HAIR),
  ...defineInts("GARMENT", GARMENT),
  ...defineInts("SLEEVE", SLEEVE),
  ...defineInts("LEGS", LEGS),
  ...Object.entries(BODY).map(([name, value]) => `#define BODY_${name.toUpperCase()} ${glslNumber(value)}`),
  `#define SKULL vec3(${glslNumber(SKULL.x)}, ${glslNumber(SKULL.y)}, ${glslNumber(SKULL.z)})`,
].join("\n");
