import { CanvasTexture, SRGBColorSpace, type WebGLRenderer } from "three";

import { createCanvas, drawText, type TextStyle } from "@/game/arena/lettering";
import type { FrameState } from "@/game/core/types";

/**
 * One canvas holds every live number in the building. It is redrawn only when a number changes.
 * Regions are [x, y, width, height] in pixels.
 */
const WIDTH = 1024;
const HEIGHT = 512;
export const REGION = {
  /** The ring above the main screens. */
  ring: [0, 0, 1024, 220],
  /** The screens under the scoreboard that face the floor. */
  under: [0, 224, 768, 200],
  /** The score on the ribbon boards. */
  ribbon: [0, 432, 1024, 80],
} as const;

type Region = readonly [number, number, number, number];

/** Region as [left, bottom, width, height] in texture coordinates. */
export const regionUv = ([x, y, width, height]: Region, canvasWidth = WIDTH, canvasHeight = HEIGHT) =>
  [x / canvasWidth, 1 - (y + height) / canvasHeight, width / canvasWidth, height / canvasHeight] as const;

const BLUE = "#0a5fb4";
const BLUE_DARK = "#04305f";
const ORANGE = "#ff8a1f";
const WHITE = "#ffffff";
const GREY = "#2b313d";
const GREY_DARK = "#171b24";
const AMBER = "#ffb21a";
const RED = "#ff3524";

const formatClock = (clock: number) => {
  if (clock < 10) return Math.max(0, clock).toFixed(1);
  const seconds = Math.ceil(clock);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

type Side = { name: string; value: string; from: string; to: string };
type Content = { left: Side; right: Side; top: string; middle: string; hot: boolean } | { message: string; sub: string };

const contentOf = (state: FrameState): Content => {
  if (state.phase === "menu") return { message: "WELCOME TO THE GARDEN", sub: "NEW YORK BASKETBALL" };
  if (state.mode === "shootaround") {
    const percent = state.attempts ? Math.round((state.makes / state.attempts) * 100) : 0;
    return {
      left: { name: "MAKES", value: `${state.makes}/${state.attempts}`, from: BLUE, to: BLUE_DARK },
      right: { name: "STREAK", value: String(state.streak), from: state.streak >= 3 ? "#d9600a" : GREY, to: state.streak >= 3 ? "#8a3300" : GREY_DARK },
      top: "PCT",
      middle: `${percent}`,
      hot: false,
    };
  }
  return {
    left: { name: "NEW YORK", value: String(state.home), from: BLUE, to: BLUE_DARK },
    right: { name: "VISITORS", value: String(state.away), from: GREY, to: GREY_DARK },
    top: state.phase === "over" ? "FINAL" : state.overtime ? "OT" : "4TH",
    middle: formatClock(state.clock),
    hot: state.clock < 10,
  };
};

const heavy = (size: number): TextStyle => ({ size, weight: 1.5, tracking: 0.5 });

const drawPanel = (g: CanvasRenderingContext2D, side: Side, x: number, y: number, width: number, height: number) => {
  const gradient = g.createLinearGradient(0, y, 0, y + height);
  gradient.addColorStop(0, side.from);
  gradient.addColorStop(1, side.to);
  g.fillStyle = gradient;
  g.fillRect(x, y, width, height);
};

const drawScore = (g: CanvasRenderingContext2D, [x, y, width, height]: Region, content: Content, stacked: boolean) => {
  if ("message" in content) {
    drawPanel(g, { name: "", value: "", from: BLUE, to: BLUE_DARK }, x, y, width, height);
    g.fillStyle = ORANGE;
    g.fillRect(x, y, width, height * 0.05);
    g.fillRect(x, y + height * 0.95, width, height * 0.05);
    const size = height * (stacked ? 0.34 : 0.5);
    drawText(g, content.message, { ...heavy(size), x: x + width / 2, y: y + (stacked ? height * 0.2 : (height - size) / 2), color: WHITE, align: "center", maxWidth: width * 0.92 });
    if (stacked) drawText(g, content.sub, { size: height * 0.16, tracking: 1.2, x: x + width / 2, y: y + height * 0.66, color: ORANGE, align: "center" });
    return;
  }

  const middleWidth = width * (stacked ? 0.3 : 0.24);
  const sideWidth = (width - middleWidth) / 2;
  drawPanel(g, content.left, x, y, sideWidth, height);
  drawPanel(g, content.right, x + sideWidth + middleWidth, y, sideWidth, height);
  g.fillStyle = "#04060a";
  g.fillRect(x + sideWidth, y, middleWidth, height);
  g.fillStyle = ORANGE;
  g.fillRect(x, y + height * 0.94, sideWidth, height * 0.06);
  g.fillStyle = "#aab2c0";
  g.fillRect(x + sideWidth + middleWidth, y + height * 0.94, sideWidth, height * 0.06);

  const center = x + width / 2;
  const clockColor = content.hot ? RED : AMBER;
  const pad = height * 0.1;
  if (stacked) {
    [content.left, content.right].forEach((side, i) => {
      const cx = x + sideWidth / 2 + i * (sideWidth + middleWidth);
      drawText(g, side.name, { size: height * 0.17, weight: 1.35, tracking: 0.9, x: cx, y: y + height * 0.1, color: WHITE, align: "center", maxWidth: sideWidth * 0.88 });
      drawText(g, side.value, { ...heavy(height * 0.54), x: cx, y: y + height * 0.34, color: WHITE, align: "center", maxWidth: sideWidth * 0.88, mono: true });
    });
    drawText(g, content.top, { size: height * 0.17, weight: 1.35, tracking: 0.9, x: center, y: y + height * 0.1, color: WHITE, align: "center", maxWidth: middleWidth * 0.86 });
    drawText(g, content.middle, { size: height * 0.42, weight: 1.35, x: center, y: y + height * 0.4, color: clockColor, align: "center", maxWidth: middleWidth * 0.86, mono: true });
    return;
  }
  const size = height * 0.66;
  const top = y + (height * 0.94 - size) / 2;
  const nameSize = height * 0.42;
  const nameTop = y + (height * 0.94 - nameSize) / 2;
  drawText(g, content.left.name, { size: nameSize, weight: 1.3, x: x + pad * 2, y: nameTop, color: WHITE, maxWidth: sideWidth * 0.56 });
  drawText(g, content.left.value, { ...heavy(size), x: x + sideWidth - pad * 2, y: top, color: WHITE, align: "right", maxWidth: sideWidth * 0.34 });
  drawText(g, content.right.value, { ...heavy(size), x: x + sideWidth + middleWidth + pad * 2, y: top, color: WHITE, maxWidth: sideWidth * 0.34 });
  drawText(g, content.right.name, { size: nameSize, weight: 1.3, x: x + width - pad * 2, y: nameTop, color: WHITE, align: "right", maxWidth: sideWidth * 0.56 });
  drawText(g, content.top, { size: nameSize, weight: 1.3, x: x + sideWidth + pad, y: nameTop, color: WHITE, maxWidth: middleWidth * 0.36 });
  drawText(g, content.middle, { size, weight: 1.35, x: x + sideWidth + middleWidth - pad, y: top, color: clockColor, align: "right", maxWidth: middleWidth * 0.54, mono: true });
};

export const createBoard = (renderer: WebGLRenderer, state: FrameState) => {
  const g = createCanvas(WIDTH, HEIGHT);
  const texture = new CanvasTexture(g.canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // Compared number by number, because building a key string every frame would create garbage.
  const drawn: unknown[] = [];
  const now: unknown[] = [];
  return {
    texture,
    update() {
      now[0] = state.phase;
      now[1] = state.mode;
      now[2] = state.home;
      now[3] = state.away;
      now[4] = state.overtime;
      now[5] = state.streak;
      now[6] = state.makes;
      now[7] = state.attempts;
      // The step at which the clock shows a new value: tenths at the end, whole seconds before.
      now[8] = state.clock < 10 ? Math.round(state.clock * 10) / 10 : Math.ceil(state.clock);
      let changed = false;
      for (let i = 0; i < now.length; i++) {
        if (drawn[i] === now[i]) continue;
        drawn[i] = now[i];
        changed = true;
      }
      if (!changed) return;

      const content = contentOf(state);
      g.fillStyle = "#000";
      g.fillRect(0, 0, WIDTH, HEIGHT);
      drawScore(g, REGION.ring, content, true);
      drawScore(g, REGION.under, content, true);
      drawScore(g, REGION.ribbon, content, false);
      texture.needsUpdate = true;
    },
    dispose: () => texture.dispose(),
  };
};
