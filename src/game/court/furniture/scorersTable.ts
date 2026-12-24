import {
  CanvasTexture,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
} from "three";

import { COLOR, LAYER } from "@/game/core/constants";
import { createRandom } from "@/game/core/random";
import { SCORER_X } from "@/game/core/seating";
import type { GameContext } from "@/game/core/types";
import { createBin } from "@/game/court/bin";
import { box, merge, pad } from "@/game/court/geometry";
import { drawLettering, measureLettering } from "@/game/court/lettering";

/** From the first scorer's elbow to the last, with room before the benches start. */
const LENGTH = 9.4;
const HEIGHT = 0.78;
const DEPTH = 0.62;
const FRONT_X = SCORER_X - 0.36;
const SCREEN = { height: 0.6, y: 0.41 } as const;

const PIXELS = { height: 96, width: 4096 } as const;
/** Meters of text per copy of the strip. */
const STRIP = (PIXELS.width / PIXELS.height) * SCREEN.height;
const SPEED = 0.9;

type Panel = { text: string; ink: string; paper: string };

const css = (hex: number) => `#${hex.toString(16).padStart(6, "0")}`;
const BLUE = css(COLOR.blue);
const ORANGE = css(COLOR.orange);
const NAVY = css(COLOR.navy);

const PANELS: Panel[] = [
  { text: "NEW YORK", ink: "#ffffff", paper: BLUE },
  { text: "ADAMESOLIMAN.COM", ink: "#ffffff", paper: NAVY },
  { text: "DEFENSE", ink: NAVY, paper: ORANGE },
  { text: "LET'S GO KNICKS", ink: ORANGE, paper: NAVY },
  { text: "MADISON SQUARE GARDEN", ink: "#ffffff", paper: BLUE },
  { text: "ADAMESOLIMAN.COM", ink: NAVY, paper: ORANGE },
];

const drawStrip = () => {
  const canvas = document.createElement("canvas");
  canvas.width = PIXELS.width;
  canvas.height = PIXELS.height;
  const context = canvas.getContext("2d")!;
  const style = { size: 52, weight: 0.2, spacing: 0.16 };
  const widths = PANELS.map(({ text }) => measureLettering(text, style));
  const padding = (PIXELS.width - widths.reduce((sum, width) => sum + width, 0)) / PANELS.length;
  let x = 0;
  PANELS.forEach(({ text, ink, paper }, i) => {
    const width = widths[i] + padding;
    context.fillStyle = paper;
    context.fillRect(Math.floor(x), 0, Math.ceil(width) + 1, PIXELS.height);
    context.strokeStyle = ink;
    drawLettering(context, text, x + padding / 2, (PIXELS.height + style.size) / 2, style);
    x += width;
  });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 8;
  return texture;
};

/** A picture made of separate round diodes up close, and a smooth image from the court. */
const createScreenMaterial = (map: CanvasTexture) =>
  new ShaderMaterial({
    uniforms: {
      map: { value: map },
      shift: { value: 0 },
      span: { value: LENGTH / STRIP },
      diodes: { value: new Vector2((LENGTH / SCREEN.height) * PIXELS.height, PIXELS.height) },
      level: { value: 0.85 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform float shift, span, level;
      uniform vec2 diodes;
      varying vec2 vUv;
      void main() {
        vec3 color = texture2D(map, vec2(vUv.x * span + shift, vUv.y)).rgb;
        vec2 cell = vUv * diodes;
        float dot_ = 1.0 - smoothstep(0.30, 0.52, length(fract(cell) - 0.5));
        // The average of the dots is about 0.5, so both ends of the blend are equally bright.
        float close = clamp(1.4 - max(fwidth(cell.x), fwidth(cell.y)) * 3.0, 0.0, 1.0);
        gl_FragColor = vec4(color * level * mix(1.0, dot_ * 2.0, close), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

/** Laptops, monitors, papers and cups. No brands, just the clutter of a working table. */
const createClutter = () => {
  const random = createRandom(31);
  const parts = [];
  for (let i = 0; i < 7; i++) {
    const z = -3.6 + i * 1.2;
    const x = SCORER_X + 0.02;
    if (i === 3) {
      // The console that runs the clocks sits in the middle.
      parts.push(pad([0.3, 0.09, 0.52], [x, HEIGHT + 0.045, z], 0x1a1d23, 0.02, 1));
      parts.push(box([0.02, 0.012, 0.4], [x + 0.08, HEIGHT + 0.095, z], 0xff5a2a));
    } else {
      // Open laptop: the lid leans toward the court.
      parts.push(box([0.23, 0.016, 0.33], [x + 0.04, HEIGHT + 0.01, z], 0x3a3e46));
      parts.push(box([0.012, 0.22, 0.33], [0, 0.11, 0], 0x3a3e46).rotateZ(0.28).translate(x - 0.07, HEIGHT + 0.012, z));
    }
    parts.push(box([0.21, 0.004, 0.15], [x + 0.03, HEIGHT + 0.004, z + 0.38 + random() * 0.08], 0xe9e6dc));
    parts.push(pad([0.07, 0.11, 0.07], [x - 0.13 + random() * 0.05, HEIGHT + 0.055, z - 0.34 - random() * 0.1], random() > 0.5 ? 0xe9e6dc : COLOR.orange, 0.03, 1));
  }
  return parts;
};

export const createScorersTable = (ctx: GameContext) => {
  const bin = createBin();
  const object = new Group();
  object.name = "scorer's table";

  const middle = FRONT_X + DEPTH / 2 + 0.02;
  const body = new Mesh(
    bin.add(
      merge([
        pad([DEPTH + 0.06, 0.045, LENGTH + 0.06], [middle, HEIGHT - 0.022, 0], 0x14171d, 0.015, 1),
        box([0.05, HEIGHT - 0.06, LENGTH], [FRONT_X + 0.026, (HEIGHT - 0.04) / 2, 0], 0x0c0e12),
        ...[-1, 1].map((side) => box([DEPTH, HEIGHT - 0.05, 0.04], [middle, (HEIGHT - 0.05) / 2, side * (LENGTH / 2 - 0.02)], 0x0c0e12)),
        ...createClutter(),
      ]),
    ),
    bin.add(new MeshStandardMaterial({ vertexColors: true, roughness: 0.5 })),
  );
  body.castShadow = true;
  body.receiveShadow = true;

  const material = bin.add(createScreenMaterial(bin.add(drawStrip())));
  const screen = new Mesh(bin.add(new PlaneGeometry(LENGTH - 0.04, SCREEN.height)), material);
  screen.position.set(FRONT_X - 0.001, SCREEN.y, 0);
  screen.rotation.y = -Math.PI / 2;
  screen.layers.enable(LAYER.REFLECT);
  screen.layers.enable(LAYER.FEED);

  object.add(body, screen);
  return {
    object,
    update() {
      // Wrapped, because a shift that grows all night would lose precision.
      material.uniforms.shift.value = ((ctx.state.time * SPEED) / STRIP) % 1;
    },
    dispose: () => bin.dispose(),
  };
};
