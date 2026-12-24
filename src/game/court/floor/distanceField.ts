const FAR = 1e10;

/** Exact squared distance transform of one row or column (Felzenszwalb and Huttenlocher). */
const transformLine = (
  grid: Float32Array, offset: number, stride: number, length: number,
  line: Float32Array, hull: Int32Array, edges: Float32Array,
) => {
  for (let q = 0; q < length; q++) line[q] = grid[offset + q * stride];
  let k = 0;
  hull[0] = 0;
  edges[0] = -FAR;
  edges[1] = FAR;
  for (let q = 1; q < length; q++) {
    let s: number;
    do {
      const r = hull[k];
      s = (line[q] - line[r] + q * q - r * r) / (q - r) / 2;
    } while (s <= edges[k] && --k > -1);
    k++;
    hull[k] = q;
    edges[k] = s;
    edges[k + 1] = FAR;
  }
  k = 0;
  for (let q = 0; q < length; q++) {
    while (edges[k + 1] < q) k++;
    const r = hull[k];
    grid[offset + q * stride] = line[r] + (q - r) * (q - r);
  }
};

const transform = (grid: Float32Array, width: number, height: number) => {
  const size = Math.max(width, height);
  const line = new Float32Array(size);
  const hull = new Int32Array(size);
  const edges = new Float32Array(size + 1);
  for (let x = 0; x < width; x++) transformLine(grid, x, width, height, line, hull, edges);
  for (let y = 0; y < height; y++) transformLine(grid, y * width, 1, width, line, hull, edges);
};

/**
 * Turns the alpha of an image into a signed distance field in one channel of `out`.
 * 128 is the edge and larger is inside. `range` is the distance in pixels that reaches 0 or 255.
 */
export const writeDistanceField = (
  image: ImageData, range: number, out: Uint8Array, outWidth: number, atX: number, atY: number, channel: number,
) => {
  const { width, height, data } = image;
  const outside = new Float32Array(width * height);
  const inside = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const alpha = data[i * 4 + 3] / 255;
    // Partly covered pixels hold the edge at a fraction of a pixel, which keeps curves smooth.
    const d = 0.5 - alpha;
    outside[i] = alpha === 0 ? FAR : Math.max(0, d) ** 2;
    inside[i] = alpha === 1 ? FAR : Math.max(0, -d) ** 2;
  }
  transform(outside, width, height);
  transform(inside, width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const signed = Math.sqrt(inside[i]) - Math.sqrt(outside[i]);
      const value = 128 + (signed / range) * 127;
      out[((atY + y) * outWidth + atX + x) * 4 + channel] = Math.max(0, Math.min(255, Math.round(value)));
    }
  }
};
