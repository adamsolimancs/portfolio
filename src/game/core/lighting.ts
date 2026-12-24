import {
  BoxGeometry,
  Color,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  BackSide,
  Scene,
  SpotLight,
  type WebGLRenderer,
} from "three";

import { COURT } from "@/game/core/constants";
import type { Quality } from "@/game/core/quality";

/**
 * The Garden lights its floor like a stage: the court is bright and the crowd sits in the dark.
 * Four corner spots carry that look. Their cones end around the first rows.
 */
export const createLights = (quality: Quality) => {
  const group = new Group();
  group.name = "lights";

  const hemisphere = new HemisphereLight(0x8fa6d8, 0x6b4a2c, 0.32);
  group.add(hemisphere);

  const rigs: [number, number, number, boolean][] = [
    [-10, 15, 1.15, true],
    [10, -15, 1.15, quality.tier === "high"],
    [10, 15, 0.8, false],
    [-10, -15, 0.8, false],
  ];
  for (const [x, z, level, shadow] of rigs) {
    const spot = new SpotLight(0xfff3e0, level * 470, 0, 0.62, 0.55, 2);
    spot.position.set(x, 19.5, z);
    spot.target.position.set(-x * 0.12, 0, z * 0.42);
    if (shadow) {
      spot.castShadow = true;
      spot.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
      spot.shadow.camera.near = 8;
      spot.shadow.camera.far = 34;
      spot.shadow.bias = -0.0002;
      spot.shadow.normalBias = 0.02;
      spot.shadow.radius = 4;
    }
    group.add(spot, spot.target);
  }

  // Lights only reach cameras that share a layer with them.
  group.traverse((node) => node.layers.enableAll());
  return group;
};

/** A dark room with bright panels overhead, blurred into an environment map for reflections. */
export const createEnvironment = (renderer: WebGLRenderer) => {
  const room = new Scene();
  const box = new BoxGeometry(1, 1, 1);
  const paint = (color: number, level: number) => {
    const material = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(level) });
    materials.push(material);
    return material;
  };
  const materials: MeshBasicMaterial[] = [];
  const add = (material: MeshBasicMaterial, scale: [number, number, number], at: [number, number, number]) => {
    const mesh = new Mesh(box, material);
    mesh.scale.set(...scale);
    mesh.position.set(...at);
    room.add(mesh);
  };

  const shell = paint(0x1a2236, 0.35);
  shell.side = BackSide;
  add(shell, [90, 40, 110], [0, 18, 0]);
  add(paint(0xc99557, 0.55), [COURT.halfWidth * 2, 0.1, COURT.halfLength * 2], [0, -1.5, 0]);
  const lamp = paint(0xfff0dc, 26);
  for (const x of [-11, 11]) for (const z of [-16, -5, 5, 16]) add(lamp, [3.2, 0.3, 1.4], [x, 18, z]);
  const screen = paint(0x7fb2ff, 2.4);
  add(screen, [7, 4, 5], [0, 13, 0]);
  add(paint(0x1d6fe0, 1.6), [0.2, 0.9, 80], [-34, 9, 0]);
  add(paint(0x1d6fe0, 1.6), [0.2, 0.9, 80], [34, 9, 0]);
  // Blue behind the baskets too: orange here turned the blue baselines purple.
  add(paint(0x1d6fe0, 1.2), [60, 0.9, 0.2], [0, 9, -44]);
  add(paint(0x1d6fe0, 1.2), [60, 0.9, 0.2], [0, 9, 44]);

  const generator = new PMREMGenerator(renderer);
  const target = generator.fromScene(room, 0.02, 0.1, 200);
  generator.dispose();
  box.dispose();
  materials.forEach((material) => material.dispose());
  return target;
};
