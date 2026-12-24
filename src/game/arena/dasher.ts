import { BufferAttribute, BufferGeometry, CanvasTexture, Mesh, RepeatWrapping, ShaderMaterial, SRGBColorSpace } from "three";

import { at, samplePath } from "@/game/arena/bowl";
import { createCanvas, drawText } from "@/game/arena/lettering";
import { HAZE, type SharedUniforms } from "@/game/arena/surface";
import { arcLength } from "@/game/core/seating";

const HEIGHT = 0.98;
const STRIP = { width: 2048, height: 128 };
/** Meters of wall one strip covers, chosen so the letters keep their shape. */
const LENGTH = (STRIP.width / STRIP.height) * HEIGHT;

const drawStrip = () => {
  const g = createCanvas(STRIP.width, STRIP.height);
  const { width, height } = STRIP;
  g.fillStyle = "#0b2a5c";
  g.fillRect(0, 0, width, height);
  g.fillStyle = "#e9741a";
  g.fillRect(0, 0, width, 9);
  g.fillStyle = "#061a3c";
  g.fillRect(0, height - 16, width, 16);
  // Seams between the pads.
  for (let x = 0; x < width; x += 256) g.fillRect(x, 9, 3, height);
  const style = { size: 52, weight: 1.35, tracking: 0.9 };
  drawText(g, "MADISON SQUARE GARDEN", { ...style, x: width * 0.27, y: 36, color: "#e9edf5", align: "center" });
  drawText(g, "NEW YORK KNICKS", { ...style, x: width * 0.77, y: 36, color: "#f4892c", align: "center" });
  const texture = new CanvasTexture(g.canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
};

/** The padded wall around the floor, below the first row. */
export const createDasher = (shared: SharedUniforms) => {
  const texture = drawStrip();
  const positions: number[] = [];
  const uvs: number[] = [];
  const shades: number[] = [];
  const columns = samplePath(0, 8);
  const offset = -0.04;
  const total = [0, 1, 2, 3, 4, 5, 6, 7].reduce((sum, segment) => sum + arcLength(segment, segment + 1, offset), 0);
  // A whole number of repeats, so there is no seam where the ring closes.
  const repeat = Math.round(total / LENGTH) / total;
  let travel = 0;
  for (let i = 1; i < columns.length; i++) {
    const [u0, u1] = [columns[i - 1], columns[i]];
    const next = travel + arcLength(u0, u1, offset);
    const face = [[u0, 0, travel], [u1, 0, next], [u1, 1, next], [u0, 0, travel], [u1, 1, next], [u0, 1, travel]];
    for (const [u, v, s] of face) {
      positions.push(...at(u, offset, v * HEIGHT));
      uvs.push(s * repeat, v);
      shades.push(0.75 + 0.25 * v);
    }
    // A cap on top, sampled from the plain navy at the foot of the strip.
    const cap = [[u0, offset], [u1, offset], [u1, offset + 0.16], [u0, offset], [u1, offset + 0.16], [u0, offset + 0.16]];
    for (const [u, o] of cap) {
      positions.push(...at(u, o, HEIGHT));
      uvs.push(0.01, 0.05);
      shades.push(2.2);
    }
    travel = next;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setAttribute("shade", new BufferAttribute(new Float32Array(shades), 1));

  const material = new ShaderMaterial({
    uniforms: { uImage: { value: texture }, uPulse: shared.uPulse },
    vertexShader: `
      attribute float shade;
      varying vec2 vUv;
      varying float vShade;
      varying float vDepth;
      void main() {
        vUv = uv;
        vShade = shade;
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vDepth = -view.z;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform sampler2D uImage;
      uniform float uPulse;
      varying vec2 vUv;
      varying float vShade;
      varying float vDepth;
      ${HAZE}
      void main() {
        vec3 color = texture2D(uImage, vUv).rgb * vec3(1.0, 0.92, 0.8) * vShade * (0.3 + 0.12 * uPulse);
        gl_FragColor = vec4(addHaze(color, vDepth), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = "dasher";
  mesh.matrixAutoUpdate = false;
  return {
    object: mesh,
    dispose() {
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
};
