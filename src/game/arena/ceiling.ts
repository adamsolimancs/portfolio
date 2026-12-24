import { BufferAttribute, BufferGeometry, Color, ShaderMaterial } from "three";

import { HAZE, type Point, type SharedUniforms, type SurfaceBuilder } from "@/game/arena/surface";

/**
 * The Garden's ceiling is a shallow dish hung from 48 cables that run from a central ring to the
 * outer wall. It sags in the middle, so it is lowest above center court. Between the cables sit
 * tan panels, and each cable line shows as a black slot flanked by two beams.
 */
const BAYS = 48;
const BAY_ANGLE = (Math.PI * 2) / BAYS;
const HUB_HEIGHT = 20.7;
const RISE = 4.3;
const RADIUS = 60;
const HUB_RADIUS = 5.4;
const SOFFIT = { inner: 44.5, outer: 47.6, drop: 0.75 };

/** Black rings that hold the downlights. */
const TRACKS = [12.6, 25.2, 37.8];
const SLOT_HALF = 0.26;
const BEAM = { width: 0.2, depth: 0.5 };

export const ceilingHeight = (radius: number) => HUB_HEIGHT + RISE * (radius / RADIUS) ** 2;

const polar = (radius: number, angle: number, y: number, side = 0): Point => [
  Math.cos(angle) * radius - Math.sin(angle) * side,
  y,
  Math.sin(angle) * radius + Math.cos(angle) * side,
];

/** `kind` tells the shader what a vertex belongs to: 0 plain surface, 1 paneled dish, 2 outer coffer. */
class CeilingBuilder {
  readonly positions: number[] = [];
  readonly tones: number[] = [];
  readonly kinds: number[] = [];

  /** Corners counterclockwise seen from below. `tone` is the brightness of the plaster. */
  quad(a: Point, b: Point, c: Point, d: Point, tone: number | [number, number, number, number], kind = 0) {
    const t = typeof tone === "number" ? [tone, tone, tone, tone] : tone;
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.positions.push(...[a, b, c, d][i]);
      this.tones.push(t[i]);
      this.kinds.push(kind);
    }
  }

  build() {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute("tone", new BufferAttribute(new Float32Array(this.tones), 1));
    geometry.setAttribute("kind", new BufferAttribute(new Float32Array(this.kinds), 1));
    return geometry;
  }
}

/** A ring of quads facing down, from one radius to another. */
const addRing = (
  out: CeilingBuilder,
  from: { radius: number; y: number; tone: number },
  to: { radius: number; y: number; tone: number },
  kind = 0,
) => {
  const steps = BAYS * 2;
  for (let i = 0; i < steps; i++) {
    const a0 = (i / steps) * Math.PI * 2;
    const a1 = ((i + 1) / steps) * Math.PI * 2;
    out.quad(
      polar(from.radius, a0, from.y),
      polar(to.radius, a0, to.y),
      polar(to.radius, a1, to.y),
      polar(from.radius, a1, from.y),
      [from.tone, to.tone, to.tone, from.tone],
      kind,
    );
  }
};

const addDish = (out: CeilingBuilder) => {
  const step = (SOFFIT.inner - HUB_RADIUS) / 14;
  for (let i = 0; i < 14; i++) {
    const r0 = HUB_RADIUS + i * step;
    const r1 = r0 + step;
    addRing(out, { radius: r0, y: ceilingHeight(r0), tone: 1 }, { radius: r1, y: ceilingHeight(r1), tone: 1 }, 1);
  }
};

/** Two beams along every cable with a black slot between them. */
const addBeams = (out: CeilingBuilder) => {
  const segments = 9;
  const inner = HUB_RADIUS - 0.7;
  for (let bay = 0; bay < BAYS; bay++) {
    const angle = bay * BAY_ANGLE;
    for (let i = 0; i < segments; i++) {
      const r0 = inner + ((SOFFIT.inner - inner) * i) / segments;
      const r1 = inner + ((SOFFIT.inner - inner) * (i + 1)) / segments;
      const [top0, top1] = [ceilingHeight(r0), ceilingHeight(r1)];
      const [low0, low1] = [top0 - BEAM.depth, top1 - BEAM.depth];
      const strip = (s0: number, y0: number, y0b: number, s1: number, y1: number, y1b: number, tone: number) =>
        out.quad(polar(r0, angle, y0, s0), polar(r1, angle, y0b, s0), polar(r1, angle, y1b, s1), polar(r0, angle, y1, s1), tone);
      const near = SLOT_HALF;
      const far = SLOT_HALF + BEAM.width;
      strip(-far, top0, top1, -far, low0, low1, 0.52);
      strip(-far, low0, low1, -near, low0, low1, 1.12);
      strip(-near, low0, low1, -near, top0, top1, 0.09);
      strip(-near, top0 - 0.03, top1 - 0.03, near, top0 - 0.03, top1 - 0.03, 0.012);
      strip(near, top0, top1, near, low0, low1, 0.09);
      strip(near, low0, low1, far, low0, low1, 1.12);
      strip(far, low0, low1, far, top0, top1, 0.52);
    }
  }
};

/** The black hub the cables meet in, with the shaft that carries the scoreboard. */
const addHub = (out: CeilingBuilder) => {
  const y = ceilingHeight(HUB_RADIUS);
  addRing(out, { radius: 0.01, y: y - 0.5, tone: 0.02 }, { radius: HUB_RADIUS - 0.4, y: y - 0.5, tone: 0.03 });
  addRing(out, { radius: HUB_RADIUS - 0.4, y: y - 0.5, tone: 0.05 }, { radius: HUB_RADIUS, y, tone: 0.02 });
};

/** A smooth lowered band around the dish, then deep coffers out to the wall. */
const addRim = (out: CeilingBuilder) => {
  const { inner, outer, drop } = SOFFIT;
  const yIn = ceilingHeight(inner);
  const yOut = ceilingHeight(outer);
  addRing(out, { radius: inner, y: yIn, tone: 0.3 }, { radius: inner + 0.05, y: yIn - drop, tone: 0.6 });
  addRing(out, { radius: inner + 0.05, y: yIn - drop, tone: 1.15 }, { radius: outer, y: yOut - drop, tone: 0.85 });
  addRing(out, { radius: outer, y: yOut - drop, tone: 0.4 }, { radius: outer + 0.05, y: yOut + 0.35, tone: 0.2 });

  const edge = 62;
  const base = (radius: number) => ceilingHeight(radius) + 0.35;
  for (const [r0, r1] of [[outer, 54], [54, edge]]) {
    addRing(out, { radius: r0, y: base(r0), tone: 0.72 }, { radius: r1, y: base(r1), tone: 0.55 }, 2);
  }
  for (let bay = 0; bay < BAYS; bay++) {
    const angle = bay * BAY_ANGLE;
    const [top0, top1] = [base(outer), base(edge)];
    const [low0, low1] = [top0 - 1, top1 - 1];
    const half = 0.32;
    const side = (s0: number, y0: number, y0b: number, s1: number, y1: number, y1b: number, tone: number) =>
      out.quad(polar(outer, angle, y0, s0), polar(edge, angle, y0b, s0), polar(edge, angle, y1b, s1), polar(outer, angle, y1, s1), tone);
    side(-half, top0, top1, -half, low0, low1, 0.4);
    side(-half, low0, low1, half, low0, low1, 0.8);
    side(half, low0, low1, half, top0, top1, 0.4);
  }
};

const LAMP = new Color(1, 0.86, 0.66);

/** Clusters of downlights in the black tracks, and small ones around the soffit. */
export const addCeilingLamps = (builder: SurfaceBuilder) => {
  const color = new Color();
  const disc = (radius: number, angle: number, y: number, size: number, level: number) => {
    color.copy(LAMP).multiplyScalar(level);
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i): Point => {
      const turn = (i / 8) * Math.PI * 2;
      const [x, , z] = polar(radius, angle, y);
      return [x + Math.cos(turn) * size, y, z + Math.sin(turn) * size];
    });
    builder.glow(corners[0], corners[1], corners[2], corners[3], color);
    builder.glow(corners[0], corners[3], corners[4], corners[7], color);
    builder.glow(corners[4], corners[5], corners[6], corners[7], color);
  };
  TRACKS.forEach((radius, track) => {
    const perBay = track + 1;
    for (let bay = 0; bay < BAYS; bay++) {
      // Every third bay is dark, as fixtures at the Garden come in broken groups.
      if ((bay * 7 + track * 3) % 5 === 0) continue;
      for (let i = 0; i < perBay; i++) {
        const angle = (bay + 0.5 + (i - (perBay - 1) / 2) * (0.62 / radius / BAY_ANGLE)) * BAY_ANGLE;
        disc(radius, angle, ceilingHeight(radius) - 0.09, 0.15, 3);
      }
    }
  });
  const soffit = (SOFFIT.inner + SOFFIT.outer) / 2;
  for (let i = 0; i < BAYS * 2; i++) {
    disc(soffit, ((i + 0.5) / (BAYS * 2)) * Math.PI * 2, ceilingHeight(soffit) - SOFFIT.drop - 0.03, 0.13, 1.7);
  }
};

const buildGeometry = () => {
  const out = new CeilingBuilder();
  addDish(out);
  addBeams(out);
  addHub(out);
  addRim(out);
  return out.build();
};

export const createCeiling = (shared: SharedUniforms) => ({
  geometry: buildGeometry(),
  material: new ShaderMaterial({
    uniforms: shared,
    vertexShader: `
      attribute float tone;
      attribute float kind;
      varying vec3 vPosition;
      varying float vTone;
      varying float vKind;
      varying float vDepth;
      void main() {
        vPosition = position;
        vTone = tone;
        vKind = kind;
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vDepth = -view.z;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      #define TAU 6.28318531
      uniform vec3 uWash;
      uniform float uPulse;
      varying vec3 vPosition;
      varying float vTone;
      varying float vKind;
      varying float vDepth;
      ${HAZE}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }

      /** A dark line at 0 with width w, that fades instead of shimmering when it gets thinner than a pixel. */
      float line(float distance, float width) {
        float soft = fwidth(distance);
        return (1.0 - smoothstep(width - soft, width + soft, abs(distance))) * min(1.0, width * 2.0 / soft);
      }

      void main() {
        float radius = length(vPosition.xz);
        float turn = fract(atan(vPosition.z, vPosition.x) / TAU) * ${BAYS.toFixed(1)};
        float bay = floor(turn);
        // Meters to the nearest cable line.
        float side = (0.5 - abs(fract(turn) - 0.5)) * radius * TAU / ${BAYS.toFixed(1)};
        float tone = vTone;

        if (vKind > 0.5 && vKind < 1.5) {
          float cell = (radius - ${HUB_RADIUS.toFixed(1)}) / 6.3;
          float ring = floor(cell);
          float checker = mod(bay + ring, 2.0);
          tone *= 0.68 + 0.26 * checker + 0.2 * hash(vec2(bay, ring));
          tone *= 1.0 - 0.8 * line((fract(cell + 0.5) - 0.5) * 6.3, 0.05);
          // Fine battens across every panel.
          tone *= 1.0 - 0.3 * line((fract(radius / 0.42) - 0.5) * 0.42, 0.03);
          // Beams shade the edges of the panel.
          tone *= mix(0.45, 1.0, smoothstep(0.4, 1.3, side));
          float track = min(min(abs(radius - ${TRACKS[0].toFixed(1)}), abs(radius - ${TRACKS[1].toFixed(1)})), abs(radius - ${TRACKS[2].toFixed(1)}));
          float soft = fwidth(radius);
          tone += 0.42 * exp(-track / 1.5) * (0.6 + 0.4 * hash(vec2(bay, 7.0)));
          tone *= smoothstep(0.42 - soft, 0.42 + soft, track) * 0.97 + 0.03;
        } else if (vKind > 1.5) {
          tone *= 0.82 + 0.3 * hash(vec2(bay, 3.0));
          tone *= 1.0 - 0.6 * line((fract(radius / 2.4) - 0.5) * 2.4, 0.03);
          tone *= 1.0 - 0.6 * line((fract(fract(turn) * 3.0) - 0.5) * radius * TAU / ${(BAYS * 3).toFixed(1)}, 0.03);
          tone *= mix(0.5, 1.0, smoothstep(0.3, 1.5, side));
        }

        // Warm house light: strongest over the bright floor and again near the lit rim.
        float level = 0.27 + 0.22 / (1.0 + radius * radius / 420.0) + 0.17 * smoothstep(28.0, 46.0, radius);
        vec3 plaster = vec3(0.84, 0.355, 0.128);
        vec3 color = plaster * tone * level * (1.0 + uPulse * 0.7);
        color += plaster * uWash * tone * (0.05 + 0.16 * smoothstep(26.0, 50.0, radius));
        gl_FragColor = vec4(addHaze(color, vDepth), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }),
});
