import { BufferAttribute, BufferGeometry, Color, ShaderMaterial, Vector3 } from "three";

import { BOWL } from "@/game/core/seating";

export type Point = readonly [x: number, y: number, z: number];

/** Values every arena shader shares. One object, updated once per frame. */
export const createSharedUniforms = () => ({
  uTime: { value: 0 },
  /** Color the LED boards throw onto the concrete, suites and ceiling. */
  uWash: { value: new Color(0, 0, 0) },
  /** Extra brightness of the house lights, 0 at rest. */
  uPulse: { value: 0 },
});
export type SharedUniforms = ReturnType<typeof createSharedUniforms>;

/** Distance is mixed toward this color, so the far side of the building sits in a little haze. */
export const HAZE = `
  vec3 addHaze(vec3 color, float depth) {
    float amount = 1.0 - exp(-max(depth - 12.0, 0.0) * 0.0045);
    return mix(color, vec3(0.020, 0.021, 0.034), amount);
  }`;

const straightX = BOWL.halfX - BOWL.radius;
const straightZ = BOWL.halfZ - BOWL.radius;

/** Horizontal distance outward from the innermost rail: the inverse of `pathPoint`. */
export const bowlOffset = (x: number, z: number) => {
  const dx = Math.abs(x) - straightX;
  const dz = Math.abs(z) - straightZ;
  return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0) - BOWL.radius;
};

const RIBBON = { offset: 19, height: 10.6 };
const FLOOR_LIGHT = new Color(1, 0.8, 0.56);
const HOUSE_LIGHT = new Color(1, 0.72, 0.5);
const FILL_LIGHT = new Color(0.5, 0.58, 1);

const toCourt = new Vector3();
const toRibbon = new Vector3();
const edgeA = new Vector3();
const edgeB = new Vector3();
const normal = new Vector3();
const lit = new Color();

/**
 * Builds the static parts of the building as one mesh with the light already in the vertex colors.
 * Nothing up here moves and the court lights barely reach it, so real-time lighting would be wasted.
 */
export class SurfaceBuilder {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly washes: number[] = [];

  /** A matte quad, corners counterclockwise seen from the front. */
  quad(a: Point, b: Point, c: Point, d: Point, albedo: Color, light = 1) {
    edgeA.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    edgeB.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    normal.crossVectors(edgeA, edgeB);
    if (normal.lengthSq() < 1e-10) {
      edgeA.set(c[0] - b[0], c[1] - b[1], c[2] - b[2]);
      normal.crossVectors(edgeA, edgeB);
    }
    normal.normalize();
    for (const p of [a, b, c, a, c, d]) this.vertex(p, albedo, light);
  }

  /** A quad that gives off its own light. Values above 1 bloom. */
  glow(a: Point, b: Point, c: Point, d: Point, color: Color, bottom: Color = color) {
    const corners: [Point, Color][] = [[a, bottom], [b, bottom], [c, color], [a, bottom], [c, color], [d, color]];
    for (const [p, tint] of corners) {
      this.positions.push(...p);
      this.colors.push(tint.r, tint.g, tint.b);
      this.washes.push(0);
    }
  }

  /** Axis-aligned box, optionally turned about Y. */
  box(center: Point, size: Point, albedo: Color, turn = 0, light = 1) {
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const at = (sx: number, sy: number, sz: number): Point => {
      const x = (sx * size[0]) / 2;
      const z = (sz * size[2]) / 2;
      return [center[0] + x * cos + z * sin, center[1] + (sy * size[1]) / 2, center[2] - x * sin + z * cos];
    };
    const face = (a: Point, b: Point, c: Point, d: Point) => this.quad(a, b, c, d, albedo, light);
    face(at(-1, -1, 1), at(1, -1, 1), at(1, 1, 1), at(-1, 1, 1));
    face(at(1, -1, -1), at(-1, -1, -1), at(-1, 1, -1), at(1, 1, -1));
    face(at(1, -1, 1), at(1, -1, -1), at(1, 1, -1), at(1, 1, 1));
    face(at(-1, -1, -1), at(-1, -1, 1), at(-1, 1, 1), at(-1, 1, -1));
    face(at(-1, 1, 1), at(1, 1, 1), at(1, 1, -1), at(-1, 1, -1));
    face(at(-1, -1, -1), at(1, -1, -1), at(1, -1, 1), at(-1, -1, 1));
  }

  /** A thin square bar between two points: rails, rods and cables. */
  bar(from: Point, to: Point, thickness: number, albedo: Color, light = 1) {
    edgeA.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize();
    edgeB.set(0, 1, 0);
    if (Math.abs(edgeA.y) > 0.9) edgeB.set(1, 0, 0);
    const side = new Vector3().crossVectors(edgeA, edgeB).normalize().multiplyScalar(thickness / 2);
    const up = new Vector3().crossVectors(side, edgeA).normalize().multiplyScalar(thickness / 2);
    const at = (p: Point, s: number, u: number): Point => [
      p[0] + side.x * s + up.x * u,
      p[1] + side.y * s + up.y * u,
      p[2] + side.z * s + up.z * u,
    ];
    const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
    ring.forEach(([s, u], i) => {
      const [s2, u2] = ring[(i + 1) % 4];
      this.quad(at(from, s, u), at(from, s2, u2), at(to, s2, u2), at(to, s, u), albedo, light);
    });
  }

  build() {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute("color", new BufferAttribute(new Float32Array(this.colors), 3));
    geometry.setAttribute("wash", new BufferAttribute(new Float32Array(this.washes), 1));
    return geometry;
  }

  /** Light reaching a point: spill from the bright floor, dim warm house lights and a cool fill. */
  private vertex(p: Point, albedo: Color, light: number) {
    const [x, y, z] = p;
    const offset = bowlOffset(x, z);
    toCourt.set(-x * 0.72, 1.5 - y, -z * 0.72);
    const distance = toCourt.length();
    const facing = Math.max(0, normal.dot(toCourt.divideScalar(distance)));
    const spill = (0.25 + 0.75 * facing) * 0.42 * Math.exp(-Math.max(0, offset + 1) / 6.5) + (facing * 9) / (90 + distance * distance);
    const house = 0.055 * (0.45 + 0.55 * Math.max(0, normal.y)) + 0.012;
    const fill = 0.03 * (0.6 + 0.4 * normal.y);

    lit.setRGB(
      FLOOR_LIGHT.r * spill + HOUSE_LIGHT.r * house + FILL_LIGHT.r * fill,
      FLOOR_LIGHT.g * spill + HOUSE_LIGHT.g * house + FILL_LIGHT.g * fill,
      FLOOR_LIGHT.b * spill + HOUSE_LIGHT.b * house + FILL_LIGHT.b * fill,
    );
    this.positions.push(x, y, z);
    this.colors.push(albedo.r * lit.r * light, albedo.g * lit.g * light, albedo.b * lit.b * light);

    // The ribbon board lights what is below and in front of it.
    toRibbon.set(RIBBON.offset - offset, RIBBON.height - y, 0);
    const reach = toRibbon.length();
    const near = 1 / (1 + (reach * reach) / 9);
    this.washes.push(near * ((albedo.r + albedo.g + albedo.b) / 3) * (0.35 + 0.65 * Math.max(0, normal.y)) * Math.min(1, light));
  }
}

export const createSurfaceMaterial = (shared: SharedUniforms) =>
  new ShaderMaterial({
    uniforms: shared,
    vertexShader: `
      uniform vec3 uWash;
      uniform float uPulse;
      attribute vec3 color;
      attribute float wash;
      varying vec3 vColor;
      ${HAZE}
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vColor = addHaze(color * (1.0 + uPulse * 0.5) + uWash * wash, -view.z);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      varying vec3 vColor;
      void main() {
        gl_FragColor = vec4(vColor, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
