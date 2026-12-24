import { DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat } from "three";

import { writeDistanceField } from "@/game/court/floor/distanceField";
import { drawLettering, fitLettering, type LetteringStyle } from "@/game/court/lettering";

/**
 * Lettering and the center mark, stored as distance fields so their edges stay sharp when the
 * camera is right above them. The shader turns distances into fills and outlines.
 *
 * The center mark uses all four channels as layers. The words sit in rows below it, in red.
 */
const WIDTH = 1024;
const RANGE = 12;

/** Size on the floor in meters, and the slice of the atlas in pixels. */
export type Decal = { width: number; height: number; x: number; y: number; w: number; h: number };

const slice = (width: number, x: number, y: number, w: number, h: number): Decal => ({
  width, height: (width * h) / w, x, y, w, h,
});

export const ART = {
  center: slice(5.9, 0, 0, WIDTH, 660),
  garden: slice(5.2, 0, 660, WIDTH, 100),
  newYork: slice(5.0, 0, 760, 620, 124),
  knicks: slice(5.0, 0, 884, 620, 124),
} as const;

const HEIGHT = 1008;

/** Meters covered by the full 0 to 1 span of a stored distance. */
export const fieldSpan = (decal: Decal) => (decal.width / decal.w) * RANGE * 2 * (128 / 127);

type Paint = (context: CanvasRenderingContext2D, w: number, h: number) => void;

/** Fills the slice from side to side, less room for the outline. */
const word = (text: string, margin: number, style: LetteringStyle): Paint => (context, w, h) => {
  drawLettering(context, text, margin, (h + style.size) / 2, fitLettering(text, w - margin * 2, style));
};

/** Seams of a basketball seen from the front: a cross and two bowed lines. */
const seams = (context: CanvasRenderingContext2D, r: number) => {
  context.beginPath();
  context.moveTo(0, -r);
  context.lineTo(0, r);
  context.moveTo(-r, 0);
  context.lineTo(r, 0);
  for (const side of [-1, 1]) {
    context.moveTo(side * r * 0.72, -r * 0.72);
    context.bezierCurveTo(side * r * 0.24, -r * 0.4, side * r * 0.24, r * 0.4, side * r * 0.72, r * 0.72);
  }
  context.stroke();
};

/** [left, width, height] of each block, in shares of the ball radius. An invented skyline. */
const SKYLINE: readonly [number, number, number][] = [
  [-0.98, 0.1, 0.2], [-0.88, 0.09, 0.34], [-0.79, 0.12, 0.25], [-0.67, 0.08, 0.5], [-0.59, 0.11, 0.38],
  [-0.48, 0.09, 0.6], [-0.39, 0.12, 0.44], [-0.27, 0.1, 0.54], [-0.17, 0.34, 0.5], [-0.12, 0.24, 0.72],
  [-0.07, 0.14, 0.88], [-0.035, 0.07, 0.98], [-0.01, 0.02, 1.2], [0.17, 0.1, 0.42], [0.27, 0.11, 0.62],
  [0.38, 0.09, 0.4], [0.47, 0.1, 0.52], [0.57, 0.1, 0.32], [0.67, 0.08, 0.44], [0.75, 0.12, 0.26], [0.87, 0.1, 0.18],
];

const centerLayers = (): Paint[] => {
  const place = (context: CanvasRenderingContext2D, w: number, h: number) => {
    context.translate(w / 2, h / 2);
    // Radius of the ball: 1.42 m on the floor.
    return (1.42 / ART.center.width) * w;
  };
  const bannerHalf = (w: number) => ({ x: w * 0.485, y: w * 0.104 });

  const ball: Paint = (context, w, h) => {
    const r = place(context, w, h);
    context.beginPath();
    context.arc(0, 0, r, 0, Math.PI * 2);
    context.fill();
  };
  const ink: Paint = (context, w, h) => {
    const r = place(context, w, h);
    context.save();
    context.beginPath();
    context.arc(0, 0, r, 0, Math.PI * 2);
    context.clip();
    context.lineWidth = r * 0.045;
    seams(context, r);
    const base = -bannerHalf(w).y + 1;
    for (const [left, width, height] of SKYLINE) {
      context.fillRect(left * r, base - height * r * 0.5, width * r + 0.5, height * r * 0.5);
    }
    context.restore();
  };
  const banner: Paint = (context, w, h) => {
    place(context, w, h);
    const { x, y } = bannerHalf(w);
    const notch = y * 0.55;
    context.beginPath();
    context.moveTo(-x, -y);
    context.lineTo(x, -y);
    context.lineTo(x - notch, 0);
    context.lineTo(x, y);
    context.lineTo(-x, y);
    context.lineTo(-x + notch, 0);
    context.closePath();
    context.fill();
  };
  const letters = word("NEW YORK", 92, { size: 118, weight: 0.24, spacing: 0.17 });
  return [ball, ink, banner, letters];
};

export const createFloorArt = () => {
  const pixels = new Uint8Array(WIDTH * HEIGHT * 4);
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = ART.center.h;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;

  const write = (decal: Decal, channel: number, draw: Paint) => {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    draw(context, decal.w, decal.h);
    writeDistanceField(context.getImageData(0, 0, decal.w, decal.h), RANGE, pixels, WIDTH, decal.x, decal.y, channel);
  };
  centerLayers().forEach((draw, channel) => write(ART.center, channel, draw));
  write(ART.garden, 0, word("MADISON SQUARE GARDEN", 16, { size: 66, weight: 0.17, spacing: 0.17 }));
  write(ART.newYork, 0, word("NEW YORK", 16, { size: 92, weight: 0.24, spacing: 0.15 }));
  write(ART.knicks, 0, word("KNICKS", 16, { size: 92, weight: 0.24, spacing: 0.15 }));

  const texture = new DataTexture(pixels, WIDTH, HEIGHT, RGBAFormat);
  texture.colorSpace = NoColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
};

/** Atlas slice as offset and scale in texture coordinates. Row 0 of the data is v = 0. */
export const artRect = (decal: Decal): [number, number, number, number] => [
  decal.x / WIDTH, decal.y / HEIGHT, decal.w / WIDTH, decal.h / HEIGHT,
];
