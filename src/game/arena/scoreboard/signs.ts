import { CanvasTexture, SRGBColorSpace, type WebGLRenderer } from "three";

import { createCanvas, drawText, measureText } from "@/game/arena/lettering";
import { regionUv } from "@/game/arena/scoreboard/board";

/** Lettering on the scoreboard that never changes, drawn once. */
const WIDTH = 1024;
const HEIGHT = 512;
const BAND = [0, 0, 1024, 112] as const;
const CORNER_TOP = [0, 128, 256, 184] as const;
const CORNER_MAIN = [272, 128, 184, 384] as const;

export const SIGN = {
  band: regionUv(BAND, WIDTH, HEIGHT),
  cornerTop: regionUv(CORNER_TOP, WIDTH, HEIGHT),
  cornerMain: regionUv(CORNER_MAIN, WIDTH, HEIGHT),
};

const AMBER = "#ffb01c";
const SPACE_BETWEEN_WORDS = 20;

/** The amber sign that has crowned the scoreboard for years: tall narrow letters, big initials. */
const drawBand = (g: CanvasRenderingContext2D) => {
  const [x, y, width, height] = BAND;
  g.fillStyle = "#050403";
  g.fillRect(x, y, width, height);
  g.fillStyle = AMBER;
  g.fillRect(x, y + 5, width, 4);
  g.fillRect(x, y + height - 9, width, 4);

  const big = { size: 74, weight: 1, stretch: 0.66, tracking: 0.5 };
  const small = { size: 58, weight: 1.2, stretch: 0.66, tracking: 0.6 };
  const words = ["MADISON", "SQUARE", "GARDEN"];
  const widths = words.map((word) => measureText(word[0], big) + 6 + measureText(word.slice(1), small));
  const total = widths.reduce((sum, value) => sum + value, SPACE_BETWEEN_WORDS * 2);
  let cursor = x + (width - total) / 2;
  const base = y + 93;
  words.forEach((word, i) => {
    drawText(g, word[0], { ...big, x: cursor, y: base - big.size, color: AMBER });
    drawText(g, word.slice(1), { ...small, x: cursor + measureText(word[0], big) + 6, y: base - small.size, color: AMBER });
    cursor += widths[i] + SPACE_BETWEEN_WORDS;
  });
};

const drawCorners = (g: CanvasRenderingContext2D) => {
  {
    const [x, y, width, height] = CORNER_TOP;
    g.fillStyle = "#e9741a";
    g.fillRect(x, y, width, height);
    drawText(g, "NEW", { size: 66, weight: 1.5, x: x + width / 2, y: y + 20, color: "#fff", align: "center" });
    drawText(g, "YORK", { size: 66, weight: 1.5, x: x + width / 2, y: y + 98, color: "#fff", align: "center" });
  }
  const [x, y, width, height] = CORNER_MAIN;
  g.save();
  g.beginPath();
  g.rect(x, y, width, height);
  g.clip();
  g.fillStyle = "#07478c";
  g.fillRect(x, y, width, height);
  // Rising diagonals, so the narrow panel does not read as a blank strip.
  for (let i = 0; i < 9; i++) {
    g.fillStyle = i % 4 === 1 ? "#e9741a" : "#0b63bb";
    g.beginPath();
    const top = y + i * 74 - 60;
    g.moveTo(x, top + 90);
    g.lineTo(x + width, top);
    g.lineTo(x + width, top + 30);
    g.lineTo(x, top + 120);
    g.fill();
  }
  // The panel narrows toward the bottom, so the word sits high and leaves room there.
  g.translate(x + width / 2, y + height / 2 - 12);
  g.rotate(-Math.PI / 2);
  drawText(g, "KNICKS", { size: 71, weight: 1.9, tracking: 0.7, x: 0, y: -33, color: "#04264d", align: "center" });
  drawText(g, "KNICKS", { size: 67, weight: 1.35, tracking: 0.97, x: 0, y: -36, color: "#fff", align: "center" });
  g.restore();
};

export const createSigns = (renderer: WebGLRenderer) => {
  const g = createCanvas(WIDTH, HEIGHT);
  drawBand(g);
  drawCorners(g);
  const texture = new CanvasTexture(g.canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return texture;
};
