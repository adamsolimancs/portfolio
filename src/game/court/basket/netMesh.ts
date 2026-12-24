import {
  CapsuleGeometry,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshStandardMaterial,
  Sphere,
  Vector2,
  Vector3,
} from "three";

import { HOOP } from "@/game/core/constants";
import type { GameContext } from "@/game/core/types";
import { createBin } from "@/game/court/bin";
import { applyBounce } from "@/game/court/basket/bounce";
import { CORD_RADIUS, type NetSimulation } from "@/game/court/basket/netSimulation";

const KNOT_SWELL = 1.45;

/**
 * Draws every piece of cord as a round rope between two simulated points. The two ends are instance
 * attributes, so a frame only uploads positions and the GPU does the rest.
 */
export const createNetMesh = (ctx: GameContext, net: NetSimulation, detailed: boolean) => {
  const bin = createBin();
  const count = net.segments.length / 2;

  const rope = bin.add(new CapsuleGeometry(1, 1, detailed ? 2 : 1, detailed ? 7 : 5));
  const geometry = bin.add(new InstancedBufferGeometry());
  geometry.index = rope.index;
  geometry.attributes.position = rope.attributes.position;
  geometry.attributes.normal = rope.attributes.normal;
  geometry.instanceCount = count;
  // The cords move in the shader, so three cannot compute this itself.
  geometry.boundingSphere = new Sphere(new Vector3(0, -HOOP.netLength / 2, 0), 0.7);

  const swell = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    swell[i * 2] = net.segments[i * 2] < net.knots ? KNOT_SWELL : 1;
    swell[i * 2 + 1] = net.segments[i * 2 + 1] < net.knots ? KNOT_SWELL : 1;
  }
  const from = new InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
  const to = new InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
  geometry.setAttribute("cordFrom", from);
  geometry.setAttribute("cordTo", to);
  geometry.setAttribute("cordSwell", new InstancedBufferAttribute(swell, 2));

  const material = bin.add(new MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }));
  const pixel = { value: 0 };
  material.onBeforeCompile = (shader) => {
    applyBounce(shader);
    shader.uniforms.pixelAngle = pixel;
    shader.uniforms.cordRadius = { value: CORD_RADIUS };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `
#include <common>
attribute vec3 cordFrom;
attribute vec3 cordTo;
attribute vec2 cordSwell;
uniform float pixelAngle;
uniform float cordRadius;
varying vec2 vBraid;
vec3 cordSide, cordAxis, cordUp;`,
      )
      .replace(
        "#include <beginnormal_vertex>",
        /* glsl */ `
vec3 along = cordTo - cordFrom;
float cordLength = max(length(along), 1e-5);
cordAxis = along / cordLength;
cordSide = normalize(cross(cordAxis, abs(cordAxis.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
cordUp = cross(cordSide, cordAxis);
vec3 objectNormal = cordSide * normal.x + cordAxis * normal.y + cordUp * normal.z;`,
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `
float cordEnd = step(0.0, position.y);
vec3 cordPoint = mix(cordFrom, cordTo, cordEnd);
// Never thinner than about a pixel, so the net does not sparkle from across the court.
float viewDistance = length((modelViewMatrix * vec4(cordPoint, 1.0)).xyz);
float thickness = max(cordRadius * mix(cordSwell.x, cordSwell.y, cordEnd), viewDistance * pixelAngle * 0.55);
vec3 cap = vec3(position.x, position.y - (cordEnd - 0.5), position.z) * thickness;
vec3 transformed = cordPoint + cordSide * cap.x + cordAxis * cap.y + cordUp * cap.z;
vBraid = vec2(cordEnd * cordLength, atan(position.z, position.x));`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vBraid;")
      .replace(
        "#include <map_fragment>",
        /* glsl */ `
// Twisted strands, visible only from close up.
float twist = vBraid.x * 900.0 + vBraid.y * 2.0;
diffuseColor.rgb *= 1.0 - (0.16 - 0.16 * sin(twist)) * clamp(1.0 - fwidth(twist) * 0.6, 0.0, 1.0);`,
      );
  };

  const mesh = new Mesh(geometry, material);
  mesh.name = "net";

  const size = new Vector2();
  const upload = () => {
    const { positions, segments } = net;
    for (let i = 0; i < count; i++) {
      const a = segments[i * 2] * 3;
      const b = segments[i * 2 + 1] * 3;
      from.setXYZ(i, positions[a], positions[a + 1], positions[a + 2]);
      to.setXYZ(i, positions[b], positions[b + 1], positions[b + 2]);
    }
    from.needsUpdate = true;
    to.needsUpdate = true;
  };
  upload();

  return {
    mesh,
    upload,
    /** Size of one pixel as an angle, for the minimum cord thickness. */
    measure() {
      ctx.renderer.getDrawingBufferSize(size);
      pixel.value = 2 / (ctx.camera.projectionMatrix.elements[5] * size.y);
    },
    dispose: () => bin.dispose(),
  };
};
