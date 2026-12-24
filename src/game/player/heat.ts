import {
  AdditiveBlending,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
  type Camera,
} from "three";

import { BALL_RADIUS } from "@/game/core/constants";
import { ramp } from "@/game/player/math";

const POINTS = 22;
/** Seconds between two points of the trail. */
const SPACING = 1 / 75;

const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }`;

/** Glow around the ball and a short streak behind it when the shooter is hot. */
export const createHeat = () => {
  const uniforms = { heat: { value: 0 }, time: { value: 0 }, flight: { value: 0 } };
  const shared = { uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false } as const;

  // Always faces the camera and passes through the center of the ball, which hides all but the rim of it.
  const glow = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      ...shared,
      vertexShader: /* glsl */ `
        varying vec2 at;
        void main() {
          at = position.xy;
          vec4 center = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          center.xy += position.xy * ${(BALL_RADIUS * 2.1).toFixed(4)};
          gl_Position = projectionMatrix * center;
        }`,
      fragmentShader: /* glsl */ `
        uniform float heat, time;
        varying vec2 at;
        ${NOISE}
        void main() {
          float r = length(at);
          float lick = noise(vec2(atan(at.y, at.x) * 2.5, r * 3.0 - time * 3.2));
          float ring = pow(max(0.0, 1.0 - r), 1.6) * (0.65 + 0.7 * lick);
          gl_FragColor = vec4(mix(vec3(1.0, 0.24, 0.03), vec3(1.0, 0.56, 0.16), ring) * ring * heat * 1.5, 1.0);
        }`,
    }),
  );

  const positions = new Float32BufferAttribute(new Float32Array(POINTS * 2 * 3), 3).setUsage(DynamicDrawUsage);
  const strip = new BufferGeometry();
  strip.setAttribute("position", positions);
  strip.setAttribute("uv", new Float32BufferAttribute(Array.from({ length: POINTS * 2 }, (_, i) => [Math.floor(i / 2) / (POINTS - 1), i % 2]).flat(), 2));
  strip.setIndex(Array.from({ length: POINTS - 1 }, (_, i) => [0, 1, 2, 2, 1, 3].map((k) => i * 2 + k)).flat());
  const trail = new Mesh(
    strip,
    new ShaderMaterial({
      ...shared,
      side: DoubleSide,
      vertexShader: /* glsl */ `
        varying vec2 at;
        void main() { at = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float heat, time, flight;
        varying vec2 at;
        ${NOISE}
        void main() {
          // Multisampled edges can land just outside 0 to 1, where pow() has no answer.
          float across = clamp(1.0 - abs(at.y * 2.0 - 1.0), 0.0, 1.0);
          float age = clamp(at.x, 0.0, 1.0);
          float streaks = 0.45 + 0.9 * noise(vec2(age * 5.0 - time * 7.0, at.y * 5.0));
          float body = pow(across, 1.3) * pow(1.0 - age, 1.7) * smoothstep(0.0, 0.16, age) * streaks;
          gl_FragColor = vec4(mix(vec3(0.9, 0.14, 0.02), vec3(1.0, 0.5, 0.12), body) * body * heat * flight * 1.3, 1.0);
        }`,
    }),
  );
  trail.frustumCulled = false;
  const object = new Group().add(glow, trail);
  object.renderOrder = trail.renderOrder = glow.renderOrder = 3;

  const history = Array.from({ length: POINTS }, () => new Vector3());
  const along = new Vector3();
  const toCamera = new Vector3();
  const side = new Vector3();
  let wait = 0;
  let empty = true;

  return {
    object,
    /** `heat` 0 to 1. `flight` 0 to 1 shows the trail, which only makes sense once the ball has left the hands. */
    update(dt: number, time: number, ball: Vector3, camera: Camera, heat: number, flight: number) {
      object.visible = heat > 0.01;
      if (!object.visible) {
        empty = true;
        return;
      }
      if (empty) history.forEach((point) => point.copy(ball));
      empty = false;
      uniforms.heat.value = heat;
      uniforms.time.value = time;
      glow.position.copy(ball);

      wait += dt;
      while (wait > SPACING) {
        wait -= SPACING;
        for (let i = POINTS - 1; i > 1; i--) history[i].copy(history[i - 1]);
        history[1].copy(ball);
      }
      history[0].copy(ball);
      // Seen from straight behind, the whole streak piles up on the ball. Let the glow do the work there.
      along.subVectors(ball, history[POINTS - 1]);
      toCamera.subVectors(camera.position, ball);
      const slant = side.crossVectors(along, toCamera).length() / (along.length() * toCamera.length() || 1);
      uniforms.flight.value = flight * ramp(slant, 0.15, 0.55);
      trail.visible = uniforms.flight.value > 0.01;
      if (!trail.visible) return;
      for (let i = 0; i < POINTS; i++) {
        along.subVectors(history[Math.max(0, i - 1)], history[Math.min(POINTS - 1, i + 1)]);
        toCamera.subVectors(camera.position, history[i]);
        side.crossVectors(along, toCamera);
        const width = BALL_RADIUS * 0.92 * (1 - 0.75 * (i / (POINTS - 1)));
        if (side.lengthSq() > 1e-9) side.setLength(width);
        positions.setXYZ(i * 2, history[i].x + side.x, history[i].y + side.y, history[i].z + side.z);
        positions.setXYZ(i * 2 + 1, history[i].x - side.x, history[i].y - side.y, history[i].z - side.z);
      }
      positions.needsUpdate = true;
    },
    dispose() {
      for (const mesh of [glow, trail]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
};
