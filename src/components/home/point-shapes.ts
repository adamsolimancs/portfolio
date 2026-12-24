export type ShapeName = "nyu" | "ai" | "work" | "ball" | "music" | "lang";

/** x, y, z in roughly -1..1, plus a group: 0 is ink, 1 is accent, 10+n is project n. */
export type ShapePoint = [x: number, y: number, z: number, group: number];

export const BLOCK_GROUP = 10;

const random = Math.random;

/** A random point on the surface of a box. */
const onBox = (
  min: [number, number, number],
  max: [number, number, number],
): [number, number, number] => {
  const point = min.map((low, axis) => low + random() * (max[axis] - low)) as [
    number,
    number,
    number,
  ];
  const axis = Math.floor(random() * 3);
  point[axis] = random() < 0.5 ? min[axis] : max[axis];
  return point;
};

/** The Washington Square Arch. */
const arch = (): ShapePoint => {
  if (random() < 0.17) {
    const z = (random() - 0.5) * 0.48;
    if (random() < 0.5) {
      const angle = Math.PI * random();
      return [0.4 * Math.cos(angle), 0.05 - 0.4 * Math.sin(angle), z, 0];
    }
    return [random() < 0.5 ? -0.4 : 0.4, 0.05 + random() * 0.95, z, 0];
  }

  for (;;) {
    const pick = random();
    const [x, y, z] =
      pick < 0.12
        ? onBox([-0.98, -0.98, -0.3], [0.98, -0.88, 0.3])
        : pick < 0.3
          ? onBox([-0.92, -0.56, -0.29], [0.92, -0.5, 0.29])
          : onBox([-0.88, -0.88, -0.24], [0.88, 1, 0.24]);
    const inOpening =
      Math.abs(x) < 0.4 && (y > 0.05 || Math.hypot(x, y - 0.05) < 0.4);
    if (!inOpening) return [x, y, z, 0];
  }
};

const bump = (x: number, z: number, cx: number, cz: number, tightness: number) =>
  Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) * tightness);

const lossHeight = (x: number, z: number) =>
  -0.55 * bump(x, z, 0.35, 0.2, 5) -
  0.32 * bump(x, z, -0.5, -0.4, 7) +
  0.34 * bump(x, z, -0.35, 0.5, 6) +
  0.3 * bump(x, z, 0.5, -0.55, 7);

/** A loss surface with a gradient-descent path running to its minimum. */
const lossSurface = (index: number, total: number): ShapePoint => {
  const trail = Math.floor(total * 0.06);
  const place = (x: number, z: number, lift: number, group: number): ShapePoint => [
    x * 0.9,
    -lossHeight(x, z) * 0.85 - lift,
    z * 0.9,
    group,
  ];

  if (index < trail) {
    const t = index / trail;
    return place(
      -0.35 + 0.7 * t + 0.12 * Math.sin(t * 7) * (1 - t),
      0.5 - 0.3 * t - 0.35 * Math.sin(t * 3.1) * (1 - t),
      0.045,
      1,
    );
  }

  const side = Math.floor(Math.sqrt(total - trail));
  const cell = index - trail;
  return place(
    ((cell % side) / side) * 2 - 1,
    (Math.min(side, Math.floor(cell / side)) / side) * 2 - 1,
    0,
    0,
  );
};

const block = (index: number, blocks: number): ShapePoint => {
  const which = index % blocks;
  const gap = 2 / blocks;
  const half = gap * 0.34;
  const [x, y, z] = onBox([-half, -half, -half], [half, half, half]);
  return [
    x + (which - (blocks - 1) / 2) * gap,
    y + (which % 2 ? -0.11 : 0.09),
    z,
    BLOCK_GROUP + which,
  ];
};

const basketball = (index: number, total: number): ShapePoint => {
  const seams = Math.floor(total * 0.34);
  if (index < seams) {
    const t = random() * Math.PI * 2;
    const seam = index % 4;
    let point: [number, number, number];
    if (seam === 0) point = [Math.cos(t), 0, Math.sin(t)];
    else if (seam === 1) point = [0, Math.cos(t), Math.sin(t)];
    else {
      const x = (seam === 2 ? 1 : -1) * (0.62 + 0.24 * Math.cos(2 * t));
      const radius = Math.sqrt(1 - x * x);
      point = [x, radius * Math.cos(t), radius * Math.sin(t)];
    }
    return [point[0] * 0.88, point[1] * 0.88, point[2] * 0.88, 0];
  }

  const y = 1 - (2 * (index - seams)) / (total - seams);
  const radius = Math.sqrt(Math.max(0, 1 - y * y));
  const angle = index * 2.39996;
  return [radius * Math.cos(angle) * 0.86, y * 0.86, radius * Math.sin(angle) * 0.86, 1];
};

const ripple = (index: number): ShapePoint => {
  const ring = 1 + (index % 16);
  const angle = random() * Math.PI * 2;
  const radius = (ring / 16) * 1.12;
  return [radius * Math.cos(angle), 0, radius * Math.sin(angle), ring < 4 ? 1 : 0];
};

/** Samples the letters ñ and ع from an offscreen canvas. */
const letters = (total: number, fontFamily: string): ShapePoint[] => {
  const width = 360;
  const height = 220;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return Array.from({ length: total }, () => [0, 0, 0, 0]);

  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = `600 190px ${fontFamily}`;
  context.fillText("ñ", 90, 95);
  context.font =
    '700 170px "Geeza Pro", "Noto Naskh Arabic", "Segoe UI", Arial, sans-serif';
  context.fillText("ع", 268, 95);

  const alpha = context.getImageData(0, 0, width, height).data;
  const filled: number[] = [];
  for (let pixel = 0; pixel < width * height; pixel++) {
    if (alpha[pixel * 4 + 3] > 128) filled.push(pixel);
  }

  return Array.from({ length: total }, () => {
    const pixel = filled[Math.floor(random() * filled.length)] ?? 0;
    const x = pixel % width;
    const y = Math.floor(pixel / width);
    return [
      (x + random() - width / 2) / 155,
      (y + random() - 108) / 155,
      (random() - 0.5) * 0.26,
      x > width / 2 ? 1 : 0,
    ];
  });
};

export const createShape = (
  shape: ShapeName,
  total: number,
  options: { blocks: number; fontFamily: string },
): ShapePoint[] => {
  if (shape === "lang") return letters(total, options.fontFamily);

  return Array.from({ length: total }, (_, index) => {
    switch (shape) {
      case "nyu":
        return arch();
      case "ai":
        return lossSurface(index, total);
      case "work":
        return block(index, options.blocks);
      case "ball":
        return basketball(index, total);
      default:
        return ripple(index);
    }
  });
};
