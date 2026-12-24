/**
 * Block letters in the octagonal style of basketball jerseys, drawn as strokes.
 * No font file to load, and the arena reads the same on every device.
 *
 * Glyphs sit on a grid 6 units high. Each entry is the glyph's width followed by its strokes,
 * and every stroke is a flat list of x, y pairs. Open ends stop short, so S, 6 and 9 stay open
 * and do not turn into an 8 at heavy weights.
 */
type Glyph = [width: number, ...strokes: number[][]];

const O = [1.6, 0, 3, 0, 4, 1, 4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0, 2.4, 0];
const BOWL_OF_P = [0, 6, 0, 0, 3, 0, 4, 1, 4, 2.4, 3, 3.4, 0, 3.4];

const GLYPHS: Record<string, Glyph> = {
  A: [4, [0, 6, 0, 1, 1, 0, 3, 0, 4, 1, 4, 6], [0, 3.6, 4, 3.6]],
  B: [4, [0, 3, 0, 0, 3, 0, 4, 1, 4, 2.1, 3.1, 3, 4, 3.9, 4, 5, 3, 6, 0, 6, 0, 3], [0, 3, 3.1, 3]],
  C: [4, [4, 1.4, 4, 1, 3, 0, 1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5, 4, 4.6]],
  D: [4, [0, 3, 0, 0, 3, 0, 4, 1, 4, 5, 3, 6, 0, 6, 0, 3]],
  E: [3.6, [3.6, 0, 0, 0, 0, 6, 3.6, 6], [0, 3, 2.9, 3]],
  F: [3.6, [3.6, 0, 0, 0, 0, 6], [0, 3, 2.9, 3]],
  G: [4, [4, 1.2, 4, 1, 3, 0, 1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5, 4, 3.4, 2.4, 3.4]],
  H: [4, [0, 0, 0, 6], [4, 0, 4, 6], [0, 3, 4, 3]],
  I: [0, [0, 0, 0, 6]],
  J: [3.6, [3.6, 0, 3.6, 5, 2.6, 6, 1, 6, 0, 5, 0, 4.3]],
  K: [4, [0, 0, 0, 6], [0, 3, 1.9, 3], [4, 0, 4, 1.2, 1.9, 3, 4, 4.8, 4, 6]],
  L: [3.5, [0, 0, 0, 6, 3.5, 6]],
  M: [5, [0, 6, 0, 0, 2.5, 3.4, 5, 0, 5, 6]],
  N: [4, [0, 6, 0, 0, 4, 6, 4, 0]],
  O: [4, O],
  P: [4, BOWL_OF_P],
  Q: [4, O, [2.5, 4.3, 4.4, 6.4]],
  R: [4, BOWL_OF_P, [2, 3.4, 3, 3.4, 4, 4.4, 4, 6]],
  S: [4, [3.8, 0, 1, 0, 0, 1, 0, 2, 1, 3, 3, 3, 4, 4, 4, 5, 3, 6, 0.2, 6]],
  T: [4, [0, 0, 4, 0], [2, 0, 2, 6]],
  U: [4, [0, 0, 0, 5, 1, 6, 3, 6, 4, 5, 4, 0]],
  V: [4, [0, 0, 0, 3.6, 2, 6, 4, 3.6, 4, 0]],
  W: [5.2, [0, 0, 0, 6, 2.6, 2.6, 5.2, 6, 5.2, 0]],
  X: [4, [0, 0, 0, 1.2, 4, 4.8, 4, 6], [4, 0, 4, 1.2, 0, 4.8, 0, 6]],
  Y: [4, [0, 0, 0, 1.8, 2, 3.5, 4, 1.8, 4, 0], [2, 3.5, 2, 6]],
  Z: [4, [0, 0, 4, 0, 4, 1.2, 0, 4.8, 0, 6, 4, 6]],
  "0": [4, O],
  "1": [2, [0, 1.2, 1.2, 0, 1.2, 6]],
  "2": [4, [0, 1.1, 0, 1, 1, 0, 3, 0, 4, 1, 4, 2.3, 0, 5, 0, 6, 4, 6]],
  "3": [4, [0.1, 0, 3, 0, 4, 1, 4, 2.1, 3.1, 3, 4, 3.9, 4, 5, 3, 6, 0.1, 6], [1.5, 3, 3.1, 3]],
  "4": [4, [3, 6, 3, 0, 0, 3.7, 0, 4.4, 4, 4.4]],
  "5": [4, [4, 0, 0, 0, 0, 2.6, 3, 2.6, 4, 3.6, 4, 5, 3, 6, 0.1, 6]],
  "6": [4, [3.7, 0, 1, 0, 0, 1, 0, 5, 1, 6, 3, 6, 4, 5, 4, 3.7, 3, 2.7, 0, 2.7]],
  "7": [4, [0, 0, 4, 0, 4, 1.1, 1.6, 4, 1.6, 6]],
  "8": [
    4,
    [2, 0, 3, 0, 4, 1, 4, 2.1, 3.1, 3, 4, 3.9, 4, 5, 3, 6, 1, 6, 0, 5, 0, 3.9, 0.9, 3, 0, 2.1, 0, 1, 1, 0, 2, 0],
    [0.9, 3, 3.1, 3],
  ],
  "9": [4, [0.3, 6, 3, 6, 4, 5, 4, 1, 3, 0, 1, 0, 0, 1, 0, 2.3, 1, 3.3, 4, 3.3]],
  "-": [2, [0, 3, 2, 3]],
  "!": [0, [0, 0, 0, 3.7], [0, 5.9, 0, 6]],
  ".": [0, [0, 5.9, 0, 6]],
  ":": [0, [0, 1.6, 0, 1.7], [0, 4.3, 0, 4.4]],
  "'": [0, [0, 0, 0, 1]],
  "/": [2.6, [2.6, 0, 2.6, 0.6, 0, 5.4, 0, 6]],
  "*": [0, [0, 2.95, 0, 3.05]],
  " ": [1.9],
};

export type TextStyle = {
  /** Cap height in pixels, outer edge to outer edge. */
  size: number;
  /** Stroke thickness in grid units. 0.7 is light, 1.5 is heavy. */
  weight?: number;
  /** Horizontal scale of the letter shapes. Strokes keep their thickness. */
  stretch?: number;
  /** Extra space between letters in grid units. */
  tracking?: number;
  /** Horizontal lean per unit of height. */
  slant?: number;
  /** Give every digit the same width, so a running clock does not wobble. */
  mono?: boolean;
};

type TextOptions = TextStyle & {
  x: number;
  /** Top of the capitals. */
  y: number;
  color: string;
  align?: "left" | "center" | "right";
  /** Shrinks the text to fit. */
  maxWidth?: number;
};

const CAP = 6;
const MONO_WIDTH = 4;

const widthOf = (char: string, mono: boolean) => {
  const glyph = GLYPHS[char] ?? GLYPHS[" "];
  return mono && char >= "0" && char <= "9" ? MONO_WIDTH : glyph[0];
};

const advances = (text: string, weight: number, stretch: number, tracking: number, mono: boolean) =>
  [...text].map((char) => widthOf(char, mono) * stretch + (char === " " ? 0 : weight) + tracking);

export const measureText = (text: string, style: TextStyle) => {
  const { size, weight = 1.2, stretch = 1, tracking = 0.55, mono = false } = style;
  const total = advances(text, weight, stretch, tracking, mono).reduce((sum, value) => sum + value, -tracking);
  return (total * size) / (CAP + weight);
};

export const drawText = (g: CanvasRenderingContext2D, text: string, options: TextOptions) => {
  const { x, y, color, align = "left", maxWidth = Infinity } = options;
  const { size, weight = 1.2, stretch = 1, tracking = 0.55, slant = 0, mono = false } = options;
  const width = measureText(text, options);
  const fit = Math.min(1, maxWidth / width);
  const scale = (size / (CAP + weight)) * fit;
  const left = align === "center" ? x - (width * fit) / 2 : align === "right" ? x - width * fit : x;
  const half = weight / 2;

  g.save();
  g.translate(left, y + (size * (1 - fit)) / 2);
  g.transform(scale, 0, -slant * scale, scale, slant * size * fit * 0.5, 0);
  g.strokeStyle = color;
  g.lineWidth = weight;
  // Square caps line stroke ends up with the outer edge of the corners.
  g.lineCap = "square";
  g.lineJoin = "miter";
  g.miterLimit = 3;

  let cursor = half;
  const steps = advances(text, weight, stretch, tracking, mono);
  [...text].forEach((char, index) => {
    const [glyphWidth, ...strokes] = GLYPHS[char] ?? GLYPHS[" "];
    const inset = ((widthOf(char, mono) - glyphWidth) * stretch) / 2;
    g.save();
    g.beginPath();
    // Diagonals would poke out of the line of text without this.
    g.rect(cursor + inset - half, 0, glyphWidth * stretch + weight, CAP + weight);
    g.clip();
    g.beginPath();
    for (const stroke of strokes) {
      for (let i = 0; i < stroke.length; i += 2) {
        const px = cursor + inset + stroke[i] * stretch;
        const py = half + stroke[i + 1];
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
    }
    g.stroke();
    g.restore();
    cursor += steps[index];
  });
  g.restore();
};

export const createCanvas = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext("2d")!;
};
