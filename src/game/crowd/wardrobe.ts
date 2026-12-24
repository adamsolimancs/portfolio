import { COLOR } from "@/game/core/constants";
import { FACE_COUNT } from "@/game/crowd/atlas";
import { GARMENT, HAIR, LEGS, SLEEVE, type Value } from "@/game/crowd/rig";

export type Random = () => number;

export type Look = {
  garment: Value<typeof GARMENT>;
  sleeve: Value<typeof SLEEVE>;
  /** sRGB hex. */
  top: number;
  second: number;
  legs: Value<typeof LEGS>;
  legColor: number;
  skin: number;
  face: number;
  hair: Value<typeof HAIR>;
  hairColor: number;
  /** Padding of the clothes, 0 to 3. */
  bulk: number;
  /** Brightness of the clothes. New and washed-out blue are not the same blue. */
  wear: number;
  /** Height scale of a 1.75 m body. */
  height: number;
  /** −1 slight, 1 broad. */
  frame: number;
};

export const pick = <T>(random: Random, list: readonly T[]) => list[Math.floor(random() * list.length)];

/** Picks by weight. */
export const draw = <T>(random: Random, table: readonly (readonly [weight: number, value: T])[]) => {
  let roll = random() * table.reduce((sum, [weight]) => sum + weight, 0);
  for (const [weight, value] of table) {
    roll -= weight;
    if (roll <= 0) return value;
  }
  return table[table.length - 1][1];
};

const BLUE = COLOR.blue;
const ORANGE = COLOR.orange;
const WHITE = 0xe9e9e6;
const BLACK = 0x1f2125;

const SKIN = [0xe0b497, 0xd6a281, 0xc99270, 0xb47c58, 0x9c6644, 0x7d4d32, 0x613a25, 0x47291b] as const;
const HAIR_COLORS = [
  [30, 0x15110f],
  [24, 0x2a1b13],
  [18, 0x4a2f1c],
  [9, 0x7a5230],
  [8, 0xb98d55],
  [3, 0x8a3b1c],
  [8, 0x8b8a88],
  [3, 0xd6d3cd],
] as const;

/** [garment color, print color] of Knicks gear. */
const TEAM: readonly (readonly [number, readonly [number, number]])[] = [
  [40, [BLUE, ORANGE]],
  [10, [0x0a4f96, ORANGE]],
  [24, [ORANGE, BLUE]],
  [12, [WHITE, BLUE]],
  [9, [BLACK, ORANGE]],
  [5, [0x8d9197, BLUE]],
];

const EVERYDAY: readonly (readonly [number, number])[] = [
  [20, BLACK],
  [10, 0x303338],
  [12, 0x6a6e75],
  [8, 0x9fa3a8],
  [11, WHITE],
  [9, COLOR.navy],
  [8, 0x3d5a80],
  [4, 0x5b2230],
  [4, 0x4a5138],
  [5, 0xb99a72],
  [3, 0x7c1f24],
  [2, 0x8a5a86],
  [2, 0x2d6b5f],
  [2, 0xd7b9b0],
];

const DRESSY: readonly (readonly [number, number])[] = [
  [18, 0x24262b],
  [14, 0x3b404b],
  [14, 0x24375c],
  [12, 0x777b83],
  [12, 0xb39b7c],
  [11, 0xddd6ca],
  [7, 0x6b4833],
  [6, 0x74222f],
  [6, 0x2c5a4a],
];

const TROUSERS: readonly (readonly [number, readonly [Value<typeof LEGS>, number]])[] = [
  [40, [LEGS.jeans, 0x33496b]],
  [16, [LEGS.jeans, 0x1f2b42]],
  [8, [LEGS.jeans, 0x7f95ad]],
  [24, [LEGS.trousers, 0x1b1c20]],
  [8, [LEGS.trousers, 0x8a775a]],
  [8, [LEGS.trousers, 0x54575d]],
  [4, [LEGS.shorts, 0x26282d]],
];

type Outfit = Pick<Look, "garment" | "sleeve" | "top" | "second" | "bulk">;

const fanJersey = (random: Random): Outfit => {
  const [top, second] = draw(random, TEAM);
  const garment = pick(random, [GARMENT.jersey, GARMENT.jerseyAlt, GARMENT.jerseyClassic]);
  // In New York in the winter the jersey usually goes over something warmer.
  const sleeve = draw(random, [[4, SLEEVE.longContrast], [3, SLEEVE.none], [3, SLEEVE.short]] as const);
  return { garment, sleeve, top, second, bulk: sleeve === SLEEVE.longContrast ? 1 : 0 };
};

const teamHoodie = (random: Random): Outfit => {
  const [top, second] = draw(random, TEAM);
  return { garment: pick(random, [GARMENT.hoodieCity, GARMENT.hoodieTeam]), sleeve: SLEEVE.long, top, second, bulk: 2 };
};

const teamTee = (random: Random): Outfit => {
  const [top, second] = draw(random, TEAM);
  return { garment: GARMENT.teeCity, sleeve: SLEEVE.short, top, second, bulk: 0 };
};

const plain =
  (garment: Outfit["garment"], sleeve: Outfit["sleeve"], bulk: number, palette = EVERYDAY) =>
  (random: Random): Outfit => ({ garment, sleeve, top: draw(random, palette), second: draw(random, palette), bulk });

const STANDS_OUTFITS: readonly (readonly [number, (random: Random) => Outfit])[] = [
  [22, fanJersey],
  [15, teamHoodie],
  [9, teamTee],
  [11, plain(GARMENT.tee, SLEEVE.short, 0)],
  [15, plain(GARMENT.sweater, SLEEVE.long, 1)],
  [12, plain(GARMENT.openJacket, SLEEVE.long, 2)],
  [6, plain(GARMENT.puffer, SLEEVE.long, 3)],
  [4, plain(GARMENT.flannel, SLEEVE.long, 1)],
  [3, plain(GARMENT.stripes, SLEEVE.long, 0)],
  [2, plain(GARMENT.suit, SLEEVE.shirtCuff, 1, DRESSY)],
  [3, (random) => ({ garment: GARMENT.varsity, sleeve: SLEEVE.longContrast, top: pick(random, [BLUE, BLACK, COLOR.navy]), second: pick(random, [ORANGE, WHITE]), bulk: 2 })],
];

const COURTSIDE_OUTFITS: readonly (readonly [number, (random: Random) => Outfit])[] = [
  [24, plain(GARMENT.openJacket, SLEEVE.long, 1, DRESSY)],
  [16, plain(GARMENT.suit, SLEEVE.shirtCuff, 1, DRESSY)],
  [14, plain(GARMENT.sweater, SLEEVE.long, 1, DRESSY)],
  [10, teamHoodie],
  [9, fanJersey],
  [7, plain(GARMENT.puffer, SLEEVE.long, 3, DRESSY)],
  [5, (random) => ({ garment: GARMENT.varsity, sleeve: SLEEVE.longContrast, top: pick(random, [BLUE, BLACK]), second: pick(random, [ORANGE, WHITE]), bulk: 2 })],
];

type Body = Pick<Look, "skin" | "face" | "hair" | "hairColor" | "height" | "frame" | "wear">;

const SHORT_HAIR = [[34, HAIR.short], [18, HAIR.buzz], [8, HAIR.curly], [9, HAIR.bald]] as const;
const LONG_HAIR = [[46, HAIR.long], [16, HAIR.bob], [14, HAIR.ponytail], [9, HAIR.curly]] as const;
const HATS = [[60, HAIR.cap], [14, HAIR.capBack], [26, HAIR.beanie]] as const;
const FACES_SHAVED = [0, 5, 7] as const;
const FACES_BEARD = [1, 1, 2, 6] as const;
const FACES_LONG_HAIR = [3, 4, 3, 4, 5] as const;

/** Face, hair, skin and build. `hats` is the share of people wearing one. */
const person = (random: Random, hats: number): Body & { longHair: boolean } => {
  const longHair = random() < 0.42;
  const tone = Math.min(SKIN.length - 1, Math.floor(random() ** 1.15 * SKIN.length));
  // The darker the skin, the more the choice leans to the dark end of the hair table.
  const hairColor = tone > 4 ? pick(random, [0x15110f, 0x15110f, 0x1f1612, 0x2a1b13, 0x8b8a88]) : draw(random, HAIR_COLORS);
  const hat = random() < hats;
  const face = longHair ? pick(random, FACES_LONG_HAIR) : pick(random, random() < 0.45 ? FACES_BEARD : FACES_SHAVED);
  return {
    skin: SKIN[tone],
    face: Math.min(FACE_COUNT - 1, face),
    hair: hat ? draw(random, HATS) : draw(random, longHair ? LONG_HAIR : SHORT_HAIR),
    hairColor: hat ? draw(random, [[36, BLUE], [22, ORANGE], [24, BLACK], [8, COLOR.navy], [7, 0x6a6e75], [5, WHITE]] as const) : hairColor,
    wear: 0.62 + random() * 0.42,
    longHair,
    height: (longHair ? 0.945 : 1.01) + (random() + random() - 1) * 0.075,
    frame: Math.max(-1, Math.min(1, (longHair ? -0.55 : 0.2) + (random() + random() - 1) * 0.75)),
  };
};

export const standsLook = (random: Random): Look => {
  const [legs, legColor] = draw(random, TROUSERS);
  const look = { ...person(random, 0.27), ...draw(random, STANDS_OUTFITS)(random), legs, legColor };
  if (random() < 0.06) {
    look.height = 0.66 + random() * 0.18;
    look.frame = -0.6;
    look.face = pick(random, [0, 3]);
  }
  return look;
};

export const courtsideLook = (random: Random): Look => {
  const [legs, legColor] = draw(random, [
    [30, [LEGS.trousers, 0x23252b]],
    [16, [LEGS.trousers, 0x474c56]],
    [14, [LEGS.trousers, 0xa69478]],
    [22, [LEGS.jeans, 0x26365a]],
    [18, [LEGS.jeans, 0x51698d]],
  ] as const);
  const { longHair, ...body } = person(random, 0.12);
  const evening = longHair && random() < 0.3;
  const outfit = evening ? plain(GARMENT.dress, SLEEVE.none, 0, DRESSY) : draw(random, COURTSIDE_OUTFITS);
  return { ...body, ...outfit(random), legs, legColor };
};

/** `coach` is a member of the staff in a quarter-zip or jacket. */
export const benchLook = (random: Random, home: boolean, coach: boolean): Look => {
  const base = person(random, 0);
  if (coach) {
    return {
      ...base,
      garment: pick(random, [GARMENT.suit, GARMENT.sweater]),
      sleeve: SLEEVE.long,
      top: home ? 0x14233f : 0x2b2d33,
      second: WHITE,
      legs: LEGS.trousers,
      legColor: 0x1a1b1f,
      bulk: 1,
      frame: 0.3,
    };
  }
  return {
    ...base,
    hair: draw(random, [[4, HAIR.short], [4, HAIR.buzz], [2, HAIR.curly], [1, HAIR.bald]] as const),
    hairColor: 0x15110f,
    face: pick(random, [0, 1, 2, 6]),
    garment: home ? GARMENT.warmup : GARMENT.openJacket,
    sleeve: random() < 0.6 ? SLEEVE.long : SLEEVE.short,
    top: home ? BLUE : 0xc9ccd1,
    second: home ? ORANGE : 0x3a3d44,
    legs: random() < 0.55 ? LEGS.shorts : LEGS.trousers,
    legColor: home ? 0x07579a : 0x3a3d44,
    bulk: 1,
    height: 1.1 + random() * 0.09,
    frame: 0.35 + random() * 0.4,
  };
};

export const officialLook = (random: Random): Look => ({
  ...person(random, 0),
  garment: pick(random, [GARMENT.suit, GARMENT.sweater, GARMENT.suit]),
  sleeve: SLEEVE.shirtCuff,
  top: pick(random, [0x1a1c21, 0x24314a, 0x4a4d54]),
  second: WHITE,
  legs: LEGS.trousers,
  legColor: 0x17181c,
  bulk: 1,
});

export const photographerLook = (random: Random): Look => ({
  ...person(random, 0.35),
  hairColor: pick(random, [0x15110f, 0x2a1b13, 0x4a2f1c]),
  garment: pick(random, [GARMENT.tee, GARMENT.sweater, GARMENT.openJacket]),
  sleeve: SLEEVE.long,
  top: pick(random, [0x141518, 0x1d2026, 0x2f333a]),
  second: 0x4b4f57,
  legs: LEGS.trousers,
  legColor: pick(random, [0x17181c, 0x3a3f36, 0x2a3448]),
  bulk: 1,
});
