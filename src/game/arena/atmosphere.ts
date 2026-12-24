import {
  AdditiveBlending,
  BufferAttribute,
  Color,
  CustomBlending,
  DstColorFactor,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  ShaderMaterial,
  Vector3,
} from "three";

import { ceilingHeight } from "@/game/arena/ceiling";
import { COURT_RIGS } from "@/game/arena/rigging";
import type { Show } from "@/game/arena/show";
import { bowlOffset, type SharedUniforms } from "@/game/arena/surface";
import { COLOR } from "@/game/core/constants";
import { ROWS } from "@/game/core/seating";
import type { GameContext } from "@/game/core/types";

/** Moving spotlights for the menu and the win. They hang in a ring around the scoreboard. */
const SPOTS = 8;
const SPOT_RING = 21;
const BEAMS = COURT_RIGS.length + SPOTS;
const SIDES = 20;

/** Height of the crowd's heads, so a sweeping spot lands on people and not under them. */
const landingHeight = (x: number, z: number) => {
  const offset = bowlOffset(x, z);
  if (offset <= 0) return 0.015;
  const row = ROWS.find((candidate) => offset < candidate.offset + candidate.depth) ?? ROWS[ROWS.length - 1];
  return row.height + 1.25;
};

const buildCone = () => {
  const geometry = new InstancedBufferGeometry();
  const rim: number[] = [];
  for (let i = 0; i < SIDES; i++) {
    const [a, b] = [i / SIDES, (i + 1) / SIDES].map((share) => share * Math.PI * 2);
    for (const [angle, along] of [[a, 0], [b, 0], [b, 1], [a, 0], [b, 1], [a, 1]]) rim.push(Math.cos(angle), Math.sin(angle), along);
  }
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(rim), 3));
  geometry.instanceCount = BEAMS;
  return geometry;
};

const buildPool = () => {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geometry.instanceCount = SPOTS;
  return geometry;
};

/** Visible beams from the light rigs, and spotlights that sweep the building. */
export const createAtmosphere = (ctx: GameContext, show: Show, shared: SharedUniforms) => {
  const { state } = ctx;
  const from = new InstancedBufferAttribute(new Float32Array(BEAMS * 3), 3);
  const to = new InstancedBufferAttribute(new Float32Array(BEAMS * 3), 3);
  const tint = new InstancedBufferAttribute(new Float32Array(BEAMS * 3), 3);
  const radii = new InstancedBufferAttribute(new Float32Array(BEAMS * 2), 2);

  const cone = buildCone();
  cone.setAttribute("from", from);
  cone.setAttribute("to", to);
  cone.setAttribute("tint", tint);
  cone.setAttribute("radii", radii);

  const poolAt = new InstancedBufferAttribute(new Float32Array(SPOTS * 3), 3);
  const poolUp = new InstancedBufferAttribute(new Float32Array(SPOTS * 3), 3);
  const poolTint = new InstancedBufferAttribute(new Float32Array(SPOTS * 3), 3);
  const pool = buildPool();
  pool.setAttribute("at", poolAt);
  pool.setAttribute("up", poolUp);
  pool.setAttribute("tint", poolTint);

  COURT_RIGS.forEach(([x, y, z], i) => {
    from.setXYZ(i, x, y - 0.1, z);
    to.setXYZ(i, x * 0.35, 0, z * 0.5);
    radii.setXY(i, 1.7, 6.5);
  });
  for (let i = 0; i < SPOTS; i++) {
    const angle = ((i + 0.5) / SPOTS) * Math.PI * 2;
    from.setXYZ(COURT_RIGS.length + i, Math.cos(angle) * SPOT_RING, ceilingHeight(SPOT_RING) - 1, Math.sin(angle) * SPOT_RING);
    radii.setXY(COURT_RIGS.length + i, 0.16, 1.7);
  }

  const beamMaterial = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uTime: shared.uTime },
    vertexShader: `
      attribute vec3 from, to, tint;
      attribute vec2 radii;
      varying vec3 vTint;
      varying vec3 vNormal;
      varying vec3 vView;
      varying float vAlong;
      varying vec3 vWorld;
      void main() {
        vec3 axis = normalize(to - from);
        vec3 side = normalize(cross(axis, vec3(0.0, 0.0, 1.0)));
        vec3 other = cross(axis, side);
        vec3 around = side * position.x + other * position.y;
        vec3 world = mix(from, to, position.z) + around * mix(radii.x, radii.y, position.z);
        // A beam with no light collapses to a point and costs nothing.
        if (tint.r + tint.g + tint.b < 0.0005) world = from;
        vTint = tint;
        vAlong = position.z;
        vWorld = world;
        vNormal = around;
        vView = cameraPosition - world;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vTint;
      varying vec3 vNormal;
      varying vec3 vView;
      varying float vAlong;
      varying vec3 vWorld;
      void main() {
        // Thickest through the middle of the cone, nothing at the outline.
        float facing = abs(dot(normalize(vNormal), normalize(vView)));
        float body = facing * facing * facing;
        // Antialiasing can sample just outside a thin triangle, where vAlong is far below zero and
        // exp() would return an enormous number that the bloom smears over the whole picture.
        float along = clamp(vAlong, 0.0, 1.0);
        float fade = (1.0 - smoothstep(0.35, 1.0, along)) * exp(-along * 1.6);
        float dust = 0.82 + 0.18 * sin(vWorld.x * 0.9 + uTime * 0.21) * sin(vWorld.y * 0.7 - uTime * 0.16) * sin(vWorld.z * 0.8 + uTime * 0.13);
        gl_FragColor = vec4(vTint * body * fade * dust, 1.0);
      }`,
  });

  // Multiplies what is already on screen, so the light picks up the color of the people and the floor.
  const poolMaterial = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: DstColorFactor,
    blendDst: OneFactor,
    vertexShader: `
      attribute vec3 at, up, tint;
      varying vec2 vSpot;
      varying vec3 vTint;
      void main() {
        vec3 side = normalize(cross(up, vec3(0.0, 0.0, 1.0)));
        vec3 world = at + (side * position.x + cross(up, side) * position.y) * 3.1;
        if (tint.r + tint.g + tint.b < 0.0005) world = at;
        vSpot = position.xy;
        vTint = tint;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vSpot;
      varying vec3 vTint;
      void main() {
        float reach = length(vSpot);
        float light = (1.0 - smoothstep(0.42, 1.0, reach)) * (0.75 + 0.25 * smoothstep(0.0, 0.5, reach));
        gl_FragColor = vec4(vTint * light, 1.0);
      }`,
  });

  const beams = new Mesh(cone, beamMaterial);
  const pools = new Mesh(pool, poolMaterial);
  const object = new Group();
  object.name = "atmosphere";
  // Pools first: they brighten the finished picture, and the beams then lie on top of it.
  pools.renderOrder = 2;
  beams.renderOrder = 3;
  for (const mesh of [beams, pools]) {
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    object.add(mesh);
  }

  const warm = new Color(1, 0.86, 0.66);
  const white = new Color(1, 0.94, 0.86);
  const palette = [new Color(COLOR.blue).multiplyScalar(2.2), new Color(COLOR.orange), white];
  const target = new Vector3();
  const color = new Color();
  const speed = ctx.reducedMotion ? 0.25 : 1;
  // Without the composer the picture is already tone mapped when a pool multiplies it, so it needs less.
  const gain = ctx.quality.bloom ? 1 : 0.4;
  const moving = [to, tint, poolAt, poolUp, poolTint];

  return {
    object,
    update() {
      const { time } = state;
      const rig = 0.034 * (1 + shared.uPulse.value * 1.6);
      for (let i = 0; i < COURT_RIGS.length; i++) tint.setXYZ(i, warm.r * rig, warm.g * rig, warm.b * rig);

      const celebrating = state.phase === "over";
      const t = time * speed * (celebrating ? 0.75 : 0.32);
      pools.visible = show.sweep > 0.01;
      for (let i = 0; i < SPOTS; i++) {
        // Neighbors run half a turn apart, so the beams cross and part over the floor.
        const phase = (i * Math.PI * 2) / SPOTS;
        const swing = i % 2 ? 1 : -1;
        const reach = 13 + 11 * Math.sin(t * 0.9 + phase * 3);
        const angle = phase + swing * Math.sin(t * 0.7 + phase) * 1.5 + Math.PI;
        target.set(Math.cos(angle) * reach, 0, Math.sin(angle) * reach * 1.25);
        target.y = landingHeight(target.x, target.z);
        const beam = COURT_RIGS.length + i;
        to.setXYZ(beam, target.x, target.y, target.z);
        color.copy(palette[celebrating ? i % 2 : i % 3]).multiplyScalar(show.sweep);
        const level = celebrating ? 0.2 : 0.13;
        tint.setXYZ(beam, color.r * level, color.g * level, color.b * level);

        poolAt.setXYZ(i, target.x, target.y, target.z);
        const offset = bowlOffset(target.x, target.z);
        const flat = Math.hypot(target.x, target.z) || 1;
        const lean = offset > 0 ? 0.5 : 0;
        poolUp.setXYZ(i, (-target.x / flat) * lean, 1 - lean * 0.15, (-target.z / flat) * lean);
        const strength = (offset > 0 ? 5 : 0.55) * gain;
        poolTint.setXYZ(i, color.r * strength, color.g * strength, color.b * strength);
      }
      for (const attribute of moving) attribute.needsUpdate = true;
    },
    dispose() {
      cone.dispose();
      pool.dispose();
      beamMaterial.dispose();
      poolMaterial.dispose();
    },
  };
};
