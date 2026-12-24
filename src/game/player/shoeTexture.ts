import { CanvasTexture, SRGBColorSpace } from "three";

import { COLOR } from "@/game/core/constants";

const css = (hex: number) => `#${hex.toString(16).padStart(6, "0")}`;

/**
 * High-top colorway. The texture wraps around the shoe: x runs heel, outer side, toe, inner side, heel,
 * and y runs from the sole up to the collar.
 */
export const createShoeTexture = () => {
  const [w, h] = [512, 256];
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d")!;
  const band = (color: string, from: number, to: number, left = 0, right = 1) => {
    g.fillStyle = color;
    g.fillRect(left * w, from * h, (right - left) * w, (to - from) * h);
  };
  const shape = (color: string, points: [number, number][]) => {
    g.fillStyle = color;
    g.beginPath();
    points.forEach(([x, y]) => g.lineTo(x * w, y * h));
    g.fill();
  };
  const [blue, deep, orange] = [css(COLOR.blue), css(COLOR.blueDeep), css(COLOR.orange)];

  band("#e6e7ea", 0, 1);
  // Rubber outsole, foam midsole with an orange line, and a heel clip.
  band("#1b2230", 0, 0.1);
  band("#f0f0f0", 0.1, 0.25);
  band(orange, 0.205, 0.232);
  // Upper: knit white forefoot, blue rear quarter that sweeps down toward the toe on both sides.
  for (const mirror of [false, true]) {
    const at = (x: number): number => (mirror ? 1 - x : x);
    shape(blue, [[at(0), 0.25], [at(0.3), 0.25], [at(0.25), 0.42], [at(0.2), 0.66], [at(0.19), 0.92], [at(0), 0.92]]);
    shape(orange, [[at(0.3), 0.25], [at(0.318), 0.25], [at(0.266), 0.42], [at(0.214), 0.66], [at(0.203), 0.92], [at(0.19), 0.92], [at(0.2), 0.66], [at(0.25), 0.42]]);
    shape(deep, [[at(0), 0.25], [at(0.075), 0.25], [at(0.06), 0.55], [at(0.03), 0.62], [at(0), 0.62]]);
    shape("#ffffff", [[at(0.1), 0.34], [at(0.235), 0.34], [at(0.222), 0.4], [at(0.1), 0.52]]);
  }
  // Toe rand, stitching over the toe box, then tongue, collar and laces, which sample the last rows.
  band("#aab0bb", 0.25, 0.3, 0.33, 0.67);
  g.strokeStyle = "#b9bec8";
  g.lineWidth = 1.5;
  for (const row of [0.38, 0.45, 0.52]) {
    g.beginPath();
    g.moveTo(0.36 * w, (row + 0.05) * h);
    g.quadraticCurveTo(0.5 * w, (row - 0.05) * h, 0.64 * w, (row + 0.05) * h);
    g.stroke();
  }
  band(deep, 0.92, 0.945);
  band(blue, 0.945, 0.972);
  band(orange, 0.972, 1);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = false;
  return texture;
};
