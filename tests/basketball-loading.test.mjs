import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import test from 'node:test';
import './game-alias.mjs';

const { createRandom } = await import('../src/game/core/random.ts');
const { breathe } = await import('../src/game/core/tasks.ts');
const { createNetSimulation } = await import('../src/game/court/basket/netSimulation.ts');
const { writeDistanceField } = await import('../src/game/court/floor/distanceField.ts');
const { PLAYER_FILES } = await import('../src/game/download.ts');

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');

test('every file that is preloaded exists', () => {
  for (const path of Object.values(PLAYER_FILES)) assert.ok(existsSync(new URL(`public${path}`, root)), path);
});

test('the player model is stored compressed', () => {
  const file = readFileSync(new URL(`public${PLAYER_FILES.model}`, root));
  const { extensionsRequired = [] } = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)));
  assert.ok(extensionsRequired.includes('KHR_meshopt_compression'), 'run scripts/compress-model.mjs on it');
  // Compressing twice must leave it alone, because the script writes over the file.
  const output = execFileSync(process.execPath, ['scripts/compress-model.mjs', `public${PLAYER_FILES.model}`], { cwd: root, encoding: 'utf8' });
  assert.match(output, /already compressed/);
  assert.ok(file.equals(readFileSync(new URL(`public${PLAYER_FILES.model}`, root))));
});

test('models, textures and sounds stay under 2 MB together', () => {
  const folder = new URL('public/game/', root);
  const bytes = readdirSync(folder, { recursive: true })
    .map((path) => statSync(new URL(path, folder)))
    .reduce((sum, stat) => sum + (stat.isFile() ? stat.size : 0), 0);
  assert.ok(bytes < 2e6, `${(bytes / 1e6).toFixed(2)} MB`);
});

test('pages reach the engine only through a dynamic import', () => {
  for (const path of ['src/views/Portfolio.tsx', 'src/views/Basketball.tsx', 'src/components/game/EnginePreload.tsx', 'src/game/download.ts']) {
    const eager = [...read(path).matchAll(/^import (?!type).*from "(@\/game\/engine|three[^"]*)"/gm)];
    assert.deepEqual(eager.map((match) => match[1]), [], `${path} would put the game in the first download`);
  }
});

test('the distance field matches a search over every pixel', () => {
  const [width, height, range] = [48, 40, 6];
  const random = createRandom(5);
  const data = new Uint8ClampedArray(width * height * 4);
  const alpha = (x, y) => data[(y * width + x) * 4 + 3];
  // A ring with soft edges, a bar that touches the border, and a few loose pixels.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const ring = 3 - Math.abs(Math.hypot(x - 20, y - 18) - 9);
      const bar = x > 40 && y > 25 ? 1 : 0;
      const speck = random() > 0.995 ? 1 : 0;
      data[(y * width + x) * 4 + 3] = Math.round(255 * Math.max(0, Math.min(1, Math.max(ring, bar, speck))));
    }
  }
  /** Distance to the nearest pixel that is at least half covered, or at most half, with a head start for soft edges. */
  const nearest = (x, y, inside) => {
    let best = Infinity;
    for (let v = 0; v < height; v++) {
      for (let u = 0; u < width; u++) {
        const covered = alpha(u, v) / 255;
        if (covered === (inside ? 1 : 0)) continue;
        const start = Math.max(0, inside ? covered - 0.5 : 0.5 - covered);
        best = Math.min(best, (x - u) ** 2 + (y - v) ** 2 + start * start);
      }
    }
    return Math.sqrt(best);
  };
  const [outWidth, atX, atY] = [60, 7, 3];
  const out = new Uint8Array(outWidth * 50 * 4);
  writeDistanceField({ width, height, data }, range, out, outWidth, atX, atY, 1);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const signed = nearest(x, y, true) - nearest(x, y, false);
      const expected = Math.max(0, Math.min(255, Math.round(128 + (signed / range) * 127)));
      const actual = out[((atY + y) * outWidth + atX + x) * 4 + 1];
      assert.ok(Math.abs(actual - expected) <= 1, `${actual} instead of ${expected} at ${x}, ${y}`);
    }
  }
  assert.ok(out.every((value, i) => i % 4 === 1 || value === 0), 'wrote to another channel');
});

test('the second net hangs like the first and swings on its own', () => {
  const first = createNetSimulation();
  const second = createNetSimulation();
  assert.deepEqual(second.positions, first.positions);
  const still = first.positions.slice();
  for (let i = 0; i < 30; i++) second.update(1 / 60, 0, -i * 0.02, 0);
  assert.notDeepEqual(second.positions, still, 'the ball went through without touching the net');
  assert.deepEqual(first.positions, still, 'one net moved the other');
});

test('loading gives the page a turn after a stretch of work, and only then', async () => {
  let turns = 0;
  const count = () => { turns++; };
  await breathe();
  setImmediate(count);
  await breathe();
  assert.equal(turns, 0, 'paused although it had just paused');
  const start = performance.now();
  while (performance.now() - start < 20);
  await breathe();
  await breathe();
  assert.equal(turns, 1, 'kept the page waiting');
});
