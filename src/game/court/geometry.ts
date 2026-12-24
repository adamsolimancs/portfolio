import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Matrix4,
  Quaternion,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export type Triple = [number, number, number];

const UP = new Vector3(0, 1, 0);

/** Stores one color on every vertex, so parts of different colors can share a draw call. */
export const paint = (geometry: BufferGeometry, hex: number): BufferGeometry => {
  const color = new Color(hex);
  const count = geometry.attributes.position.count;
  const values = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) color.toArray(values, i * 3);
  geometry.setAttribute("color", new Float32BufferAttribute(values, 3));
  return geometry;
};

export const box = (size: Triple, at: Triple, hex: number) =>
  paint(new BoxGeometry(...size).translate(...at), hex);

/** A box with soft edges, for vinyl pads and molded cases. */
export const pad = (size: Triple, at: Triple, hex: number, radius = 0.03, segments = 2) =>
  paint(
    new RoundedBoxGeometry(...size, segments, Math.min(radius, Math.min(...size) / 2.01)).translate(...at),
    hex,
  );

/** Matrix that stands a unit-Y shape between two points. */
const between = (from: Triple, to: Triple) => {
  const a = new Vector3(...from);
  const b = new Vector3(...to);
  const direction = b.clone().sub(a).normalize();
  const middle = a.add(b).multiplyScalar(0.5);
  return new Matrix4().compose(middle, new Quaternion().setFromUnitVectors(UP, direction), new Vector3(1, 1, 1));
};

const distance = (from: Triple, to: Triple) => new Vector3(...from).distanceTo(new Vector3(...to));

export const tube = (from: Triple, to: Triple, radius: number, hex: number, sides = 10) =>
  paint(
    new CylinderGeometry(radius, radius, distance(from, to), sides).applyMatrix4(between(from, to)),
    hex,
  );

/** A rectangular beam. Only for beams that lie in a plane of constant x, where it cannot twist. */
export const beam = (from: Triple, to: Triple, width: number, depth: number, hex: number, radius = 0.02) =>
  paint(
    new RoundedBoxGeometry(width, distance(from, to), depth, 2, radius).applyMatrix4(between(from, to)),
    hex,
  );

/** Merges painted parts and frees the originals. */
export const merge = (parts: BufferGeometry[]) => {
  const flat = parts.map((part) => (part.index ? part.toNonIndexed() : part));
  const merged = mergeGeometries(flat);
  parts.forEach((part) => part.dispose());
  flat.forEach((part) => part.dispose());
  return merged;
};
