/**
 * Block lettering drawn for this arena: straight strokes with cut corners, like the numbers on a
 * jersey. Drawing it ourselves makes it look the same on every device, with no font to download.
 *
 * Every glyph is a list of strokes on a grid where the cap height is 1. Points sit on the middle of
 * the stroke. Diagonals run past the edge on purpose: they are trimmed flush at the cap height.
 */
type Stroke = readonly (readonly [number, number])[];
type Glyph = { width: number; strokes: readonly Stroke[] };

const CUT = 0.2;
const W = 0.56;

const glyph = (width: number, ...strokes: Stroke[]): Glyph => ({ width, strokes });

const round = (w: number, c = CUT): Stroke => [
  [0, 0.5], [0, 1 - c], [c, 1], [w - c, 1], [w, 1 - c], [w, c], [w - c, 0], [c, 0], [0, c], [0, 0.5],
];
const bowlTop = (w: number, bottom: number): Stroke => [
  [0, 0], [0, 1], [w - CUT, 1], [w, 1 - CUT], [w, bottom + CUT * 0.8], [w - CUT * 0.8, bottom], [0, bottom],
];

const GLYPHS: Record<string, Glyph> = {
  A: glyph(W, [[0, 0], [0, 1 - CUT], [CUT, 1], [W - CUT, 1], [W, 1 - CUT], [W, 0]], [[0, 0.42], [W, 0.42]]),
  B: glyph(W, bowlTop(W, 0.53), [[W - CUT * 0.8, 0.53], [W, 0.53 - CUT * 0.8], [W, CUT], [W - CUT, 0], [0, 0]]),
  C: glyph(W, [[W, 0.75], [W, 1 - CUT], [W - CUT, 1], [CUT, 1], [0, 1 - CUT], [0, CUT], [CUT, 0], [W - CUT, 0], [W, CUT], [W, 0.25]]),
  D: glyph(W, [[0, 0.5], [0, 1], [W - CUT, 1], [W, 1 - CUT], [W, CUT], [W - CUT, 0], [0, 0], [0, 0.5]]),
  E: glyph(0.48, [[0.48, 0], [0, 0], [0, 1], [0.48, 1]], [[0, 0.51], [0.4, 0.51]]),
  F: glyph(0.48, [[0, 0], [0, 1], [0.48, 1]], [[0, 0.48], [0.4, 0.48]]),
  G: glyph(W, [[W, 0.78], [W, 1 - CUT], [W - CUT, 1], [CUT, 1], [0, 1 - CUT], [0, CUT], [CUT, 0], [W - CUT, 0], [W, CUT], [W, 0.46], [W * 0.56, 0.46]]),
  H: glyph(W, [[0, 0], [0, 1]], [[W, 0], [W, 1]], [[0, 0.5], [W, 0.5]]),
  I: glyph(0, [[0, 0], [0, 1]]),
  J: glyph(0.5, [[0.5, 1], [0.5, CUT], [0.5 - CUT, 0], [CUT, 0], [0, CUT], [0, 0.3]]),
  K: glyph(0.58, [[0, 0], [0, 1]], [[0.68, 1.2], [0.04, 0.4]], [[0.2, 0.62], [0.68, -0.2]]),
  L: glyph(0.46, [[0, 1], [0, 0], [0.46, 0]]),
  M: glyph(0.76, [[0, 0], [0, 1], [0.38, 0.32], [0.76, 1], [0.76, 0]]),
  N: glyph(0.6, [[0, 0], [0, 1], [0.6, 0], [0.6, 1]]),
  O: glyph(W, round(W)),
  P: glyph(W, bowlTop(W, 0.42)),
  Q: glyph(W, round(W), [[W * 0.5, 0.3], [W * 1.12, -0.08]]),
  R: glyph(W, bowlTop(W, 0.46), [[W * 0.42, 0.46], [W * 1.12, -0.2]]),
  S: glyph(W, [[W, 0.79], [W, 1 - CUT], [W - CUT, 1], [CUT, 1], [0, 1 - CUT], [0, 0.66], [CUT * 0.8, 0.51], [W - CUT * 0.8, 0.51], [W, 0.36], [W, CUT], [W - CUT, 0], [CUT, 0], [0, CUT], [0, 0.21]]),
  T: glyph(W, [[0, 1], [W, 1]], [[W / 2, 1], [W / 2, 0]]),
  U: glyph(W, [[0, 1], [0, CUT], [CUT, 0], [W - CUT, 0], [W, CUT], [W, 1]]),
  V: glyph(0.62, [[-0.07, 1.2], [0.31, -0.06], [0.69, 1.2]]),
  W: glyph(0.92, [[-0.04, 1.2], [0.2, -0.04], [0.46, 0.9], [0.72, -0.04], [0.96, 1.2]]),
  X: glyph(0.6, [[-0.1, 1.2], [0.7, -0.2]], [[0.7, 1.2], [-0.1, -0.2]]),
  Y: glyph(0.62, [[-0.1, 1.2], [0.31, 0.44], [0.72, 1.2]], [[0.31, 0.5], [0.31, 0]]),
  Z: glyph(0.52, [[0, 1], [0.52, 1], [0, 0], [0.52, 0]]),
  0: glyph(0.52, round(0.52)),
  1: glyph(0.2, [[0, 0.82], [0.2, 1], [0.2, 0]]),
  2: glyph(0.52, [[0, 0.74], [0, 1 - CUT], [CUT, 1], [0.52 - CUT, 1], [0.52, 1 - CUT], [0.52, 0.62], [0, 0.12], [0, 0], [0.52, 0]]),
  3: glyph(0.52, [[0, 0.76], [0, 1 - CUT], [CUT, 1], [0.52 - CUT, 1], [0.52, 1 - CUT], [0.52, 0.66], [0.38, 0.52], [0.52, 0.38], [0.52, CUT], [0.52 - CUT, 0], [CUT, 0], [0, CUT], [0, 0.24]], [[0.16, 0.52], [0.38, 0.52]]),
  4: glyph(0.56, [[0.42, 0], [0.42, 1], [0, 0.3], [0.56, 0.3]]),
  5: glyph(0.52, [[0.5, 1], [0, 1], [0, 0.56], [0.52 - CUT, 0.56], [0.52, 0.56 - CUT], [0.52, CUT], [0.52 - CUT, 0], [CUT, 0], [0, CUT]]),
  6: glyph(0.52, [[0.5, 1], [CUT, 1], [0, 1 - CUT], [0, CUT], [CUT, 0], [0.52 - CUT, 0], [0.52, CUT], [0.52, 0.56 - CUT], [0.52 - CUT, 0.56], [0, 0.56]]),
  7: glyph(0.52, [[0, 1], [0.52, 1], [0.16, -0.2]]),
  8: glyph(0.52, round(0.52), [[0, 0.52], [0.52, 0.52]]),
  9: glyph(0.52, [[0.02, 0], [0.52 - CUT, 0], [0.52, CUT], [0.52, 1 - CUT], [0.52 - CUT, 1], [CUT, 1], [0, 1 - CUT], [0, 0.44 + CUT], [CUT, 0.44], [0.52, 0.44]]),
  ".": glyph(0, [[0, 0], [0, 0.001]]),
  ":": glyph(0, [[0, 0.24], [0, 0.241]], [[0, 0.72], [0, 0.721]]),
  "-": glyph(0.34, [[0, 0.5], [0.34, 0.5]]),
  "'": glyph(0, [[0, 1], [0, 0.8]]),
  "!": glyph(0, [[0, 1], [0, 0.4]], [[0, 0], [0, 0.001]]),
};

const SPACE = 0.42;

export type LetteringStyle = {
  /** Cap height in canvas units. */
  size: number;
  /** Stroke thickness as a share of the cap height. */
  weight?: number;
  /** Gap between letters as a share of the cap height. */
  spacing?: number;
  /** Horizontal stretch of the letterforms. The stroke keeps its thickness. */
  stretch?: number;
};

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const DEFAULTS = { weight: 0.2, spacing: 0.13, stretch: 1 };

export const measureLettering = (text: string, style: LetteringStyle) => {
  const { size, weight, spacing, stretch } = { ...DEFAULTS, ...style };
  let width = 0;
  for (const char of text) width += (char === " " ? SPACE : GLYPHS[char].width * stretch + weight) + spacing;
  return Math.max(0, width - spacing) * size;
};

/** Widens or narrows the letterforms until the text is `width` across. */
export const fitLettering = (text: string, width: number, style: LetteringStyle): LetteringStyle => {
  const narrow = measureLettering(text, { ...style, stretch: 0 });
  const normal = measureLettering(text, { ...style, stretch: 1 });
  return { ...style, stretch: (width - narrow) / (normal - narrow) };
};

/** Draws with the current `strokeStyle`. `x` is the left edge and `y` the baseline, y down. */
export const drawLettering = (context: Context, text: string, x: number, y: number, style: LetteringStyle) => {
  const { size, weight, spacing, stretch } = { ...DEFAULTS, ...style };
  const inner = 1 - weight;
  context.save();
  context.translate(x, y);
  context.scale(size, -size);
  context.beginPath();
  context.rect(-1, 0, measureLettering(text, style) / size + 2, 1);
  context.clip();
  context.lineWidth = weight;
  context.lineJoin = "miter";
  context.miterLimit = 6;
  context.lineCap = "square";
  let cursor = weight / 2;
  for (const char of text) {
    if (char === " ") {
      cursor += SPACE + spacing;
      continue;
    }
    const { width, strokes } = GLYPHS[char];
    context.beginPath();
    for (const stroke of strokes) {
      stroke.forEach(([px, py], i) => {
        const at = [cursor + px * stretch, weight / 2 + py * inner] as const;
        if (i === 0) context.moveTo(...at);
        else context.lineTo(...at);
      });
    }
    context.stroke();
    cursor += width * stretch + weight + spacing;
  }
  context.restore();
};
