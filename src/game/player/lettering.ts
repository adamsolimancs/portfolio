/**
 * Block letters drawn for this uniform. Each glyph is a set of center lines on a unit box (y down),
 * stroked with a wide mitered pen, so outlines are just wider strokes underneath. S, 6 and 9 end flat and wide open:
 * hooked ends close up at a distance and make them all look like an 8.
 */
type Glyph = { width: number; path: string };

const OCTAGON = "M.28 0L.72 0L1 .2L1 .8L.72 1L.28 1L0 .8L0 .2Z";

const GLYPHS: Record<string, Glyph> = {
  " ": { width: 0.3, path: "" },
  A: { width: 0.8, path: "M0 1L0 .22L.3 0L.7 0L1 .22L1 1M0 .6L1 .6" },
  D: { width: 0.78, path: "M0 0L.68 0L1 .22L1 .78L.68 1L0 1Z" },
  E: { width: 0.68, path: "M1 0L0 0L0 1L1 1M0 .5L.82 .5" },
  I: { width: 0.02, path: "M.5 0L.5 1" },
  K: { width: 0.76, path: "M0 0L0 1M1 0L.02 .6M.36 .4L1 1" },
  L: { width: 0.64, path: "M0 0L0 1L1 1" },
  M: { width: 1.05, path: "M0 1L0 0L.5 .62L1 0L1 1" },
  N: { width: 0.8, path: "M0 1L0 0L1 1L1 0" },
  O: { width: 0.78, path: OCTAGON },
  R: { width: 0.76, path: "M0 1L0 0L.72 0L1 .17L1 .4L.72 .57L0 .57M.5 .57L1 1" },
  S: { width: 0.74, path: "M.96 0L.26 0L0 .18L0 .32L.26 .5L.74 .5L1 .68L1 .82L.74 1L.04 1" },
  W: { width: 1.2, path: "M0 0L.23 1L.5 .3L.77 1L1 0" },
  Y: { width: 0.82, path: "M0 0L.5 .54L1 0M.5 .54L.5 1" },
  "0": { width: 0.66, path: OCTAGON },
  "1": { width: 0.3, path: "M0 .16L1 0L1 1" },
  "2": { width: 0.66, path: "M0 .28L0 .2L.28 0L.72 0L1 .2L1 .4L0 .8L0 1L1 1" },
  "3": { width: 0.66, path: "M0 .25L0 .2L.28 0L.72 0L1 .18L1 .36L.72 .5L.4 .5M.72 .5L1 .64L1 .82L.72 1L.28 1L0 .8L0 .75" },
  "4": { width: 0.7, path: "M.76 1L.76 0L0 .68L1 .68" },
  "5": { width: 0.66, path: "M1 0L0 0L0 .44L.72 .44L1 .62L1 .8L.72 1L.28 1L0 .8L0 .75" },
  "6": { width: 0.66, path: "M.9 0L.28 0L0 .2L0 .8L.28 1L.72 1L1 .8L1 .68L.72 .48L0 .48" },
  "7": { width: 0.62, path: "M0 0L1 0L.34 1" },
  "8": { width: 0.66, path: "M.28 0L.72 0L1 .16L1 .34L.72 .49L.28 .49L0 .34L0 .16ZM.28 .49L0 .66L0 .82L.28 1L.72 1L1 .82L1 .66L.72 .49" },
  "9": { width: 0.66, path: "M.1 1L.72 1L1 .8L1 .2L.72 0L.28 0L0 .2L0 .32L.28 .52L1 .52" },
};

export type LetterStyle = {
  /** Cap height, stem thickness and gap between letters, in canvas units. */
  height: number;
  stem: number;
  gap: number;
  /** Painted in order: widest outline first, fill last. `grow` widens the stroke on each side. */
  layers: { color: string; grow: number }[];
  /** Height of the arch in canvas units. 0 keeps the line straight. */
  arch?: number;
};

const scaled = (path: string, width: number, height: number) => {
  const shape = new Path2D();
  shape.addPath(new Path2D(path), new DOMMatrix([width, 0, 0, height, 0, 0]));
  return shape;
};

/** Draws `text` centered on x, with the top of the capitals at y. */
export const drawLettering = (g: CanvasRenderingContext2D, text: string, x: number, y: number, style: LetterStyle) => {
  const { height, stem, gap, layers, arch = 0 } = style;
  const inner = height - stem;
  const widths = [...text].map((letter) => GLYPHS[letter].width * inner + stem);
  const total = widths.reduce((sum, width) => sum + width + gap, -gap);

  g.save();
  g.lineJoin = "miter";
  g.miterLimit = 3;
  g.lineCap = "square";
  for (const { color, grow } of layers) {
    let left = -total / 2;
    g.strokeStyle = color;
    g.lineWidth = stem + grow * 2;
    [...text].forEach((letter, i) => {
      const { width, path } = GLYPHS[letter];
      const middle = left + widths[i] / 2;
      const t = (2 * middle) / total;
      g.save();
      g.translate(x + middle, y + arch * t * t + stem / 2);
      g.rotate(Math.atan((4 * arch * t) / total));
      g.translate(-(width * inner) / 2, 0);
      // Square caps carry every stem to full height. The clip trims the slanted ones level with the rest.
      g.beginPath();
      g.rect(-height, -stem / 2 - grow, height * 4, height + grow * 2);
      g.clip();
      g.stroke(scaled(path, width * inner, inner));
      g.restore();
      left += widths[i] + gap;
    });
  }
  g.restore();
};
