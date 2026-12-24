import { CanvasTexture, NoColorSpace } from "three";

import { createRandom } from "@/game/core/random";
import type { GARMENT } from "@/game/crowd/rig";

/**
 * Everything printed on a person: garments, faces, sleeves, trousers and handmade signs.
 *
 * The texture holds masks, not colors, so one drawing works in every color. Red blends in the
 * person's second color, green the third one (skin on clothes, white in faces), and blue is
 * shading, where 0.5 leaves the color as it is.
 */
const COLUMNS = 5;
const ROWS = 11;
const CELL_WIDTH = 512;
const CELL_HEIGHT = 256;

const FACES = 8;
const FIRST_FACE = 16;
const FIRST_SLEEVE = 32;
const FIRST_LEGS = 37;
const SHOE = 40;
const FIRST_SIGN = 41;

export const FACE_COUNT = FACES;
export const SIGN_COUNT = 14;

export const ATLAS_GLSL = `
#define ATLAS_GRID vec2(${COLUMNS}.0, ${ROWS}.0)
#define CELL_FACE ${FIRST_FACE}
#define CELL_CHEERING_FACE ${FIRST_FACE + FACES}
#define CELL_SLEEVE ${FIRST_SLEEVE}
#define CELL_LEGS ${FIRST_LEGS}
#define CELL_SHOE ${SHOE}
#define CELL_SIGN ${FIRST_SIGN}
`;

type Pen = CanvasRenderingContext2D;
type Painter = (pen: Pen) => void;

const SECOND = "rgb(255,0,128)";
const THIRD = "rgb(0,255,128)";
const BASE = "rgb(0,0,128)";
const FRONT = CELL_WIDTH / 2;
const BLOCK_FONT = '"Arial Black", "Helvetica Neue", Arial, sans-serif';
const MARKER_FONT = '"Marker Felt", "Chalkboard SE", "Comic Sans MS", "Segoe Print", cursive';

/** Darkens (below 1) without touching the color masks. */
const shade = (pen: Pen, level: number, draw: () => void) => {
  pen.save();
  pen.globalCompositeOperation = "multiply";
  const blue = Math.round(level * 255);
  pen.fillStyle = pen.strokeStyle = `rgb(255,255,${blue})`;
  draw();
  pen.restore();
};

const light = (pen: Pen, amount: number, draw: () => void) => {
  pen.save();
  pen.globalCompositeOperation = "lighter";
  pen.fillStyle = pen.strokeStyle = `rgb(0,0,${Math.round(amount * 255)})`;
  draw();
  pen.restore();
};

const line = (pen: Pen, width: number, ...points: number[]) => {
  pen.lineWidth = width;
  pen.beginPath();
  for (let i = 0; i < points.length; i += 2) pen.lineTo(points[i], points[i + 1]);
  pen.stroke();
};

const oval = (pen: Pen, x: number, y: number, rx: number, ry: number) => {
  pen.beginPath();
  pen.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  pen.fill();
};

const polygon = (pen: Pen, ...points: number[]) => {
  pen.beginPath();
  for (let i = 0; i < points.length; i += 2) pen.lineTo(points[i], points[i + 1]);
  pen.closePath();
  pen.fill();
};

const lettering = (pen: Pen, text: string, x: number, y: number, size: number, maxWidth: number, color = SECOND) => {
  pen.fillStyle = color;
  pen.font = `900 ${size}px ${BLOCK_FONT}`;
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  pen.fillText(text, x, y, maxWidth);
};

/** Letters along a gentle arch, like the front of a jersey. */
const arch = (pen: Pen, text: string, y: number, size: number, width: number) => {
  pen.font = `900 ${size}px ${BLOCK_FONT}`;
  const fit = width / pen.measureText(text).width;
  let from = -width / 2;
  for (const letter of text) {
    const advance = pen.measureText(letter).width * fit;
    const t = (from + advance / 2) / (width / 2);
    pen.save();
    pen.translate(FRONT + (t * width) / 2, y + t * t * 9);
    pen.rotate(t * 0.16);
    pen.scale(fit, 1);
    lettering(pen, letter, 0, 0, size, size * 2);
    pen.restore();
    from += advance;
  }
};

/** The number is on the chest and, larger, on the back where the seam of the texture is. */
const numbers = (pen: Pen, number: string, y: number) => {
  lettering(pen, number, FRONT, y, 58, 82);
  for (const x of [0, CELL_WIDTH]) lettering(pen, number, x, 112, 92, 120);
};

const neckline = (pen: Pen, color: string, width: number, depth: number) => {
  pen.fillStyle = color;
  polygon(pen, FRONT - width, 0, FRONT + width, 0, FRONT + width * 0.7, depth * 0.55, FRONT, depth, FRONT - width * 0.7, depth * 0.55);
};

const folds = (pen: Pen, seed: number) => {
  const random = createRandom(seed);
  for (let i = 0; i < 16; i++) {
    const x = random() * CELL_WIDTH;
    const y = 60 + random() * 180;
    const draw = () => line(pen, 5 + random() * 9, x, y, x + (random() - 0.5) * 60, y + 24 + random() * 50);
    pen.lineCap = "round";
    if (random() < 0.6) shade(pen, 0.86, draw);
    else light(pen, 0.045, draw);
  }
  shade(pen, 0.72, () => pen.fillRect(0, 226, CELL_WIDTH, 5));
};

const jersey = (number: string, text: string, stripes: boolean): Painter => (pen) => {
  folds(pen, 3);
  // Armholes and neck show skin, edged with trim.
  for (const x of [FRONT - 118, FRONT + 118]) {
    pen.fillStyle = SECOND;
    oval(pen, x, 26, 44, 50);
    pen.fillStyle = THIRD;
    oval(pen, x, 22, 37, 44);
  }
  neckline(pen, SECOND, 78, 62);
  neckline(pen, THIRD, 68, 50);
  if (stripes) {
    pen.fillStyle = SECOND;
    for (const x of [128, 384]) pen.fillRect(x - 7, 84, 14, 172);
  }
  arch(pen, text, 78, 25, 104);
  numbers(pen, number, 128);
};

const crewNeck = (pen: Pen) => {
  neckline(pen, THIRD, 62, 20);
  shade(pen, 0.78, () => line(pen, 5, FRONT - 60, 0, FRONT - 40, 14, FRONT, 24, FRONT + 40, 14, FRONT + 60, 0));
};

const hoodie = (text: string, banded: boolean): Painter => (pen) => {
  folds(pen, 11);
  shade(pen, 0.7, () => {
    line(pen, 4, FRONT - 62, 222, FRONT - 62, 192, FRONT - 40, 164, FRONT + 40, 164, FRONT + 62, 192, FRONT + 62, 222);
  });
  if (banded) {
    pen.fillStyle = SECOND;
    pen.fillRect(0, 112, CELL_WIDTH, 9);
  }
  arch(pen, text, 88, 30, 112);
  pen.strokeStyle = "rgb(0,230,150)";
  line(pen, 4, FRONT - 14, 16, FRONT - 16, 62);
  line(pen, 4, FRONT + 14, 16, FRONT + 17, 56);
};

/** A jacket hanging open over a shirt in the second color. */
const openFront = (gap: number, lapel: boolean): Painter => (pen) => {
  folds(pen, 23);
  pen.fillStyle = SECOND;
  polygon(pen, FRONT - 34, 0, FRONT + 34, 0, FRONT + gap, 118, FRONT + gap * 1.4, 256, FRONT - gap * 1.4, 256, FRONT - gap, 118);
  shade(pen, 0.6, () => {
    line(pen, 5, FRONT - 36, 0, FRONT - gap - 2, 118, FRONT - gap * 1.4, 256);
    line(pen, 5, FRONT + 36, 0, FRONT + gap + 2, 118, FRONT + gap * 1.4, 256);
  });
  if (!lapel) return;
  for (const s of [-1, 1]) {
    shade(pen, 0.72, () => line(pen, 3, FRONT + s * 60, 0, FRONT + s * 74, 44, FRONT + s * 54, 50, FRONT + s * gap, 118));
    light(pen, 0.05, () => polygon(pen, FRONT + s * 40, 0, FRONT + s * 60, 0, FRONT + s * 72, 44, FRONT + s * gap, 116));
  }
};

const GARMENTS: Record<keyof typeof GARMENT, Painter> = {
  jersey: jersey("88", "NEW YORK", true),
  jerseyAlt: jersey("00", "NEW YORK", false),
  jerseyClassic: jersey("77", "KNICKS", true),
  hoodieCity: hoodie("NEW YORK", false),
  hoodieTeam: hoodie("KNICKS", true),
  teeCity: (pen) => {
    folds(pen, 31);
    crewNeck(pen);
    lettering(pen, "NYC", FRONT, 92, 54, 104);
    pen.fillStyle = SECOND;
    pen.fillRect(FRONT - 52, 124, 104, 6);
  },
  tee: (pen) => {
    folds(pen, 37);
    crewNeck(pen);
  },
  sweater: (pen) => {
    folds(pen, 41);
    crewNeck(pen);
    for (let x = 0; x < CELL_WIDTH; x += 11) shade(pen, 0.92, () => pen.fillRect(x, 0, 4, 214));
  },
  openJacket: openFront(26, false),
  suit: (pen) => {
    openFront(12, true)(pen);
    shade(pen, 0.3, () => polygon(pen, FRONT - 8, 10, FRONT + 8, 10, FRONT + 9, 112, FRONT, 124, FRONT - 9, 112));
  },
  puffer: (pen) => {
    for (let y = 6; y < CELL_HEIGHT; y += 34) {
      light(pen, 0.09, () => pen.fillRect(0, y + 4, CELL_WIDTH, 11));
      shade(pen, 0.62, () => pen.fillRect(0, y + 27, CELL_WIDTH, 7));
    }
    shade(pen, 0.5, () => pen.fillRect(FRONT - 3, 0, 6, CELL_HEIGHT));
  },
  flannel: (pen) => {
    pen.fillStyle = "rgba(255,0,128,0.55)";
    for (let x = 6; x < CELL_WIDTH; x += 46) pen.fillRect(x, 0, 17, CELL_HEIGHT);
    for (let y = 8; y < CELL_HEIGHT; y += 40) pen.fillRect(0, y, CELL_WIDTH, 15);
    folds(pen, 47);
    neckline(pen, THIRD, 40, 34);
    shade(pen, 0.6, () => line(pen, 3, FRONT, 30, FRONT, 256));
  },
  varsity: (pen) => {
    folds(pen, 53);
    pen.fillStyle = SECOND;
    pen.fillRect(0, 214, CELL_WIDTH, 7);
    pen.fillRect(0, 228, CELL_WIDTH, 7);
    lettering(pen, "NY", FRONT + 58, 84, 36, 52);
    shade(pen, 0.5, () => pen.fillRect(FRONT - 2, 0, 4, CELL_HEIGHT));
  },
  stripes: (pen) => {
    pen.fillStyle = SECOND;
    for (let y = 40; y < CELL_HEIGHT; y += 40) pen.fillRect(0, y, CELL_WIDTH, 19);
    folds(pen, 59);
    crewNeck(pen);
  },
  warmup: (pen) => {
    folds(pen, 61);
    pen.fillStyle = SECOND;
    polygon(pen, 96, 0, 126, 0, 158, 256, 120, 256);
    polygon(pen, 416, 0, 386, 0, 354, 256, 392, 256);
    arch(pen, "NEW YORK", 84, 26, 112);
    shade(pen, 0.45, () => pen.fillRect(FRONT - 2, 0, 4, CELL_HEIGHT));
  },
  dress: (pen) => {
    folds(pen, 67);
    neckline(pen, THIRD, 92, 58);
    shade(pen, 0.7, () => pen.fillRect(0, 168, CELL_WIDTH, 7));
  },
};

type Face = { brow: number; lips: number; beard?: "stubble" | "full" | "goatee"; glasses?: boolean; lashes?: boolean; lines?: boolean };

const FACE_LIST: Face[] = [
  { brow: 7, lips: 0.82 },
  { brow: 8, lips: 0.84, beard: "stubble" },
  { brow: 8, lips: 0.8, beard: "full" },
  { brow: 4, lips: 0.62, lashes: true },
  { brow: 5, lips: 0.55, lashes: true },
  { brow: 7, lips: 0.82, glasses: true },
  { brow: 7, lips: 0.78, beard: "goatee" },
  { brow: 6, lips: 0.8, lines: true },
];

/** Polar layout: x is the angle around the head, y runs from the crown to under the chin. */
const face = ({ brow, lips, beard, glasses, lashes, lines }: Face, cheering: boolean): Painter => (pen) => {
  pen.lineCap = "round";
  // Close-cropped hair under whatever sits on the head.
  pen.fillStyle = SECOND;
  polygon(pen, 0, 0, 512, 0, 512, 196, 440, 188, 398, 146, 384, 150, 372, 128, 350, 74, 256, 62, 162, 74, 140, 128, 128, 150, 114, 146, 72, 188, 0, 196);
  if (beard) {
    pen.fillStyle = `rgba(255,0,110,${beard === "stubble" ? 0.38 : 0.92})`;
    if (beard === "goatee") {
      oval(pen, FRONT, 194, 34, 22);
      pen.fillRect(FRONT - 34, 152, 68, 9);
    } else {
      polygon(pen, 140, 128, 156, 160, 196, 166, 214, 152, 298, 152, 316, 166, 356, 160, 372, 128, 372, 256, 140, 256);
    }
  }

  // Eye sockets, sides of the nose, cheekbones and chin.
  shade(pen, 0.8, () => {
    for (const s of [-1, 1]) oval(pen, FRONT + s * 34, 119, 23, 13);
    oval(pen, FRONT, 152, 15, 5);
    oval(pen, FRONT, 186, 26, 5);
  });
  light(pen, 0.05, () => {
    for (const s of [-1, 1]) oval(pen, FRONT + s * 48, 140, 20, 10);
    oval(pen, FRONT, 128, 6, 22);
    oval(pen, FRONT, 88, 40, 10);
  });
  if (lines) {
    shade(pen, 0.82, () => {
      for (const s of [-1, 1]) line(pen, 3, FRONT + s * 30, 146, FRONT + s * 44, 168);
      line(pen, 3, FRONT - 34, 86, FRONT + 34, 86);
    });
  }

  for (const s of [-1, 1]) {
    const x = FRONT + s * 35;
    const open = cheering ? 6 : 6.5;
    pen.fillStyle = "rgb(0,235,120)";
    oval(pen, x, 122, 14, open);
    shade(pen, 0.12, () => oval(pen, x, 122, 6.5, open));
    shade(pen, lashes ? 0.15 : 0.4, () => line(pen, lashes ? 4 : 3, x - 15, 121, x - 6, 115, x + 6, 115, x + 15, 121));
    pen.strokeStyle = SECOND;
    const lift = cheering ? 5 : 0;
    line(pen, brow, x - 17, 105 - lift + s * 2, x, 100 - lift, x + 17, 105 - lift - s * 2);
  }

  if (cheering) {
    shade(pen, lips, () => oval(pen, FRONT, 176, 36, 20));
    shade(pen, 0.16, () => oval(pen, FRONT, 177, 29, 15));
    pen.fillStyle = "rgb(0,245,128)";
    polygon(pen, FRONT - 23, 167, FRONT + 23, 167, FRONT + 19, 173, FRONT - 19, 173);
  } else {
    shade(pen, lips, () => oval(pen, FRONT, 170, 30, 7));
    shade(pen, 0.45, () => line(pen, 2.5, FRONT - 29, 168, FRONT - 10, 170, FRONT + 10, 170, FRONT + 29, 168));
  }

  if (glasses) {
    shade(pen, 0.1, () => {
      for (const s of [-1, 1]) {
        pen.lineWidth = 4;
        pen.strokeRect(FRONT + s * 35 - 21, 110, 42, 25);
        line(pen, 4, FRONT + s * 56, 116, FRONT + s * 122, 120);
      }
      line(pen, 4, FRONT - 14, 117, FRONT + 14, 117);
    });
  }
};

/** Limb cells are drawn with y = 0 at the shoulder or hip. */
const limb = (paint: Painter): Painter => (pen) => {
  pen.translate(0, CELL_HEIGHT);
  pen.scale(1, -1);
  paint(pen);
};

const creases = (pen: Pen, centers: number[]) => {
  for (const y of centers) {
    shade(pen, 0.9, () => {
      pen.fillRect(0, y, CELL_WIDTH, 5);
      pen.fillRect(80, y + 13, CELL_WIDTH - 200, 4);
    });
    light(pen, 0.02, () => pen.fillRect(0, y + 6, CELL_WIDTH, 5));
  }
};

/** In the order of SLEEVE, then LEGS. */
const LIMBS: Painter[] = [
  limb((pen) => {
    creases(pen, [104, 126, 200]);
    shade(pen, 0.65, () => pen.fillRect(0, 226, CELL_WIDTH, 5));
  }),
  limb((pen) => {
    creases(pen, [60]);
    pen.fillStyle = THIRD;
    pen.fillRect(0, 108, CELL_WIDTH, 148);
    shade(pen, 0.6, () => pen.fillRect(0, 102, CELL_WIDTH, 7));
  }),
  limb((pen) => {
    pen.fillStyle = THIRD;
    pen.fillRect(0, 0, CELL_WIDTH, CELL_HEIGHT);
  }),
  limb((pen) => {
    pen.fillStyle = SECOND;
    pen.fillRect(0, 0, CELL_WIDTH, CELL_HEIGHT);
    creases(pen, [104, 126, 200]);
  }),
  limb((pen) => {
    creases(pen, [104, 126]);
    pen.fillStyle = SECOND;
    pen.fillRect(0, 238, CELL_WIDTH, 18);
  }),
  limb((pen) => creases(pen, [16, 118, 136, 232])),
  limb((pen) => {
    creases(pen, [12, 116, 134, 228, 240]);
    light(pen, 0.09, () => oval(pen, FRONT, 70, 90, 50));
    for (const x of [128, 384]) shade(pen, 0.7, () => pen.fillRect(x, 0, 4, CELL_HEIGHT));
  }),
  limb((pen) => {
    creases(pen, [20]);
    pen.fillStyle = THIRD;
    pen.fillRect(0, 122, CELL_WIDTH, 134);
    shade(pen, 0.6, () => pen.fillRect(0, 115, CELL_WIDTH, 7));
  }),
];

/**
 * Unrolled around the foot: the sole is in the middle, the laces at the edges. The toe is at y = 66
 * and the heel at y = 233, because the pinched tips sample a wide area.
 */
const shoe: Painter = (pen) => {
  pen.fillStyle = THIRD;
  pen.fillRect(FRONT - 118, 0, 236, CELL_HEIGHT);
  shade(pen, 0.55, () => {
    pen.fillRect(FRONT - 124, 0, 6, CELL_HEIGHT);
    pen.fillRect(FRONT + 118, 0, 6, CELL_HEIGHT);
    pen.fillRect(FRONT - 60, 0, 120, CELL_HEIGHT);
    for (const x of [0, 452]) pen.fillRect(x, 164, 60, 22);
  });
  pen.fillStyle = THIRD;
  for (let y = 117; y < 161; y += 10) for (const x of [0, 474]) pen.fillRect(x, y, 38, 4);
};

const marker = (pen: Pen, text: string, y: number, size: number, color: string, seed: number) => {
  const random = createRandom(seed);
  pen.font = `900 ${size}px ${MARKER_FONT}`;
  pen.textAlign = "left";
  pen.textBaseline = "middle";
  const width = pen.measureText(text).width;
  const fit = Math.min(1, 455 / width);
  let x = FRONT - (width * fit) / 2;
  for (const letter of text) {
    const advance = pen.measureText(letter).width * fit;
    pen.save();
    pen.translate(x, y + (random() - 0.5) * 8);
    pen.rotate((random() - 0.5) * 0.12);
    pen.scale(fit, 1);
    pen.fillStyle = pen.strokeStyle = color;
    pen.lineWidth = size * 0.05;
    pen.fillText(letter, 0, 0);
    pen.strokeText(letter, 0, 0);
    pen.restore();
    x += advance;
  }
};

const poster = (seed: number, ...lines: [text: string, size: number, color?: string][]): Painter => (pen) => {
  const total = lines.reduce((sum, [, size]) => sum + size, 0);
  let y = (CELL_HEIGHT - total) / 2;
  lines.forEach(([text, size, color = SECOND], i) => {
    marker(pen, text, y + size / 2, size, color, seed * 10 + i);
    y += size;
  });
  shade(pen, 0.82, () => line(pen, 4, 2, 2, 510, 2, 510, 254, 2, 254, 2, 2));
};

/** A big D next to a picket fence. */
const defense: Painter = (pen) => {
  marker(pen, "D", 128, 215, SECOND, 5);
  pen.fillStyle = THIRD;
  for (let i = 0; i < 5; i++) {
    const x = 318 + i * 34;
    polygon(pen, x, 220, x, 62, x + 12, 42, x + 24, 62, x + 24, 220);
  }
  pen.fillRect(306, 96, 182, 16);
  pen.fillRect(306, 168, 182, 16);
};

const SIGNS: Painter[] = [
  poster(1, ["LET'S GO", 104], ["NEW YORK", 112, THIRD]),
  defense,
  poster(2, ["SPLASH!", 170, THIRD]),
  poster(3, ["FIRST GAME", 100], ["EVER!!", 120, THIRD]),
  poster(4, ["SKIPPED WORK", 88], ["WORTH IT", 116, THIRD]),
  poster(5, ["3", 220, THIRD]),
  poster(6, ["GARDEN", 112, THIRD], ["MAGIC", 118]),
  poster(7, ["SHOOT IT!", 150]),
  poster(8, ["LOUDER!!", 160, THIRD]),
  poster(9, ["BIRTHDAY", 104], ["AT MSG", 116, THIRD]),
  poster(10, ["NOTHING", 112], ["BUT NET", 112, THIRD]),
  poster(11, ["THIS SEAT", 90], ["IS FOR", 60], ["STANDING", 90, THIRD]),
  poster(12, ["ORANGE", 112, THIRD], ["& BLUE", 116]),
  poster(13, ["BUCKETS", 160]),
];

export const createAtlas = (cellWidth: number, anisotropy: number) => {
  const canvas = document.createElement("canvas");
  const scale = cellWidth / CELL_WIDTH;
  canvas.width = COLUMNS * CELL_WIDTH * scale;
  canvas.height = ROWS * CELL_HEIGHT * scale;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("The crowd needs a 2D canvas to draw its textures.");

  const painters = [
    ...Object.values(GARMENTS),
    ...FACE_LIST.map((entry) => face(entry, false)),
    ...FACE_LIST.map((entry) => face(entry, true)),
    ...LIMBS,
    shoe,
    ...SIGNS,
  ];
  painters.forEach((paint, index) => {
    pen.save();
    pen.scale(scale, scale);
    pen.translate((index % COLUMNS) * CELL_WIDTH, Math.floor(index / COLUMNS) * CELL_HEIGHT);
    pen.beginPath();
    pen.rect(0, 0, CELL_WIDTH, CELL_HEIGHT);
    pen.clip();
    pen.fillStyle = BASE;
    pen.fillRect(0, 0, CELL_WIDTH, CELL_HEIGHT);
    paint(pen);
    pen.restore();
  });

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = NoColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
};
