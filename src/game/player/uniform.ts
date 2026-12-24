import { CanvasTexture, LinearSRGBColorSpace, RepeatWrapping, SRGBColorSpace, type Texture } from "three";

import { COLOR } from "@/game/core/constants";
import { createRandom } from "@/game/core/random";
import { drawLettering, type LetterStyle } from "@/game/player/lettering";

const NAME = "SOLIMAN";
const NUMBER = "2";
const CITY = "NEW YORK";

/** Meters covered by the square texture. The panels are laid out flat in real size, like a sewing pattern. */
export const ATLAS = 1.72;

const css = (hex: number) => `#${hex.toString(16).padStart(6, "0")}`;
const BLUE = css(COLOR.blue);
const DEEP = css(COLOR.blueDeep);
const ORANGE = css(COLOR.orange);
const WHITE = "#e9eaec";

/** Pattern height to texture row: jersey panels start at the top, one block of shorts per leg below. */
const jerseyRow = (height: number) => 0.7 - (height - 1.06);
const shortsRow = (leg: number, height: number) => 0.71 + 0.505 * (leg + 1) - (height - 0.65);

const twill = (height: number, stem: number, arch = 0): LetterStyle => ({
  height,
  stem,
  gap: stem * 0.62,
  arch,
  layers: [
    { color: ORANGE, grow: stem * 0.3 },
    { color: WHITE, grow: stem * 0.13 },
    { color: BLUE, grow: 0 },
  ],
});

const paintJersey = (g: CanvasRenderingContext2D, center: number, front: boolean) => {
  // Side panels run from the armhole to the waist, with an orange pipe on the edge.
  for (const side of [-1, 1]) {
    for (const [color, inset] of [[ORANGE, 0.012], [BLUE, 0]] as const) {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(center + side * (0.236 - inset), jerseyRow(1.42));
      g.quadraticCurveTo(center + side * (0.206 - inset), jerseyRow(1.24), center + side * (0.2 - inset), jerseyRow(1.06));
      g.lineTo(center + side * 0.32, jerseyRow(1.06));
      g.lineTo(center + side * 0.32, jerseyRow(1.42));
      g.fill();
    }
  }

  // Ribbed binding around the neck and the armholes. The curves match the cut of the panels.
  const neck = front
    ? [[0.106, 1.738], [0.097, 1.67], [0.062, 1.583], [0, 1.562], [-0.062, 1.583], [-0.097, 1.67], [-0.106, 1.738]]
    : [[0.106, 1.738], [0.083, 1.706], [0, 1.68], [-0.083, 1.706], [-0.106, 1.738]];
  const arm = [[0.29, 1.355], [0.28, 1.37], [0.235, 1.415], [0.193, 1.52], [0.18, 1.62], [0.18, 1.72]];
  const edges = [neck, arm, arm.map(([x, y]) => [-x, y])];
  g.lineJoin = "round";
  for (const [color, width] of [[ORANGE, 0.052], [WHITE, 0.041], [BLUE, 0.033]] as const) {
    g.strokeStyle = color;
    g.lineWidth = width;
    for (const points of edges) {
      g.beginPath();
      points.forEach(([x, y], i) => {
        const next = points[i + 1];
        if (i === 0) g.moveTo(center + x, jerseyRow(y));
        else if (next) g.quadraticCurveTo(center + x, jerseyRow(y), center + (x + next[0]) / 2, jerseyRow((y + next[1]) / 2));
        else g.lineTo(center + x, jerseyRow(y));
      });
      g.stroke();
    }
  }

  if (front) {
    drawLettering(g, CITY, center, jerseyRow(1.49), twill(0.05, 0.0112, 0.012));
    drawLettering(g, NUMBER, center, jerseyRow(1.4), twill(0.115, 0.025));
  } else {
    drawLettering(g, NAME, center, jerseyRow(1.6), { ...twill(0.044, 0.0098, 0.006), layers: [{ color: BLUE, grow: 0 }] });
    drawLettering(g, NUMBER, center, jerseyRow(1.525), twill(0.2, 0.041));
  }
};

const paintShorts = (g: CanvasRenderingContext2D, leg: number) => {
  // Distance from center front to the outer seam, seen from outside.
  const seam = leg === 0 ? 0.1 + 0.305 : 0.8 - 0.305;
  const row = (height: number) => shortsRow(leg, height);
  for (const [color, width] of [[ORANGE, 0.158], [WHITE, 0.138], [BLUE, 0.122]] as const) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(seam - width * 0.32, row(1.17));
    g.quadraticCurveTo(seam - width * 0.36, row(0.86), seam - width * 0.72, row(0.64));
    g.lineTo(seam + width * 0.72, row(0.64));
    g.quadraticCurveTo(seam + width * 0.36, row(0.86), seam + width * 0.32, row(1.17));
    g.fill();
  }
  for (const [color, from, to] of [[ORANGE, 0.64, 0.683], [WHITE, 0.64, 0.677], [BLUE, 0.64, 0.671]] as const) {
    g.fillStyle = color;
    g.fillRect(0, row(to), 0.95, to - from);
  }
  g.fillStyle = BLUE;
  g.fillRect(0, row(1.18), 0.95, 0.063);
  g.fillStyle = ORANGE;
  g.fillRect(0, row(1.117), 0.95, 0.005);

  // Small city mark above the hem on the front of the left leg.
  if (leg === 0) drawLettering(g, "NY", 0.215, row(0.79), twill(0.052, 0.0135));
};

/** Sleeve, wristband, headband and socks share the narrow column on the right. */
const paintGear = (g: CanvasRenderingContext2D) => {
  const block = (color: string, y: number, height: number) => {
    g.fillStyle = color;
    g.fillRect(1.23, y, 0.49, height);
  };
  block(BLUE, 0, 0.55);
  block(ORANGE, 0.034, 0.008);
  block(DEEP, 0.0, 0.034);
  block(DEEP, 0.52, 0.03);
  block(BLUE, 0.55, 0.08);
  block(ORANGE, 0.582, 0.013);
  block(BLUE, 0.625, 0.06);
  block(ORANGE, 0.6515, 0.007);
  for (const y of [0.69, 0.94]) {
    block(WHITE, y - 0.005, 0.25);
    block(BLUE, y + 0.026, 0.02);
    block(ORANGE, y + 0.052, 0.008);
  }
};

const paint = (size: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d")!;
  g.scale(size / ATLAS, size / ATLAS);
  g.fillStyle = WHITE;
  g.fillRect(0, 0, ATLAS, ATLAS);
  const clip = (x: number, y: number, w: number, h: number, draw: () => void) => {
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    draw();
    g.restore();
  };
  clip(0, 0, 0.62, 0.7, () => paintJersey(g, 0.31, true));
  clip(0.62, 0, 0.61, 0.7, () => paintJersey(g, 0.93, false));
  clip(0, 0.7, 0.95, 0.505, () => paintShorts(g, 0));
  clip(0, 1.205, 0.95, 0.515, () => paintShorts(g, 1));
  clip(1.23, 0, 0.49, 1.21, () => paintGear(g));
  return canvas;
};

/** Tiny holes of athletic mesh as a tiling normal map, `cells` holes per side. */
const knit = (size: number, cells: number) => {
  const random = createRandom(11);
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = (y / size) * cells;
      const u = (x / size) * cells + (Math.floor(v) % 2) * 0.5;
      const du = u - Math.floor(u) - 0.5;
      const dv = v - Math.floor(v) - 0.5;
      height[y * size + x] = Math.min(1, Math.hypot(du, dv) * 2.6) + random() * 0.12;
    }
  }
  const image = new ImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = (dx: number, dy: number) => height[((y + dy + size) % size) * size + ((x + dx + size) % size)];
      const nx = at(-1, 0) - at(1, 0);
      const ny = at(0, -1) - at(0, 1);
      const scale = 127 / Math.hypot(nx, ny, 1.6);
      image.data.set([128 + nx * scale, 128 + ny * scale, 128 + 1.6 * scale, 255], (y * size + x) * 4);
    }
  }
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  canvas.getContext("2d")!.putImageData(image, 0, 0);
  return canvas;
};

export type UniformTextures = { map: Texture; weave: Texture; dispose: () => void };

export const createUniformTextures = (size: number, anisotropy: number): UniformTextures => {
  const map = new CanvasTexture(paint(size));
  map.colorSpace = SRGBColorSpace;
  map.flipY = false;
  map.anisotropy = anisotropy;
  const weave = new CanvasTexture(knit(64, 8));
  weave.colorSpace = LinearSRGBColorSpace;
  weave.wrapS = weave.wrapT = RepeatWrapping;
  weave.repeat.setScalar(ATLAS / 0.03);
  weave.anisotropy = anisotropy;
  return {
    map,
    weave,
    dispose() {
      map.dispose();
      weave.dispose();
    },
  };
};
