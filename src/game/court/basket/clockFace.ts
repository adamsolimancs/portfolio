import { CanvasTexture, SRGBColorSpace } from "three";

import type { GameContext } from "@/game/core/types";

const WIDTH = 416;
const HEIGHT = 256;
const SHOT_SECONDS = 24;

/** Which bars light up for each digit: top, upper right, lower right, bottom, lower left, upper left, middle. */
const BARS: Record<string, string> = {
  "0": "1111110", "1": "0110000", "2": "1101101", "3": "1111001", "4": "0110011",
  "5": "1011011", "6": "1011111", "7": "1110000", "8": "1111111", "9": "1111011",
  "-": "0000001", " ": "0000000",
};

const drawDigit = (context: CanvasRenderingContext2D, digit: string, x: number, y: number, w: number, h: number, t: number) => {
  const flat = (cx: number, cy: number) => {
    const half = (w - t) / 2 - t * 0.12;
    context.moveTo(cx - half, cy);
    context.lineTo(cx - half + t / 2, cy - t / 2);
    context.lineTo(cx + half - t / 2, cy - t / 2);
    context.lineTo(cx + half, cy);
    context.lineTo(cx + half - t / 2, cy + t / 2);
    context.lineTo(cx - half + t / 2, cy + t / 2);
  };
  const tall = (cx: number, cy: number) => {
    const half = (h - t) / 4 - t * 0.12;
    context.moveTo(cx, cy - half);
    context.lineTo(cx + t / 2, cy - half + t / 2);
    context.lineTo(cx + t / 2, cy + half - t / 2);
    context.lineTo(cx, cy + half);
    context.lineTo(cx - t / 2, cy + half - t / 2);
    context.lineTo(cx - t / 2, cy - half + t / 2);
  };
  const left = x + t / 2;
  const right = x + w - t / 2;
  const middle = y + h / 2;
  const upper = y + t / 2 + (h - t) / 4;
  const lower = y + h - t / 2 - (h - t) / 4;
  const bars = [
    () => flat(x + w / 2, y + t / 2), () => tall(right, upper), () => tall(right, lower),
    () => flat(x + w / 2, y + h - t / 2), () => tall(left, lower), () => tall(left, upper), () => flat(x + w / 2, middle),
  ];
  const lit = context.fillStyle;
  bars.forEach((draw, i) => {
    context.fillStyle = BARS[digit][i] === "1" ? lit : "#1a0605";
    context.beginPath();
    draw();
    context.closePath();
    context.fill();
  });
  context.fillStyle = lit;
};

const drawRow = (context: CanvasRenderingContext2D, text: string, y: number, w: number, h: number, t: number) => {
  const gap = w * 0.24;
  const advance = (char: string) => (char === ":" || char === "." ? t + gap : w + gap);
  let x = (WIDTH - ([...text].reduce((sum, char) => sum + advance(char), 0) - gap)) / 2;
  for (const char of text) {
    if (char === ":" || char === ".") {
      const dots = char === ":" ? [0.32, 0.68] : [1 - t / h / 2];
      for (const at of dots) context.fillRect(x, y + h * at - t / 2, t, t);
    } else {
      drawDigit(context, char, x, y, w, h, t);
    }
    x += advance(char);
  }
};

const gameClock = (seconds: number) => {
  if (!Number.isFinite(seconds)) return "-:--";
  const left = Math.max(0, seconds);
  if (left < 60) return left.toFixed(1).padStart(4, " ");
  const whole = Math.ceil(left);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

/** The picture on the shot clocks, shared by both baskets. Redrawn only when a digit changes. */
export const createClockFace = (ctx: GameContext) => {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d")!;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;

  let shot = SHOT_SECONDS;
  let shown = "";

  const reset = () => {
    shot = SHOT_SECONDS;
  };
  const stop = [ctx.events.on("ball:caught", reset), ctx.events.on("game:start", reset), ctx.events.on("game:overtime", reset)];

  const draw = () => {
    const { clock, phase } = ctx.state;
    const top = gameClock(clock);
    // With less than a possession left the shot clock goes dark, as in a real game.
    const off = phase === "playing" && clock < shot;
    const bottom = off ? "  " : String(Math.ceil(shot)).padStart(2, " ");
    if (top + bottom === shown) return;
    shown = top + bottom;
    context.fillStyle = "#050506";
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.fillStyle = "#ffb224";
    drawRow(context, top, 18, 40, 70, 11);
    context.fillStyle = "#ff1606";
    drawRow(context, bottom, 108, 84, 132, 20);
    texture.needsUpdate = true;
  };
  draw();

  return {
    texture,
    update(dt: number) {
      if (ctx.state.phase === "playing") shot = Math.max(0, shot - dt);
      draw();
    },
    dispose() {
      stop.forEach((off) => off());
      texture.dispose();
    },
  };
};

export type ClockFace = ReturnType<typeof createClockFace>;
