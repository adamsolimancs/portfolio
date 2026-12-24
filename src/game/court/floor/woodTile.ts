import {
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NoColorSpace,
  OrthographicCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three";

/** Arena floors ship as 4 by 8 foot panels. One tile holds two different panels side by side. */
export const PANEL = { width: 1.2192, length: 2.4384, planks: 32 } as const;

const FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUv;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float sum = 0.0, level = 0.5;
  for (int i = 0; i < 4; i++) { sum += noise(p) * level; p = p * 2.03 + 17.1; level *= 0.5; }
  return sum;
}

void main() {
  vec2 meters = vUv * vec2(PANEL_WIDTH * 2.0, PANEL_LENGTH);
  float plankWidth = PANEL_WIDTH / PLANKS;
  float row = floor(meters.x / plankWidth);
  float across = fract(meters.x / plankWidth);

  // Each row is cut into random lengths, with the ends of the panel lining up.
  float pieces = 3.0 + floor(hash(vec2(row, 3.0)) * 2.99);
  float along = vUv.y * pieces;
  float cell = floor(along);
  float cutHere = cell < 0.5 ? 0.0 : cell + (hash(vec2(row, cell + 40.0)) - 0.5) * 0.7;
  float cutNext = cell > pieces - 1.5 ? pieces : cell + 1.0 + (hash(vec2(row, cell + 41.0)) - 0.5) * 0.7;
  float piece = along < cutHere ? cell - 1.0 : (along > cutNext ? cell + 1.0 : cell);
  float endGap = min(abs(along - cutHere), abs(along - cutNext)) / pieces * PANEL_LENGTH;
  vec2 id = vec2(row, piece);

  // Grain: long fibers, plus the wide arched figure of a board sawn flat.
  vec2 g = vec2(across * plankWidth, meters.y) + vec2(hash(id + 7.0), hash(id + 11.0)) * 40.0;
  float fibers = fbm(vec2(g.x * 900.0, g.y * 9.0)) - 0.47;
  float broad = fbm(vec2(g.x * 110.0, g.y * 2.2)) - 0.47;
  float bend = (across - 0.5) * (across - 0.5) * (2.0 + 5.0 * hash(id + 5.0));
  float rings = sin((g.y * (3.0 + 4.0 * hash(id + 9.0)) + bend * 6.0 + broad * 4.0) * 6.2831);
  float flatSawn = step(0.55, hash(id + 13.0));
  float streak = smoothstep(0.72, 0.9, fbm(vec2(g.x * 60.0, g.y * 1.1) + 5.0)) * step(0.7, hash(id + 21.0));

  float tone = 0.5 + (hash(id) - 0.5) * 0.36;
  tone -= step(0.9, hash(id + 31.0)) * 0.13;
  tone += fibers * 0.26 + broad * 0.2 + rings * 0.035 * flatSawn - streak * 0.3;

  float sideGap = min(across, 1.0 - across) * plankWidth;
  float seam = max(1.0 - smoothstep(0.0003, 0.0011, sideGap), 1.0 - smoothstep(0.0003, 0.0011, endGap));

  // Boards never sit perfectly level, which is what breaks up reflections on a real floor.
  float edge = across * 2.0 - 1.0;
  float slopeX = (hash(id + 51.0) - 0.5) * 0.011 + edge * edge * edge * 0.012 + broad * 0.006;
  float slopeZ = (hash(id + 57.0) - 0.5) * 0.007;

  gl_FragColor = vec4(
    clamp(tone, 0.0, 1.0),
    clamp(0.5 + slopeX / NORMAL_RANGE, 0.0, 1.0),
    clamp(0.5 + slopeZ / NORMAL_RANGE, 0.0, 1.0),
    1.0 - seam
  );
}`;

/** Slopes are stored in 8 bits as ±half of this range. */
export const NORMAL_RANGE = 0.06;

/**
 * Bakes the maple once on the GPU: red is tone, green and blue are the surface slope, alpha is 0 in
 * the seams. A baked tile with mipmaps stays free of shimmer in the distance, which live noise cannot.
 */
export const bakeWoodTile = (renderer: WebGLRenderer, size: number) => {
  const target = new WebGLRenderTarget(size, size, {
    colorSpace: NoColorSpace,
    depthBuffer: false,
    generateMipmaps: true,
    magFilter: LinearFilter,
    minFilter: LinearMipmapLinearFilter,
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
    anisotropy: renderer.capabilities.getMaxAnisotropy(),
  });
  const material = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    defines: {
      PANEL_WIDTH: PANEL.width.toFixed(4),
      PANEL_LENGTH: PANEL.length.toFixed(4),
      PLANKS: PANEL.planks.toFixed(1),
      NORMAL_RANGE: NORMAL_RANGE.toFixed(4),
    },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: FRAGMENT,
  });
  const quad = new Mesh(new PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new Scene().add(quad);

  const previous = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.render(scene, new OrthographicCamera());
  renderer.setRenderTarget(previous);
  quad.geometry.dispose();
  material.dispose();
  return target;
};
