import { MARKINGS_GLSL } from "@/game/court/floor/markings";

/** Code that replaces the named chunks of three's standard material. */
export const FLOOR_VERTEX = {
  common: /* glsl */ `
#include <common>
varying vec3 vFloor;`,
  begin_vertex: /* glsl */ `
#include <begin_vertex>
vFloor = (modelMatrix * vec4(position, 1.0)).xyz;`,
} as const;

const SURFACE_GLSL = /* glsl */ `
struct Surface {
  vec3 color;
  float roughness;
  /** Slope of the boards along x and z. */
  vec2 slope;
};

float floorHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

/** Stored distance to meters from the edge, positive inside. The lowest values only mean "far away". */
float fieldAt(float stored, float span) {
  return (stored - 0.50196) * span - (1.0 - smoothstep(0.0, 0.06, stored)) * 10.0;
}

/** Share of the pixel inside an edge. limits is the short and long reach of the pixel in meters. */
float fill(float field, vec2 limits) {
  float w = clamp(length(vec2(dFdx(field), dFdy(field))), limits.x, limits.y);
  return clamp(field / w + 0.5, 0.0, 1.0);
}

/**
 * "at" is meters from the middle of the artwork, right and up. dx and dy are its screen
 * derivatives, passed in because "at" jumps where the two halves of the court meet.
 */
vec4 readArt(vec2 at, vec2 dx, vec2 dy, vec2 size, vec4 rect, out float inside) {
  vec2 uv = at / size + 0.5;
  inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
  if (inside < 0.5) return vec4(0.0);
  // The atlas is stored top row first.
  uv.y = 1.0 - uv.y;
  vec2 scale = vec2(rect.z, -rect.w) / size;
  return textureGrad(floorArt, rect.xy + clamp(uv, 0.002, 0.998) * rect.zw, dx * scale, dy * scale);
}

void coat(inout Surface s, vec3 color, float roughness, float cover) {
  s.color = mix(s.color, color, cover);
  s.roughness = mix(s.roughness, roughness, cover);
}

/** Court paint sits under the same lacquer as the wood, but fills the grain and shines more. */
void paintOver(inout Surface s, vec3 color, float cover) { coat(s, color, 0.14, cover); }

Surface floorSurface() {
  vec2 at = vFloor.xz;
  vec2 dx = dFdx(at), dy = dFdy(at);

  Pixel p;
  p.at = abs(at);
  p.dx = dx * sign(at + 1e-6);
  p.dy = dy * sign(at + 1e-6);
  p.size = vec2(length(vec2(dx.x, dy.x)), length(vec2(dx.y, dy.y))) + 1e-5;

  vec2 limits = vec2(min(p.size.x, p.size.y), max(p.size.x, p.size.y));

  // Panels are laid like bricks. Each one picks a half of the tile and may be turned around.
  float column = floor(at.x / PANEL_WIDTH);
  float shift = mod(column, 2.0) * 0.5;
  float panelRow = floor(at.y / PANEL_LENGTH + shift);
  float pick = floorHash(vec2(column, panelRow));
  vec2 local = vec2(fract(at.x / PANEL_WIDTH), fract(at.y / PANEL_LENGTH + shift));
  vec2 turn = vec2(step(0.5, fract(pick * 7.0)), step(0.5, fract(pick * 13.0)));
  local = mix(local, 1.0 - local, turn);
  vec2 facing = 1.0 - 2.0 * turn;
  vec2 tileUv = vec2((local.x + step(0.5, pick)) * 0.5, local.y);
  vec2 tileScale = facing / vec2(PANEL_WIDTH * 2.0, PANEL_LENGTH);
  vec4 tile = textureGrad(woodTile, tileUv, dx * tileScale, dy * tileScale);

  float tone = tile.r + (fract(pick * 31.0) - 0.5) * 0.10;
  float seam = 1.0 - tile.a;
  // Slow drift across the building, so the floor never looks tiled from the upper deck.
  float drift = sin(at.x * 0.43 + 1.3) * sin(at.y * 0.31 + 0.4);

  Surface s;
  s.color = mix(mapleDark, maplePale, clamp(tone + drift * 0.04 + 0.08, 0.0, 1.0));
  s.color.r *= 1.0 + (fract(pick * 53.0) - 0.5) * 0.035;
  s.color *= 1.0 - seam * 0.55;
  s.roughness = 0.17 + (0.5 - tone) * 0.08 + seam * 0.3;
  s.slope = (tile.gb - 0.5) * NORMAL_RANGE * facing;

  // Paint lets a little of the grain through.
  float grain = 0.90 + tone * 0.2 - seam * 0.25;

  float court = rect(p, vec2(-1.0), vec2(HALF_WIDTH, HALF_LENGTH));
  float apron = rect(p, vec2(-1.0), vec2(APRON_X, APRON_Z)) - court;
  paintOver(s, paintBlue * grain, max(apron, 0.0));
  paintOver(s, paintBlue * grain, lanePaint(p));
  paintOver(s, paintBlue * grain, threePointLine(p));
  paintOver(s, paintBlue * grain, centerCircles(p));

  // Lettering. u runs to the reader's right and v away from the reader.
  float inside;
  vec2 fold = at.y < 0.0 ? at : -at;

  // Beside the scorer's table, read from that side, as at the Garden.
  float ink = fieldAt(readArt(vec2(-fold.y - 3.55, 6.0 - fold.x), -dx.yx, -dy.yx, gardenSize, gardenRect, inside).r, gardenSpan);
  paintOver(s, paintNavy * grain, fill(ink, limits) * inside);

  // On the baselines, read from the court.
  float word = fold.x < 0.0
    ? fieldAt(readArt(vec2(fold.x + 5.15, -fold.y - 14.84), dx * vec2(1.0, -1.0), dy * vec2(1.0, -1.0), newYorkSize, newYorkRect, inside).r, newYorkSpan)
    : fieldAt(readArt(vec2(fold.x - 5.15, -fold.y - 14.84), dx * vec2(1.0, -1.0), dy * vec2(1.0, -1.0), knicksSize, knicksRect, inside).r, knicksSpan);
  paintOver(s, paintWhite * grain, fill(word + 0.045, limits) * inside);
  paintOver(s, paintOrange * grain, fill(word, limits) * inside);

  paintOver(s, paintWhite * grain, whiteLines(p, at.x));

  // Center mark: a ball rising behind a skyline, with a banner across it.
  vec4 mark = readArt(vec2(-at.y, -at.x), -dx.yx, -dy.yx, centerSize, centerRect, inside);
  float ball = fieldAt(mark.r, centerSpan);
  float drawing = fieldAt(mark.g, centerSpan);
  float banner = fieldAt(mark.b, centerSpan);
  float letters = fieldAt(mark.a, centerSpan);
  paintOver(s, paintWhite * grain, fill(max(ball, banner) + 0.055, limits) * inside);
  paintOver(s, paintOrange * grain, fill(ball, limits) * inside);
  paintOver(s, paintNavy * grain, fill(min(drawing, ball), limits) * inside);
  paintOver(s, paintWhite * grain, fill(banner + 0.055, limits) * inside);
  paintOver(s, paintBlue * grain, fill(banner, limits) * inside);
  paintOver(s, paintWhite * grain, fill(letters, limits) * inside);

  // Past the platform: the dark floor the seats stand on.
  float beyond = 1.0 - rect(p, vec2(-1.0), vec2(APRON_X, APRON_Z));
  coat(s, arenaFloor, 0.55, beyond);
  s.slope *= 1.0 - beyond;
  return s;
}
`;

const REFLECTION_GLSL = /* glsl */ `
#ifdef FLOOR_REFLECTION
/** Lacquer is a bit shinier than the plain 4% of the standard material. */
#define REFLECTION_LEVEL 2.1

/**
 * Reads the mirror image, blurred by how far the reflected thing is from the floor: shoes are clear,
 * the scoreboard is a glow. Uneven gloss smears mostly up and down when seen at a low angle.
 */
vec4 floorReflection(vec2 slope, float facing, float roughness) {
  vec4 clip = reflectionMatrix * vec4(vFloor, 1.0);
  float near = reflectionLens.x, far = reflectionLens.y;
  vec2 lens = reflectionLens.zw * 0.5;
  vec2 uv = clip.xy / clip.w * 0.5 + 0.5;
  uv += vec2(-slope.x * facing, slope.y) * lens * 1.6;

  float spread = roughness * 0.42;
  float reach = spread * lens.y;
  vec2 pixels = vec2(textureSize(reflectionMap, 0));
  // Most of the floor mirrors nothing. One blurry read finds that out and saves the rest.
  if (textureLod(reflectionMap, uv, log2(max(2.0, reach * pixels.y)) + 1.0).a < 0.0005) return vec4(0.0);

  // The nearest hit around this point decides the blur, so outlines do not grow halos.
  float hit = far;
  for (int i = -1; i <= 1; i++) {
    float depth = textureLod(reflectionDepth, uv + vec2(0.0, float(i) * 0.6 * reach), 0.0).r;
    hit = min(hit, -perspectiveDepthToViewZ(depth, near, far));
  }
  float share = clamp((hit - clip.w) / hit * 1.25, 0.004, 1.0);
  float tall = reach * share;
  float wide = spread * lens.x * share * max(facing, 0.22);

  float level = max(0.0, log2(max(wide * pixels.x, tall * pixels.y * 0.25)));
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int i = -4; i <= 4; i++) {
    float t = float(i) * 0.25;
    float weight = exp(-2.2 * t * t);
    sum += min(textureLod(reflectionMap, uv + vec2(0.0, t * tall), level), vec4(6.0)) * weight;
    total += weight;
  }
  sum /= total;
  // Fade out at the border of the image.
  vec2 border = smoothstep(vec2(0.0), vec2(0.02), uv) * smoothstep(vec2(0.0), vec2(0.02), 1.0 - uv);
  return sum * border.x * border.y;
}
#endif
`;

export const FLOOR_FRAGMENT = {
  common: /* glsl */ `
#include <common>
#include <packing>
varying vec3 vFloor;
uniform sampler2D woodTile;
uniform sampler2D floorArt;
uniform vec4 centerRect; uniform vec2 centerSize; uniform float centerSpan;
uniform vec4 gardenRect; uniform vec2 gardenSize; uniform float gardenSpan;
uniform vec4 newYorkRect; uniform vec2 newYorkSize; uniform float newYorkSpan;
uniform vec4 knicksRect; uniform vec2 knicksSize; uniform float knicksSpan;
uniform vec3 maplePale, mapleDark, paintBlue, paintNavy, paintOrange, paintWhite, arenaFloor;
#ifdef FLOOR_REFLECTION
uniform sampler2D reflectionMap;
uniform highp sampler2D reflectionDepth;
uniform mat4 reflectionMatrix;
uniform vec4 reflectionLens;
uniform float reflectionOn;
#endif
${MARKINGS_GLSL}
${SURFACE_GLSL}
${REFLECTION_GLSL}`,
  map_fragment: /* glsl */ `
Surface surface = floorSurface();
diffuseColor.rgb = surface.color;`,
  roughnessmap_fragment: /* glsl */ `
float roughnessFactor = surface.roughness;`,
  normal_fragment_maps: /* glsl */ `
normal = normalize((viewMatrix * vec4(surface.slope.x, 1.0, surface.slope.y, 0.0)).xyz);`,
  lights_fragment_maps: /* glsl */ `
#include <lights_fragment_maps>
// The environment map has no seats in it. In the real room they block most of its lower half.
radiance *= 0.55;
// The spotlights are points here. Real lamps are wide, so their highlights are softer.
reflectedLight.directSpecular *= 0.35;
#ifdef FLOOR_REFLECTION
if (reflectionOn > 0.5) {
  float facing = saturate(dot(nonPerturbedNormal, geometryViewDir));
  vec4 mirrored = floorReflection(surface.slope, facing, surface.roughness);
  // Replaces the environment where an object blocks it. The material applies its own Fresnel.
  radiance = radiance * (1.0 - mirrored.a) + mirrored.rgb * REFLECTION_LEVEL;
}
#endif`,
} as const;
