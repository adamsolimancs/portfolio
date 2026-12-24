import { CylinderGeometry, Mesh, MeshStandardMaterial } from "three";

import { COLOR } from "@/game/core/constants";
import { SCORER_X } from "@/game/core/seating";
import { createBin } from "@/game/court/bin";
import { box, merge, pad, paint, tube } from "@/game/court/geometry";

const WHITE = 0xf1efe8;
const STEEL = 0x4a4e56;
/** Just past the last bench chair. */
const CART_Z = 13.75;
const CART_X = SCORER_X + 0.35;
const TOP = 0.62;

/** A water cooler with a white lid, a spigot and a stack of cups beside it. */
const createCooler = (x: number, z: number) => [
  paint(new CylinderGeometry(0.17, 0.155, 0.4, 18).translate(x, TOP + 0.2, z), COLOR.orange),
  paint(new CylinderGeometry(0.182, 0.182, 0.05, 18).translate(x, TOP + 0.425, z), WHITE),
  pad([0.05, 0.04, 0.05], [x - 0.175, TOP + 0.07, z], WHITE, 0.01, 1),
];

const createCart = (z: number) => {
  const parts = [
    pad([0.5, 0.035, 1.05], [CART_X, TOP - 0.018, z], STEEL, 0.012, 1),
    pad([0.46, 0.03, 1.0], [CART_X, 0.2, z], STEEL, 0.012, 1),
    ...createCooler(CART_X, z - 0.27),
    ...createCooler(CART_X, z + 0.2),
    paint(new CylinderGeometry(0.036, 0.028, 0.24, 10).translate(CART_X - 0.13, TOP + 0.12, z + 0.45), WHITE),
    box([0.3, 0.09, 0.42], [CART_X, 0.26, z], WHITE),
  ];
  for (const x of [-0.21, 0.21]) {
    for (const side of [-0.48, 0.48]) {
      parts.push(tube([CART_X + x, 0.02, z + side], [CART_X + x, TOP - 0.02, z + side], 0.014, STEEL, 6));
    }
  }
  return parts;
};

export const createCoolers = () => {
  const bin = createBin();
  const object = new Mesh(
    bin.add(merge([...createCart(CART_Z), ...createCart(-CART_Z)])),
    bin.add(new MeshStandardMaterial({ vertexColors: true, roughness: 0.45 })),
  );
  object.name = "water coolers";
  object.castShadow = true;
  object.receiveShadow = true;
  return { object, dispose: () => bin.dispose() };
};
