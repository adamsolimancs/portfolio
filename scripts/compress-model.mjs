/**
 * Compresses the geometry of a GLB in place, without losing any precision:
 *
 *   node scripts/compress-model.mjs public/game/player/player.glb
 *
 * Run it again whenever the model is exported again. A file that is already compressed is left alone.
 * Vertices and triangles are put in an order that packs well, which does not change the picture.
 * meshoptimizer is installed along with @types/three.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { MeshoptEncoder } from "meshoptimizer";

const EXTENSION = "KHR_meshopt_compression";
const JSON_CHUNK = 0x4e4f534a;
const BINARY_CHUNK = 0x004e4942;
const COMPONENT_BYTES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

const readGlb = (file) => {
  if (file.toString("latin1", 0, 4) !== "glTF") throw new Error("Not a GLB file");
  const jsonBytes = file.readUInt32LE(12);
  const json = JSON.parse(file.toString("utf8", 20, 20 + jsonBytes));
  const binary = file.subarray(28 + jsonBytes, 28 + jsonBytes + file.readUInt32LE(20 + jsonBytes));
  return { json, binary };
};

const pad = (bytes, fill) => Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4, fill)]);

const writeGlb = (json, binary) => {
  const chunk = (type, bytes) => {
    const head = Buffer.alloc(8);
    head.writeUInt32LE(bytes.length, 0);
    head.writeUInt32LE(type, 4);
    return Buffer.concat([head, bytes]);
  };
  const body = Buffer.concat([
    chunk(JSON_CHUNK, pad(Buffer.from(JSON.stringify(json)), " ")),
    chunk(BINARY_CHUNK, pad(binary, 0)),
  ]);
  const head = Buffer.alloc(12);
  head.write("glTF", "latin1");
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + body.length, 8);
  return Buffer.concat([head, body]);
};

const compress = ({ json, binary }) => {
  const users = json.bufferViews.map((_, view) => json.accessors.filter((accessor) => accessor.bufferView === view).length);
  /** A copy of the bytes behind an accessor. */
  const bytesOf = (accessor) => {
    const view = json.bufferViews[accessor.bufferView];
    if (users[accessor.bufferView] !== 1 || accessor.byteOffset) throw new Error("Expected one accessor per buffer view");
    return Uint8Array.from(binary.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength));
  };

  const compressed = new Map();
  const store = (accessor, bytes, stride, mode) => {
    const data = MeshoptEncoder.encodeGltfBuffer(bytes, accessor.count, stride, mode, 1);
    compressed.set(accessor.bufferView, { data, count: accessor.count, byteStride: stride, mode });
  };

  for (const { attributes, indices } of json.meshes.flatMap((mesh) => mesh.primitives)) {
    const triangles = json.accessors[indices];
    const size = COMPONENT_BYTES[triangles.componentType];
    const Indices = size === 2 ? Uint16Array : Uint32Array;
    const order = Uint32Array.from(new Indices(bytesOf(triangles).buffer));
    // Rewrites `order` and tells where every vertex went.
    const [moved, count] = MeshoptEncoder.reorderMesh(order, true, true);
    store(triangles, new Uint8Array(Indices.from(order).buffer), size, "TRIANGLES");

    for (const index of Object.values(attributes)) {
      const accessor = json.accessors[index];
      if (accessor.count !== count) throw new Error("Expected every vertex to be used");
      const from = bytesOf(accessor);
      const stride = json.bufferViews[accessor.bufferView].byteStride ?? from.length / count;
      const to = new Uint8Array(from.length);
      for (let i = 0; i < count; i++) to.set(from.subarray(i * stride, (i + 1) * stride), moved[i] * stride);
      store(accessor, to, stride, "ATTRIBUTES");
    }
  }

  const parts = [];
  let length = 0;
  const append = (bytes) => {
    const at = length;
    const padded = pad(Buffer.from(bytes), 0);
    parts.push(padded);
    length += padded.length;
    return at;
  };
  // Loaders without the extension would look for the plain data in a second buffer, which is not shipped.
  let plainLength = 0;
  json.bufferViews.forEach((view, index) => {
    const part = compressed.get(index);
    if (!part) {
      const start = view.byteOffset ?? 0;
      view.byteOffset = append(binary.subarray(start, start + view.byteLength));
      return;
    }
    const { data, ...layout } = part;
    view.extensions = { [EXTENSION]: { buffer: 0, byteOffset: append(data), byteLength: data.length, ...layout } };
    view.buffer = 1;
    view.byteOffset = plainLength;
    plainLength += Math.ceil(view.byteLength / 4) * 4;
  });
  json.buffers = [{ byteLength: length }, { byteLength: plainLength, extensions: { [EXTENSION]: { fallback: true } } }];
  json.extensionsUsed = [...(json.extensionsUsed ?? []), EXTENSION];
  json.extensionsRequired = [...(json.extensionsRequired ?? []), EXTENSION];
  return writeGlb(json, Buffer.concat(parts));
};

const [path] = process.argv.slice(2);
if (!path) throw new Error("Usage: node scripts/compress-model.mjs <file.glb>");
await MeshoptEncoder.ready;
const file = readFileSync(path);
const model = readGlb(file);
if (model.json.extensionsUsed?.includes(EXTENSION)) {
  console.log(`${path} is already compressed`);
} else {
  const small = compress(model);
  writeFileSync(path, small);
  console.log(`${path}: ${Math.round(file.length / 1000)} KB → ${Math.round(small.length / 1000)} KB`);
}
