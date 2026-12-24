import {
  AdditiveBlending,
  BufferGeometry,
  Float32BufferAttribute,
  type IUniform,
  Points,
  ShaderMaterial,
  Vector2,
  type WebGLRenderer,
} from "three";

import { createRandom } from "@/game/core/random";
import { type Person, type Spectator } from "@/game/crowd/people";
import { ROLE } from "@/game/crowd/rig";

/**
 * Camera flashes and raised phone lights, as one set of additive points. Each point belongs to a
 * seat and decides by itself when to fire, so the CPU only sets how busy the stands are.
 */
export const createSparkle = (
  spectators: Spectator[],
  floor: Person[],
  count: number,
  uTime: IUniform<number>,
  renderer: WebGLRenderer,
) => {
  const random = createRandom(88);
  const positions: number[] = [];
  const seeds: number[] = [];
  const add = (person: Person, press: number) => {
    // Just in front of the face, so the person behind the camera does not cover it.
    const x = person.x - Math.sin(person.heading) * 0.42;
    const z = person.z - Math.cos(person.heading) * 0.42;
    positions.push(x, person.y + (press ? 0.72 : 1.35), z);
    seeds.push(random(), random(), press);
  };
  for (let i = 0; i < count; i++) add(spectators[Math.floor(random() * spectators.length)], 0);
  floor.filter((person) => person.role === ROLE.photographer).forEach((person) => add(person, 1));

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("aSeed", new Float32BufferAttribute(seeds, 3));

  const viewport = new Vector2();
  const uniforms = {
    uTime,
    uFlashes: { value: 0 },
    uPhones: { value: 0 },
    uPixels: { value: 1 },
  };
  const material = new ShaderMaterial({
    name: "crowd-sparkle",
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uFlashes;
      uniform float uPhones;
      uniform float uPixels;
      varying vec3 vLight;

      float chance(float seed, float step) {
        return fract(sin(seed * 127.1 + step * 311.7) * 43758.5453);
      }

      void main() {
        float beat = uTime / (0.75 + 0.5 * aSeed.y) + aSeed.x * 7.0;
        float likelihood = uFlashes * uFlashes * (aSeed.z > 0.5 ? 0.6 : 0.45);
        float fires = step(1.0 - likelihood, chance(aSeed.x, floor(beat)));
        float flash = fires * exp(-fract(beat) * 15.0);

        float raised = smoothstep(aSeed.y - 0.1, aSeed.y + 0.1, uPhones * 1.2 - 0.1) * step(0.35, aSeed.x) * (1.0 - aSeed.z);
        float glimmer = raised * (0.75 + 0.25 * sin(uTime * 0.9 + aSeed.x * 60.0));

        vec3 at = position;
        at.x += raised * 0.07 * sin(uTime * 1.1 + aSeed.y * 40.0);
        // Everybody stands when it matters, so the cameras go up with them.
        at.y += raised * 0.2 + 0.55 * smoothstep(0.35, 0.7, uFlashes) * (1.0 - aSeed.z);
        vec4 view = viewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * view;
        float meters = max(0.42 * step(0.01, glimmer), (aSeed.z > 0.5 ? 0.6 : 1.1) * flash);
        gl_PointSize = clamp(uPixels * projectionMatrix[1][1] * meters / -view.z, 0.0, 160.0);
        vLight = vec3(0.85, 0.92, 1.0) * (flash * 5.0 + glimmer * 1.7);
        if (flash + glimmer < 0.01) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vLight;
      void main() {
        float away = length(gl_PointCoord - 0.5) * 2.0;
        float halo = max(0.0, 1.0 - away);
        float light = halo * halo * halo * 0.35 + smoothstep(0.34, 0.1, away);
        gl_FragColor = vec4(vLight * light, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

  const object = new Points(geometry, material);
  object.frustumCulled = false;
  object.renderOrder = 5;
  return {
    object,
    update(flashes: number, phones: number) {
      uniforms.uFlashes.value = flashes;
      uniforms.uPhones.value = phones;
      uniforms.uPixels.value = renderer.getDrawingBufferSize(viewport).y / 2;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
};
