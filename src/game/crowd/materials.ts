import {
  DoubleSide,
  MeshStandardMaterial,
  ShaderMaterial,
  Vector2,
  Vector3,
  type IUniform,
  type Material,
  type Texture,
} from "three";

import { BOWL_LIGHT_GLSL, FLOOR_BOUNCE_GLSL } from "@/game/crowd/shaders/bowlLight";
import { POSE_GLSL } from "@/game/crowd/shaders/pose";
import { SURFACE_FRAGMENT_GLSL, SURFACE_VERTEX_GLSL } from "@/game/crowd/shaders/surface";

export type CrowdUniforms = {
  uTime: IUniform<number>;
  uBall: IUniform<Vector3>;
  uBallLate: IUniform<Vector3>;
  uMood: IUniform<Texture>;
  uMoodNow: IUniform<number>;
  uWave: IUniform<Vector2>;
  uPulse: IUniform<Vector3>;
  uAtlas: IUniform<Texture>;
};

export const createUniforms = (mood: Texture, atlas: Texture): CrowdUniforms => ({
  uTime: { value: 0 },
  uBall: { value: new Vector3() },
  uBallLate: { value: new Vector3() },
  uMood: { value: mood },
  uMoodNow: { value: 0 },
  uWave: { value: new Vector2() },
  uPulse: { value: new Vector3() },
  uAtlas: { value: atlas },
});

/**
 * With MSAA a pixel can be shaded although its center is outside the triangle. On the slivers these
 * small figures are made of, light would then be extrapolated to huge or negative values, which bloom
 * turns into white blobs. `centroid` samples inside the triangle instead.
 */
const LIGHT_VARYING = "centroid varying vec3 vLight;";
const BOUNCE_VARYINGS = "centroid varying float vOpen;\ncentroid varying vec3 vBounce;";

/** Seats in the stands: thousands of people, so the light is per vertex and there are no shadows. */
const createBowlMaterial = (uniforms: CrowdUniforms) =>
  new ShaderMaterial({
    name: "crowd-bowl",
    uniforms,
    vertexShader: `
      ${POSE_GLSL}
      ${SURFACE_VERTEX_GLSL}
      ${BOWL_LIGHT_GLSL}
      ${LIGHT_VARYING}
      void main() {
        vec3 posed;
        vec3 facingOut;
        posePerson(posed, facingOut);
        dressPerson();
        vec4 world = modelMatrix * vec4(posed, 1.0);
        // The row in front hides the light from laps and feet.
        float open = aRig.w * mix(0.25, 1.0, smoothstep(0.05, 0.85, posed.y - aSeat.y));
        vLight = bowlLight(world.xyz, facingOut, normalize(cameraPosition - world.xyz), open);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      ${SURFACE_FRAGMENT_GLSL}
      ${LIGHT_VARYING}
      void main() {
        gl_FragColor = vec4(personColor() * vLight + personGlow(), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

/**
 * People at floor level share the real lights and shadows of the court, plus the light the hardwood
 * throws back at them, which no lamp in the scene provides.
 */
const createFloorMaterial = (uniforms: CrowdUniforms) => {
  const material = new MeshStandardMaterial({ name: "crowd-floor", roughness: 0.82 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${POSE_GLSL}\n${SURFACE_VERTEX_GLSL}\n${FLOOR_BOUNCE_GLSL}\n${BOUNCE_VARYINGS}`)
      .replace(
        "#include <beginnormal_vertex>",
        `vec3 posed;
        vec3 objectNormal;
        posePerson(posed, objectNormal);
        dressPerson();
        vOpen = aRig.w;
        vBounce = courtBounce((modelMatrix * vec4(posed, 1.0)).xyz, objectNormal);`,
      )
      .replace("#include <begin_vertex>", "vec3 transformed = posed;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${SURFACE_FRAGMENT_GLSL}\n${BOUNCE_VARYINGS}`)
      .replace("#include <color_fragment>", "diffuseColor.rgb = personColor() * vOpen;")
      .replace(
        "#include <lights_fragment_end>",
        "#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += vBounce * diffuseColor.rgb * vOpen;",
      )
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += personGlow();");
  };
  return material;
};

const createDepthMaterial = (uniforms: CrowdUniforms) =>
  new ShaderMaterial({
    name: "crowd-depth",
    uniforms,
    side: DoubleSide,
    vertexShader: `
      ${POSE_GLSL}
      void main() {
        vec3 posed;
        vec3 facingOut;
        posePerson(posed, facingOut);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(posed, 1.0);
      }`,
    fragmentShader: "void main() { gl_FragColor = vec4(1.0); }",
  });

export type CrowdMaterials = { bowl: Material; floor: Material; depth: Material };

export const createMaterials = (uniforms: CrowdUniforms): CrowdMaterials => ({
  bowl: createBowlMaterial(uniforms),
  floor: createFloorMaterial(uniforms),
  depth: createDepthMaterial(uniforms),
});
