import {
  Box3,
  type BufferGeometry,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  type Material,
  Mesh,
  Sphere,
  Vector3,
} from "three";

import { BYTES_PER_PERSON, FLOATS_PER_PERSON, packPerson, type Person } from "@/game/crowd/people";

const COLOR_SLOTS = ["aTop", "aSecond", "aLegs", "aSkin", "aHair"];

/** One shape for the group, used while the camera is closer than `within` meters. */
export type Level = { shape: BufferGeometry; within: number };

/** A group of people drawn in one call. */
export type Chunk = {
  mesh: Mesh<InstancedBufferGeometry>;
  size: number;
  /** Picks the shape that fits the distance to the camera. */
  chooseDetail: (eye: Vector3) => void;
  dispose: () => void;
};

/** A shape stays a little longer than it takes to appear, so it cannot flicker back and forth. */
const STICKY = 1.2;

/** `levels` run from the most detailed shape to the simplest, which has no distance limit. */
export const createChunk = (people: Person[], levels: Level[], material: Material): Chunk => {
  const box = new Box3();
  const corner = new Vector3();
  for (const { x, y, z } of people) {
    box.expandByPoint(corner.set(x - 0.8, y, z - 0.8));
    box.expandByPoint(corner.set(x + 0.8, y + 2.6, z + 0.8));
  }
  const sphere = box.getBoundingSphere(new Sphere());
  // Seats are stored relative to the middle, so the renderer can sort chunks front to back.
  const origin = sphere.center.clone();

  const floats = new Float32Array(people.length * FLOATS_PER_PERSON);
  const bytes = new Uint8Array(people.length * BYTES_PER_PERSON);
  people.forEach((person, i) => packPerson(person, origin, floats, bytes, i));
  const placement = new InstancedInterleavedBuffer(floats, FLOATS_PER_PERSON);
  const colors = new InstancedInterleavedBuffer(bytes, BYTES_PER_PERSON);

  const geometries = levels.map(({ shape }) => {
    const geometry = new InstancedBufferGeometry();
    geometry.setIndex(shape.index);
    for (const [name, attribute] of Object.entries(shape.attributes)) geometry.setAttribute(name, attribute);
    geometry.setAttribute("aSeat", new InterleavedBufferAttribute(placement, 4, 0));
    geometry.setAttribute("aBody", new InterleavedBufferAttribute(placement, 4, 4));
    COLOR_SLOTS.forEach((name, slot) =>
      geometry.setAttribute(name, new InterleavedBufferAttribute(colors, 4, slot * 4, true)),
    );
    geometry.instanceCount = people.length;
    geometry.boundingSphere = new Sphere(new Vector3(), sphere.radius);
    return geometry;
  });

  const mesh = new Mesh(geometries[geometries.length - 1], material);
  mesh.position.copy(origin);
  mesh.updateMatrixWorld();
  mesh.matrixAutoUpdate = false;
  let current = levels.length - 1;
  return {
    mesh,
    size: people.length,
    chooseDetail(eye) {
      const distance = eye.distanceTo(sphere.center) - sphere.radius * 0.7;
      const next = levels.findIndex(({ within }, i) => distance < within + (i >= current ? STICKY : 0));
      if (next === current) return;
      current = next;
      mesh.geometry = geometries[next];
    },
    dispose: () => geometries.forEach((geometry) => geometry.dispose()),
  };
};
