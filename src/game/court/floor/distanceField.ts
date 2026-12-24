const FAR = 1e10;

/**
 * Squared distance from every cell to the nearest filled one in its column. Filled cells start below 1
 * and stay as they are, so the closest one above or below always wins and two sweeps find it.
 */
const spreadDown = (grid: Float32Array, width: number, height: number) => {
  const start = new Float32Array(width);
  const gap = new Int32Array(width);
  const sweep = (y: number) => {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const value = grid[i];
      if (value < 1) {
        start[x] = value;
        gap[x] = 0;
      } else {
        const step = ++gap[x];
        const distance = start[x] + step * step;
        if (distance < value) grid[i] = distance;
      }
    }
  };
  start.fill(FAR);
  for (let y = 0; y < height; y++) sweep(y);
  start.fill(FAR);
  for (let y = height - 1; y >= 0; y--) sweep(y);
};

/**
 * Finishes the job along the rows (Felzenszwalb and Huttenlocher). Cells farther than `limit` are left
 * out. They cannot change the result up close, and there are a lot of them.
 */
const spreadAcross = (grid: Float32Array, width: number, height: number, limit: number) => {
  const line = new Float32Array(width);
  const hull = new Int32Array(width);
  const edges = new Float32Array(width + 1);
  for (let offset = 0; offset < width * height; offset += width) {
    let k = -1;
    for (let q = 0; q < width; q++) {
      const value = grid[offset + q];
      if (value > limit) continue;
      line[q] = value;
      let s = -FAR;
      while (k >= 0) {
        const r = hull[k];
        s = (value - line[r] + q * q - r * r) / (q - r) / 2;
        if (s > edges[k]) break;
        k--;
      }
      k++;
      hull[k] = q;
      edges[k] = k === 0 ? -FAR : s;
    }
    if (k < 0) continue;
    edges[k + 1] = FAR;
    k = 0;
    for (let q = 0; q < width; q++) {
      while (edges[k + 1] < q) k++;
      const r = hull[k];
      grid[offset + q] = line[r] + (q - r) * (q - r);
    }
  }
};

/** The painted part of an image plus `margin` pixels on every side. */
const paintedArea = ({ width, height, data }: ImageData, margin: number) => {
  let [left, right, top, bottom] = [width, -1, height, -1];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] === 0) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
    }
  }
  return {
    left: Math.max(0, left - margin),
    right: Math.min(width, right + margin + 1),
    top: Math.max(0, top - margin),
    bottom: Math.min(height, bottom + margin + 1),
  };
};

/**
 * Turns the alpha of an image into a signed distance field in one channel of `out`, which must hold
 * zeros there. 128 is the edge and larger is inside. `range` is the distance in pixels that reaches 0
 * or 255.
 */
export const writeDistanceField = (
  image: ImageData, range: number, out: Uint8Array, outWidth: number, atX: number, atY: number, channel: number,
) => {
  // One pixel past the range everything is 0 or 255 anyway.
  const reach = range + 1;
  const limit = reach * reach;
  const { left, right, top, bottom } = paintedArea(image, reach);
  const width = right - left;
  const height = bottom - top;
  if (width <= 0) return;
  const outside = new Float32Array(width * height);
  const inside = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const alpha = image.data[((top + y) * image.width + left + x) * 4 + 3];
      if (alpha === 0) outside[i] = FAR;
      else if (alpha === 255) inside[i] = FAR;
      else {
        // Partly covered pixels hold the edge at a fraction of a pixel, which keeps curves smooth.
        const d = 0.5 - alpha / 255;
        if (d > 0) outside[i] = d * d;
        else inside[i] = d * d;
      }
    }
  }
  for (const grid of [outside, inside]) {
    spreadDown(grid, width, height);
    spreadAcross(grid, width, height, limit);
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const signed = Math.sqrt(inside[i]) - Math.sqrt(outside[i]);
      const value = Math.round(128 + (signed / range) * 127);
      out[((atY + top + y) * outWidth + atX + left + x) * 4 + channel] = Math.max(0, Math.min(255, value));
    }
  }
};
