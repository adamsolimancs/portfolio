import { BufferGeometry, CanvasTexture, Float32BufferAttribute, SRGBColorSpace, Vector3 } from "three";

import { BALL_RADIUS } from "@/game/core/constants";
import { createRandom } from "@/game/core/random";
import { clamp, lerp, ramp } from "@/game/player/math";
import { drawLettering } from "@/game/player/lettering";

/**
 * The ball is a cube blown up into a sphere. Six square faces keep the leather grain even all the way around, where a
 * globe mapping would pinch it at the poles. Each face owns one cell of a 3 × 2 atlas.
 */
const FACES = [
  { axis: new Vector3(1, 0, 0), u: new Vector3(0, 0, -1), v: new Vector3(0, 1, 0) },
  { axis: new Vector3(-1, 0, 0), u: new Vector3(0, 0, 1), v: new Vector3(0, 1, 0) },
  { axis: new Vector3(0, 1, 0), u: new Vector3(1, 0, 0), v: new Vector3(0, 0, -1) },
  { axis: new Vector3(0, -1, 0), u: new Vector3(1, 0, 0), v: new Vector3(0, 0, 1) },
  { axis: new Vector3(0, 0, 1), u: new Vector3(1, 0, 0), v: new Vector3(0, 1, 0) },
  { axis: new Vector3(0, 0, -1), u: new Vector3(-1, 0, 0), v: new Vector3(0, 1, 0) },
];
const CELL = 256;
/** Texels around each face that repeat what lies past its edge, so filtering never picks up a neighbor cell. */
const GUTTER = 6;
const REACH = CELL / (CELL - GUTTER * 2);

/** Direction for a face position from −1 to 1. The tangent spaces the grid evenly over the sphere. */
const direction = (face: number, s: number, t: number, out: Vector3) => {
  const { axis, u, v } = FACES[face];
  return out
    .copy(axis)
    .addScaledVector(u, Math.tan((s * Math.PI) / 4))
    .addScaledVector(v, Math.tan((t * Math.PI) / 4))
    .normalize();
};

export const createBallGeometry = (segments: number) => {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const point = new Vector3();
  FACES.forEach((_, face) => {
    const first = positions.length / 3;
    for (let j = 0; j <= segments; j++) {
      for (let i = 0; i <= segments; i++) {
        const s = (i / segments) * 2 - 1;
        const t = (j / segments) * 2 - 1;
        direction(face, s, t, point);
        normals.push(point.x, point.y, point.z);
        positions.push(point.x * BALL_RADIUS, point.y * BALL_RADIUS, point.z * BALL_RADIUS);
        uvs.push(((face % 3) + 0.5 + s / REACH / 2) / 3, 1 - (Math.floor(face / 3) + 0.5 - t / REACH / 2) / 2);
        if (i === segments || j === segments) continue;
        const a = first + j * (segments + 1) + i;
        const b = a + segments + 1;
        index.push(a, a + 1, b + 1, a, b + 1, b);
      }
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  return geometry;
};

/**
 * Distance in meters to the nearest seam. Eight panels: two great circles, plus a closed curve around each side that
 * comes closest to the middle at the front and back and swings wide over the top.
 */
const seamDistance = ({ x, y, z }: Vector3) => {
  const ring = Math.max(1e-3, Math.hypot(y, z));
  const around = Math.atan2(y, z) * 2;
  const curve = Math.abs(x) - (0.62 - 0.17 * Math.cos(around));
  const slope = Math.hypot(ring, (0.34 * Math.sin(around)) / ring);
  return Math.min(Math.abs(x), Math.abs(y), Math.abs(curve) / slope) * BALL_RADIUS;
};

/** A tile of rounded pebbles that repeats, as heights from 0 to 1. */
const createPebbles = (size: number, across: number) => {
  const random = createRandom(31);
  const centers = Array.from({ length: across * across }, (_, i) => [((i % across) + 0.5 + (random() - 0.5) * 0.7) / across, (Math.floor(i / across) + 0.5 + (random() - 0.5) * 0.7) / across]);
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [px, py] = [(x + 0.5) / size, (y + 0.5) / size];
      const [cx, cy] = [Math.floor(px * across), Math.floor(py * across)];
      let nearest = 9;
      let second = 9;
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const [qx, qy] = centers[((cy + j + across) % across) * across + ((cx + i + across) % across)];
          const dx = px - qx - Math.round(px - qx);
          const dy = py - qy - Math.round(py - qy);
          const d = Math.hypot(dx, dy) * across;
          if (d < nearest) [second, nearest] = [nearest, d];
          else if (d < second) second = d;
        }
      }
      heights[y * size + x] = ramp(second - nearest, 0, 0.55);
    }
  }
  return heights;
};

export const createLeatherTextures = (anisotropy: number) => {
  const [width, height] = [CELL * 3, CELL * 2];
  const canvases = [0, 1, 2].map(() => Object.assign(document.createElement("canvas"), { width, height }));
  const [color, normal, rough] = canvases.map((canvas) => canvas.getContext("2d")!);
  const images = [color, normal, rough].map((g) => g.createImageData(width, height));
  const pebbles = createPebbles(CELL / 2, 22);
  const heights = new Float32Array(CELL * CELL);
  const seams = new Float32Array(CELL * CELL);
  const point = new Vector3();

  FACES.forEach((_, face) => {
    const [left, top] = [(face % 3) * CELL, Math.floor(face / 3) * CELL];
    for (let y = 0; y < CELL; y++) {
      for (let x = 0; x < CELL; x++) {
        direction(face, (((x + 0.5) / CELL) * 2 - 1) * REACH, (1 - ((y + 0.5) / CELL) * 2) * REACH, point);
        const seam = 1 - ramp(seamDistance(point), 0.0021, 0.0036);
        const pebble = pebbles[(y % (CELL / 2)) * (CELL / 2) + (x % (CELL / 2))];
        seams[y * CELL + x] = seam;
        heights[y * CELL + x] = lerp(pebble, -1.6, seam);
      }
    }
    for (let y = 0; y < CELL; y++) {
      for (let x = 0; x < CELL; x++) {
        const at = y * CELL + x;
        const to = ((top + y) * width + left + x) * 4;
        const seam = seams[at];
        const pebble = clamp(heights[at]);
        // Worn leather is lighter where hands polish the pebbles and darker in between.
        const tone = lerp(0.72, 1.04, pebble);
        const set = (image: number, r: number, g: number, b: number) => images[image].data.set([r, g, b, 255], to);
        set(0, lerp(205 * tone, 17, seam), lerp(98 * tone, 14, seam), lerp(42 * tone, 13, seam));
        const dx = heights[y * CELL + Math.min(CELL - 1, x + 1)] - heights[y * CELL + Math.max(0, x - 1)];
        const dy = heights[Math.min(CELL - 1, y + 1) * CELL + x] - heights[Math.max(0, y - 1) * CELL + x];
        const [nx, ny] = [-dx * 0.55, dy * 0.55];
        const length = Math.hypot(nx, ny, 1);
        set(1, (nx / length) * 127 + 128, (ny / length) * 127 + 128, 127 / length + 128);
        const shine = lerp(lerp(0.78, 0.55, pebble), 0.46, seam) * 255;
        set(2, shine, shine, shine);
      }
    }
  });
  [color, normal, rough].forEach((g, i) => g.putImageData(images[i], 0, 0));

  // Small stamps on the two wide panels, running along the seam.
  const ink = { height: 21, stem: 4.2, gap: 4, layers: [{ color: "#1c1210", grow: 0 }] };
  const stamp = (face: number, x: number, turn: number, text: string) => {
    color.save();
    color.translate(((face % 3) + 0.5) * CELL + x, (Math.floor(face / 3) + 0.5) * CELL);
    color.rotate(turn);
    drawLettering(color, text, 0, -ink.height / 2, ink);
    color.restore();
  };
  stamp(2, 62, Math.PI / 2, "NEW YORK");
  stamp(3, -62, -Math.PI / 2, "SOLIMAN");

  const [map, normalMap, roughnessMap] = canvases.map((canvas) => {
    const texture = new CanvasTexture(canvas);
    texture.anisotropy = anisotropy;
    return texture;
  });
  map.colorSpace = SRGBColorSpace;
  return { map, normalMap, roughnessMap };
};
