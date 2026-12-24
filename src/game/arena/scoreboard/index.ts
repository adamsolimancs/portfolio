import { Color, Frustum, Group, Matrix4, Mesh, ShaderMaterial, Sphere, Texture, Vector3 } from "three";

import { LED } from "@/game/arena/led";
import { createBoard, REGION, regionUv } from "@/game/arena/scoreboard/board";
import { createCard } from "@/game/arena/scoreboard/card";
import { createFeed } from "@/game/arena/scoreboard/feed";
import {
  buildFloorScreen,
  buildMainScreens,
  buildNumberScreens,
  buildSignScreens,
} from "@/game/arena/scoreboard/geometry";
import { createSigns, SIGN } from "@/game/arena/scoreboard/signs";
import type { Show } from "@/game/arena/show";
import type { SharedUniforms } from "@/game/arena/surface";
import { COLOR, LAYER } from "@/game/core/constants";
import type { GameContext } from "@/game/core/types";

const VERTEX = `
  attribute vec2 cell;
  varying vec2 vUv;
  varying vec2 vCell;
  void main() {
    vUv = uv;
    vCell = cell;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

/** Shows a plain texture on LEDs. */
const createImageMaterial = (image: Texture, level: number) =>
  new ShaderMaterial({
    uniforms: { uImage: { value: image }, uLevel: { value: level } },
    vertexShader: VERTEX,
    fragmentShader: `
      uniform sampler2D uImage;
      uniform float uLevel;
      varying vec2 vUv;
      varying vec2 vCell;
      ${LED}
      void main() {
        float near = ledNear(vCell);
        vec3 color = texture2D(uImage, vUv).rgb * uLevel * ledMask(vCell, near);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

/** The main screens: the live picture, with full-screen graphics that wipe over it. */
const createMainMaterial = (card: Texture, feed: Texture | null, shared: SharedUniforms) =>
  new ShaderMaterial({
    defines: feed ? { HAS_FEED: "" } : {},
    uniforms: {
      uTime: shared.uTime,
      uCard: { value: card },
      uFeed: { value: feed },
      /** How much of the screen the graphic covers, 0 to 1. */
      uCover: { value: 1 },
      /** Seconds since the words appeared. */
      uAge: { value: 0 },
      /** Words visible, 0 to 1. */
      uWords: { value: 1 },
      uEnergy: { value: 0 },
      uBack: { value: new Color(COLOR.blue) },
      uAccent: { value: new Color(COLOR.orange) },
    },
    vertexShader: VERTEX,
    fragmentShader: `
      uniform float uTime, uCover, uAge, uWords, uEnergy;
      uniform sampler2D uCard;
      uniform sampler2D uFeed;
      uniform vec3 uBack, uAccent;
      varying vec2 vUv;
      varying vec2 vCell;
      ${LED}
      const vec2 GRID = vec2(426.0, 240.0);

      vec3 graphic(vec2 uv, float near) {
        // Broad diagonals drift across the background.
        float diagonal = uv.x * 1.78 + uv.y * 0.55;
        float speed = 0.12 + uEnergy * 0.5;
        float wave = fract(diagonal * 0.9 - uTime * speed);
        vec3 color = uBack * mix(0.16, 0.5, smoothstep(0.0, 1.0, wave));
        float stripe = smoothstep(0.9, 0.91, wave) - smoothstep(0.97, 0.98, wave);
        color = mix(color, uAccent, stripe * (0.35 + 0.65 * uEnergy));

        // The word again, huge and faint, sliding behind itself.
        vec2 ghost = vec2(fract(uv.x * 0.55 + uTime * 0.05), fract(uv.y * 0.55 + 0.22));
        color += uBack * 0.35 * textureLod(uCard, ghost, 2.0).r * uWords;

        // Words slam in from oversized and settle.
        float land = clamp(uAge / 0.28, 0.0, 1.0);
        float overshoot = 1.0 + 0.045 * sin(min(uAge * 14.0, 6.2831)) * exp(-uAge * 6.0);
        float beat = 1.0 + 0.02 * uEnergy * pow(max(0.0, sin(uTime * 9.0)), 6.0);
        float scale = mix(1.9, 1.0, 1.0 - pow(1.0 - land, 3.0)) * overshoot * beat;
        vec2 at = (uv - 0.5) / scale + 0.5;
        vec4 mask = ledSample(uCard, at, GRID, near) * step(0.0, at.x) * step(at.x, 1.0) * step(0.0, at.y) * step(at.y, 1.0);
        float shown = uWords * smoothstep(0.0, 0.12, uAge);
        color = mix(color, uBack * 0.07, mask.g * shown);
        // A glint runs across the letters.
        float glint = exp(-pow((diagonal - uAge * 2.4 + 0.3) * 5.0, 2.0));
        vec3 ink = mix(vec3(1.0), uAccent * 1.25, smoothstep(0.62, 0.3, uv.y) * 0.18) * (0.9 + 0.5 * glint);
        color = mix(color, ink, mask.r * shown);
        color = mix(color, uAccent * 1.35, mask.b * shown * smoothstep(0.25, 0.45, uAge));
        return color;
      }

      void main() {
        float near = ledNear(vCell);
        vec2 uv = mix(vUv, (floor(vUv * GRID) + 0.5) / GRID, near);
        float wipe = uv.x * 0.78 + uv.y * 0.22;
        float front = uCover * 1.12 - 0.06;
        float covered = 1.0 - smoothstep(front - 0.004, front + 0.004, wipe);
        vec3 color = vec3(0.0);
        #ifdef HAS_FEED
          vec3 picture = ledSample(uFeed, vUv, GRID, near).rgb;
          // Broadcast grade: more contrast and color, and highlights that do not bloom.
          float luma = dot(picture, vec3(0.2126, 0.7152, 0.0722));
          picture = max(mix(vec3(luma), picture, 1.18), 0.0) * 1.35;
          color = picture / (1.0 + 0.45 * picture);
        #endif
        if (covered > 0.0) color = mix(color, graphic(uv, near), covered);
        float edge = exp(-pow((wipe - front) * 38.0, 2.0)) * step(0.001, uCover) * step(uCover, 0.999);
        color = mix(color, uAccent * 1.5, edge);
        gl_FragColor = vec4(color * 0.9 * ledMask(vCell, near), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

/** Rings of light on the square screen that faces straight down. */
const createFloorMaterial = (shared: SharedUniforms) =>
  new ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,
      uPulse: shared.uPulse,
      uBlue: { value: new Color(COLOR.blue) },
      uOrange: { value: new Color(COLOR.orange) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime, uPulse;
      uniform vec3 uBlue, uOrange;
      varying vec2 vUv;
      ${LED}
      void main() {
        vec2 cell = vUv * 64.0;
        float reach = max(abs(vUv.x), abs(vUv.y));
        float wave = fract(reach * 2.0 - uTime * 0.18);
        vec3 color = uBlue * mix(0.12, 0.6, wave);
        color = mix(color, uOrange, smoothstep(0.86, 0.9, wave));
        gl_FragColor = vec4(color * (0.8 + uPulse) * ledMask(cell, ledNear(cell)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

const WIPE_IN = 0.3;
const WIPE_OUT = 0.35;
const IDLE = { lines: ["NEW YORK", "KNICKS"], back: new Color(COLOR.blue), accent: new Color(COLOR.orange) };

/** GardenVision, the scoreboard over center court. */
export const createScoreboard = (ctx: GameContext, show: Show, shared: SharedUniforms) => {
  const { renderer, state, quality } = ctx;
  const board = createBoard(renderer, state);
  const signs = createSigns(renderer);
  const card = createCard();
  const feed = quality.feed ? createFeed(ctx) : null;

  const main = createMainMaterial(card.texture, feed?.texture ?? null, shared);
  const group = new Group();
  group.name = "scoreboard";
  const meshes = [
    new Mesh(buildMainScreens(), main),
    new Mesh(buildNumberScreens(regionUv(REGION.ring), regionUv(REGION.under)), createImageMaterial(board.texture, 0.95)),
    new Mesh(buildSignScreens(SIGN.band, SIGN.cornerTop, SIGN.cornerMain), createImageMaterial(signs, 0.95)),
    new Mesh(buildFloorScreen(), createFloorMaterial(shared)),
  ];
  for (const mesh of meshes) {
    mesh.layers.enable(LAYER.REFLECT);
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  }

  const frustum = new Frustum();
  const projection = new Matrix4();
  const bounds = new Sphere(new Vector3(0, 14, 0), 9);
  const inView = () => {
    projection.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse);
    return frustum.setFromProjectionMatrix(projection).intersectsSphere(bounds);
  };

  const { uCover, uAge, uWords, uEnergy, uBack, uAccent } = main.uniforms;
  let serial = -1;
  let idle = false;
  let frame = 0;
  let sinceFeed = 0;

  const showIdle = () => {
    card.draw(IDLE.lines, "");
    uBack.value.copy(IDLE.back);
    uAccent.value.copy(IDLE.accent);
    uEnergy.value = 0;
    uAge.value = 0;
    idle = true;
  };

  const updateCard = (dt: number) => {
    const { cue } = show;
    uAge.value += dt;
    if (cue && serial !== show.serial) {
      serial = show.serial;
      idle = false;
      card.draw(cue.lines, cue.sub);
      uBack.value.copy(cue.back);
      uAccent.value.copy(cue.accent);
      uEnergy.value = ctx.reducedMotion ? cue.energy * 0.2 : cue.energy;
      uAge.value = 0;
      uWords.value = 1;
    }
    // Without a live picture, or before the game, the graphic never leaves the screen.
    const picture = feed !== null && state.phase !== "menu";
    if (cue) uCover.value = Math.min(1, uCover.value + dt / WIPE_IN);
    else if (picture) uCover.value = Math.max(0, uCover.value - dt / WIPE_OUT);
    else {
      uCover.value = Math.min(1, uCover.value + dt / WIPE_IN);
      if (!idle) {
        uWords.value = Math.max(0, uWords.value - dt / 0.2);
        if (uWords.value === 0) showIdle();
      } else uWords.value = Math.min(1, uWords.value + dt / 0.2);
    }
  };

  const updateFeed = (dt: number) => {
    if (!feed || uCover.value === 1) return;
    sinceFeed += dt;
    // Off camera the screens only show up blurred in the floor, so a slow picture will do.
    const every = inView() ? (quality.tier === "high" ? 2 : 3) : 12;
    if (++frame % every !== 0) return;
    feed.render(sinceFeed);
    sinceFeed = 0;
  };

  showIdle();
  return {
    object: group,
    /** Live numbers, shared with the ribbon boards. */
    numbers: board.texture,
    update(dt: number) {
      board.update();
      updateCard(dt);
      updateFeed(dt);
    },
    dispose() {
      meshes.forEach((mesh) => {
        mesh.geometry.dispose();
        mesh.material.dispose();
      });
      board.dispose();
      signs.dispose();
      card.dispose();
      feed?.dispose();
    },
  };
};
