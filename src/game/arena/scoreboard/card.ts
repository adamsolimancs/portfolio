import { CanvasTexture, NoColorSpace } from "three";

import { createCanvas, drawText, measureText } from "@/game/arena/lettering";

/**
 * The words of a takeover graphic, stored as masks: red is the letters, green their block shadow
 * and blue the small line. A shader adds color and motion, so one upload per cue is enough.
 */
export const CARD = { width: 640, height: 360 } as const;

const MARGIN = 34;

export const createCard = () => {
  const g = createCanvas(CARD.width, CARD.height);
  const texture = new CanvasTexture(g.canvas);
  texture.colorSpace = NoColorSpace;
  texture.anisotropy = 4;

  const draw = (lines: readonly string[], sub: string) => {
    const { width, height } = CARD;
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "#000";
    g.fillRect(0, 0, width, height);
    // Each mask goes to its own channel.
    g.globalCompositeOperation = "lighter";

    const room = height - MARGIN * 2 - (sub ? 58 : 0);
    const gap = 16;
    const tallest = (room - gap * (lines.length - 1)) / lines.length;
    const style = { weight: 1.55, tracking: 0.5, slant: 0.14 };
    const sizes = lines.map((line) => {
      const natural = measureText(line, { ...style, size: 100 });
      return Math.min(tallest, 190, ((width - MARGIN * 2.4) / natural) * 100);
    });
    const block = sizes.reduce((sum, size) => sum + size, gap * (lines.length - 1));
    let y = MARGIN + (room - block) / 2;
    lines.forEach((line, i) => {
      const at = { ...style, size: sizes[i], x: width / 2, align: "center" as const };
      for (let depth = 9; depth > 0; depth--) drawText(g, line, { ...at, x: width / 2 + depth, y: y + depth, color: "#0f0" });
      drawText(g, line, { ...at, y, color: "#f00" });
      y += sizes[i] + gap;
    });
    if (sub) drawText(g, sub, { size: 34, weight: 1.3, tracking: 1.1, x: width / 2, y: height - MARGIN - 36, color: "#00f", align: "center" });
    texture.needsUpdate = true;
  };

  return { texture, draw, dispose: () => texture.dispose() };
};
