import { Color } from "three";

import { COLOR } from "@/game/core/constants";
import type { Quality } from "@/game/core/quality";
import { createRandom } from "@/game/core/random";
import { buildFloorSeats, buildSeats, ROWS, type FloorRole, type Seat } from "@/game/core/seating";
import { SIGN_COUNT } from "@/game/crowd/atlas";
import { PROP, ROLE, type Value } from "@/game/crowd/rig";
import {
  benchLook,
  courtsideLook,
  draw,
  officialLook,
  photographerLook,
  pick,
  standsLook,
  type Look,
  type Random,
} from "@/game/crowd/wardrobe";

export type Person = Look & {
  x: number;
  y: number;
  z: number;
  heading: number;
  /** Position around the bowl, or −4 for people who do not take part in the wave. */
  u: number;
  seed: number;
  role: Value<typeof ROLE>;
  prop: Value<typeof PROP>;
  /** Which way this person turns to talk: −1, 0 or 1. */
  chat: -1 | 0 | 1;
};

/** A person in the bowl, with the seat they were given. */
export type Spectator = Person & { seat: Seat };

const STANDS_PROPS = [
  [79.4, PROP.none],
  [5, PROP.towel],
  [1.6, PROP.foam],
  [8, PROP.phone],
  [5, PROP.cup],
  [0.9, PROP.sign],
] as const;

/**
 * Chance that a seat is taken. The average is `density`, but empty seats go where they show least:
 * high up and away from the basket everyone looks at.
 */
const seatChance = (seat: Seat, density: number) => {
  const height = (seat.tier === "lower" ? seat.row : 22 + seat.row) / (ROWS.length - 1);
  const behind = seat.z / 60;
  const weight = 1.35 - height * 0.75 - behind * 0.6;
  return density > 0.9 ? density : Math.min(0.98, density * weight);
};

export const seatSpectators = (quality: Quality): Spectator[] => {
  const random = createRandom(1946);
  const people: Spectator[] = [];
  let previous: Spectator | null = null;
  for (const seat of buildSeats()) {
    const look = standsLook(random);
    const roll = random();
    const jitter = (random() - 0.5) * 0.07;
    const prop = draw(random, STANDS_PROPS);
    const next: Spectator = {
      ...look,
      seat,
      x: seat.x + Math.cos(seat.heading) * jitter,
      y: seat.y,
      z: seat.z - Math.sin(seat.heading) * jitter,
      heading: seat.heading + (random() - 0.5) * 0.12,
      u: seat.u,
      seed: random(),
      role: ROLE.fan,
      // The lowest tier saves the triangles of things too small to see on a phone.
      prop: quality.tier === "low" && (seat.tier === "upper" || prop === PROP.cup) ? PROP.none : prop,
      chat: 0,
    };
    const talks = random() < 0.07;
    if (roll > seatChance(seat, quality.crowdDensity)) {
      previous = null;
      continue;
    }
    // Neighbors sit in order of u, which puts the next person on the previous one's left.
    if (talks && previous && previous.chat === 0) {
      previous.chat = -1;
      next.chat = 1;
    }
    people.push(next);
    previous = next;
  }
  return people;
};

const COURTSIDE_PROPS = [
  [74, PROP.none],
  [13, PROP.phone],
  [10, PROP.cup],
  [3, PROP.towel],
] as const;

const FLOOR_ROLES: Record<FloorRole, Value<typeof ROLE>> = {
  courtside: ROLE.courtside,
  bench: ROLE.bench,
  scorer: ROLE.official,
  photographer: ROLE.photographer,
};

const floorLook = (random: Random, role: FloorRole, home: boolean, coach: boolean) => {
  if (role === "bench") return benchLook(random, home, coach);
  if (role === "scorer") return officialLook(random);
  if (role === "photographer") return photographerLook(random);
  return courtsideLook(random);
};

export const seatFloorPeople = (): Person[] => {
  const random = createRandom(4);
  return buildFloorSeats().flatMap(({ x, z, heading, role }) => {
    // The home bench is the one next to the basket you shoot at. The seats by the table are for coaches.
    const home = z < 0;
    const coach = role === "bench" && Math.abs(z) < 7.5;
    const look = floorLook(random, role, home, coach);
    let prop: Person["prop"] = PROP.none;
    if (role === "courtside") prop = draw(random, COURTSIDE_PROPS);
    else if (role === "photographer") prop = PROP.camera;
    else if (role === "bench" && home && !coach && random() < 0.55) prop = PROP.towel;
    const person: Person = {
      ...look,
      x: x + (random() - 0.5) * 0.05,
      y: 0,
      z: z + (random() - 0.5) * 0.05,
      heading: heading + (random() - 0.5) * 0.16,
      u: -4,
      seed: random(),
      role: role === "bench" && !home ? ROLE.visitor : FLOOR_ROLES[role],
      prop,
      chat: role === "courtside" && random() < 0.16 ? pick(random, [-1, 1] as const) : 0,
    };
    const empty = role === "courtside" && random() < 0.03;
    return empty ? [] : [person];
  });
};

/** The same person as an instance of the thing they hold: `top` and `second` become its colors. */
export const asProp = <T extends Person>(person: T): T => {
  const random = createRandom(Math.floor(person.seed * 1e6));
  const colors = { wear: 1, top: person.top, second: person.second, legColor: person.legColor, garment: person.garment };
  if (person.prop === PROP.towel) {
    colors.top = person.role === ROLE.bench ? 0xf1f1ee : pick(random, [COLOR.orange, COLOR.orange, COLOR.blue, 0xf1f1ee]);
  } else if (person.prop === PROP.foam) {
    colors.top = random() < 0.6 ? COLOR.orange : COLOR.blue;
  } else if (person.prop === PROP.cup) {
    colors.top = pick(random, [0xf1f1ee, COLOR.blue, 0xb3222a]);
  } else if (person.prop === PROP.phone) {
    colors.second = 0x101114;
  } else if (person.prop === PROP.camera) {
    colors.top = 0x17181b;
  } else if (person.prop === PROP.sign) {
    const board = pick(random, [0xf3f1ea, 0xf3f1ea, 0xf3f1ea, 0xf0c22b, COLOR.orange]);
    colors.top = board;
    colors.second = board === COLOR.orange ? 0x0c2f66 : 0x1450a0;
    colors.legColor = board === COLOR.orange ? 0xf3f1ea : 0xd9541e;
    colors.garment = Math.floor(random() * SIGN_COUNT) as Person["garment"];
  }
  return { ...person, ...colors };
};

const color = new Color();

/** Linear color as a byte triple of square roots. The shader squares it again. */
const packColor = (hex: number, brightness: number, out: Uint8Array, at: number) => {
  color.set(hex).multiplyScalar(brightness);
  out[at] = Math.min(255, Math.round(Math.sqrt(color.r) * 255));
  out[at + 1] = Math.min(255, Math.round(Math.sqrt(color.g) * 255));
  out[at + 2] = Math.min(255, Math.round(Math.sqrt(color.b) * 255));
};

export const FLOATS_PER_PERSON = 8;
export const BYTES_PER_PERSON = 20;

/** Writes one person into the instance buffers, relative to the origin of their chunk. */
export const packPerson = (
  person: Person,
  origin: { x: number; y: number; z: number },
  floats: Float32Array,
  bytes: Uint8Array,
  index: number,
) => {
  floats.set(
    [
      person.x - origin.x,
      person.y - origin.y,
      person.z - origin.z,
      person.heading,
      person.height,
      person.frame,
      person.seed,
      person.u,
    ],
    index * FLOATS_PER_PERSON,
  );
  const at = index * BYTES_PER_PERSON;
  const slots: [hex: number, brightness: number, low: number, high: number][] = [
    [person.top, person.wear, person.garment, person.sleeve],
    [person.second, person.wear, person.prop, person.role],
    [person.legColor, person.wear, person.legs, person.chat + 1],
    [person.skin, 1, person.face, person.bulk],
    [person.hairColor, 1, person.hair, 0],
  ];
  slots.forEach(([hex, brightness, low, high], slot) => {
    packColor(hex, brightness, bytes, at + slot * 4);
    bytes[at + slot * 4 + 3] = low + high * 16;
  });
};
