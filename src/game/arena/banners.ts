import { BufferAttribute, BufferGeometry, CanvasTexture, Mesh, ShaderMaterial, SRGBColorSpace, DoubleSide, type WebGLRenderer } from "three";

import { PALETTE } from "@/game/arena/bowl";
import { ceilingHeight } from "@/game/arena/ceiling";
import { createCanvas, drawText, measureText } from "@/game/arena/lettering";
import { HAZE, type Point, type SharedUniforms, type SurfaceBuilder } from "@/game/arena/surface";

/**
 * Checked in December 2026.
 * The three championship banners (order, layout and wording): a photo Adam supplied of them hanging in the
 * Garden. The emblem is our own simple drawing of a ball under an arched name, not the team's logo file.
 * "2025 NBA Cup Champions": New York Post report from the same night.
 * 2012-13 Atlantic Division: named in the same AP report as the last banner raised before those two.
 * The five conference and division banners, and the look of the retired numbers (white with a blue
 * name, McGuire's in blue): read off a 2010 photo of the rafters on Wikimedia Commons.
 * Retired numbers: Wikipedia's list of NBA retired numbers.
 */
type Banner =
  | { kind: "ring"; year: string; city: boolean }
  | { kind: "title"; year: string; lines: string[] }
  | { kind: "number"; name: string; number: string; blue?: boolean };

/** Only the newest banner has the city over the team name. */
const ring = (year: string, city = false): Banner => ({ kind: "ring", year, city });
const title = (year: string, ...lines: string[]): Banner => ({ kind: "title", year, lines });
const number = (name: string, value: string, blue = false): Banner => ({ kind: "number", name, number: value, blue });

/** Left to right above the basket you shoot at. */
const HOME_END: Banner[] = [
  number("FRAZIER", "10"),
  number("BARNETT", "12"),
  number("McGUIRE", "15", true),
  number("MONROE", "15"),
  number("REED", "19"),
  ring("2025-26", true),
  ring("1972-73"),
  ring("1969-70"),
  number("DeBUSSCHERE", "22"),
  number("BRADLEY", "24"),
  number("EWING", "33"),
  number("HOLZMAN", "613"),
  // The Post reported this one "tucked in the corner".
  title("2025", "NBA CUP", "CHAMPIONS"),
];

const FAR_END: Banner[] = [
  title("1951-52", "EASTERN", "DIVISION", "CHAMPIONS"),
  title("1952-53", "EASTERN", "DIVISION", "CHAMPIONS"),
  title("1971-72", "EASTERN", "CONFERENCE", "CHAMPIONS"),
  title("1993-94", "EASTERN", "CONFERENCE", "CHAMPIONS"),
  title("1998-99", "EASTERN", "CONFERENCE", "CHAMPIONS"),
  title("2012-13", "ATLANTIC", "DIVISION", "CHAMPIONS"),
];

const COLUMNS = 7;
const CELL = { width: 292, height: 409 };
const ATLAS = { width: 2048, height: 1240 };
const SIZE = { width: 2.75, height: 3.85 };
const HANG = { radius: 45.4, spacing: 3.35, top: 19.85 };

const BLUE = "#0b5cab";
const ORANGE = "#f4801f";
const CLOTH = "#efeade";
const RING_BLUE = "#114fa6";
const SILVER = "#c9d1d8";

/** Lowercase in a name, as in McGUIRE, is drawn as a smaller capital. */
const drawName = (g: CanvasRenderingContext2D, name: string, x: number, y: number, size: number, maxWidth: number, color: string) => {
  const parts = [...name.matchAll(/[a-z]+|[^a-z]+/g)].map(([text]) => {
    const small = text === text.toLowerCase();
    return { text: text.toUpperCase(), size: small ? size * 0.72 : size };
  });
  const gap = size * 0.09;
  const width = parts.reduce((sum, part) => sum + measureText(part.text, { size: part.size, weight: 1.35 }) + gap, -gap);
  const fit = Math.min(1, maxWidth / width);
  let cursor = x - (width * fit) / 2;
  for (const part of parts) {
    const scaled = part.size * fit;
    drawText(g, part.text, { size: scaled, weight: 1.35, x: cursor, y: y + size - scaled, color });
    cursor += measureText(part.text, { size: scaled, weight: 1.35 }) + gap * fit;
  }
};

/** Plain sans-serif capitals, squeezed or stretched to an exact width like the sewn letters. */
const drawSewn = (g: CanvasRenderingContext2D, text: string, weight: number, baseline: number, capHeight: number, width: number) => {
  g.save();
  g.font = `${weight} ${capHeight / 0.72}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
  g.textAlign = "center";
  g.fillStyle = "#f3f4f1";
  g.translate(CELL.width / 2, baseline);
  g.scale(width / g.measureText(text).width, 1);
  g.fillText(text, 0, 0);
  g.restore();
};

/** Letters fanned around a center point, each with outlines painted from the widest in. `tall` stretches them outward. */
const drawArch = (
  g: CanvasRenderingContext2D,
  text: string,
  arch: { x: number; y: number; radius: number; unit: number; tall: number },
  layers: readonly (readonly [color: string, weight: number])[],
) => {
  const { x, y, radius, unit, tall } = arch;
  const fill = layers[layers.length - 1][1];
  const widths = [...text].map((letter) => measureText(letter, { size: unit * (6 + fill), weight: fill }) + unit * 0.9);
  const total = widths.reduce((sum, width) => sum + width, 0);
  for (const [color, weight] of layers) {
    const size = unit * (6 + weight);
    let along = -total / 2;
    [...text].forEach((letter, i) => {
      g.save();
      g.translate(x, y);
      g.rotate((along + widths[i] / 2) / radius);
      g.translate(0, -radius);
      g.scale(1, tall);
      drawText(g, letter, { size, weight, x: 0, y: -size / 2, color, align: "center" });
      g.restore();
      along += widths[i];
    });
  }
};

const drawEmblem = (g: CanvasRenderingContext2D, x: number, y: number, city: boolean) => {
  // A shield that narrows from the lettering down to the ball.
  for (const [color, inset] of [[SILVER, 0], [RING_BLUE, 5]] as const) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, 122 - inset, -Math.PI / 2 - 0.97 + inset * 0.01, -Math.PI / 2 + 0.97 - inset * 0.01);
    g.lineTo(x + 24 - inset * 0.6, y + 40);
    g.lineTo(x - 24 + inset * 0.6, y + 40);
    g.fill();
  }
  const radius = 49;
  g.save();
  g.beginPath();
  g.arc(x, y + 6, radius, 0, Math.PI * 2);
  g.fillStyle = ORANGE;
  g.fill();
  g.strokeStyle = RING_BLUE;
  g.lineWidth = 4;
  g.stroke();
  g.clip();
  g.lineWidth = 3.5;
  g.beginPath();
  g.moveTo(x, y - radius);
  g.lineTo(x, y + radius + 8);
  g.moveTo(x - radius, y + 6);
  g.lineTo(x + radius, y + 6);
  for (const side of [-1, 1]) {
    g.moveTo(x + side * 72 + 42, y + 6);
    g.arc(x + side * 72, y + 6, 42, 0, Math.PI * 2);
  }
  g.stroke();
  g.restore();
  drawArch(g, "KNICKS", { x, y, radius: 88, unit: 4.4, tall: 1.4 }, [[SILVER, 3.4], [RING_BLUE, 2.8], [ORANGE, 1.7]]);
  if (city) drawArch(g, "NEW YORK", { x, y, radius: 132, unit: 1.7, tall: 1 }, [["#f3f4f1", 1.3]]);
};

const drawBanner = (g: CanvasRenderingContext2D, banner: Banner) => {
  const { width, height } = CELL;
  const center = width / 2;
  const room = width * 0.84;
  if (banner.kind === "number") {
    g.fillStyle = banner.blue ? BLUE : CLOTH;
    g.fillRect(0, 0, width, height);
    drawName(g, banner.name, center, 44, 48, room, banner.blue ? CLOTH : BLUE);
    drawText(g, banner.number, { size: 168, weight: 1.75, x: center, y: 122, color: ORANGE, align: "center", maxWidth: room });
    drawText(g, "KNICKS", { size: 50, weight: 1.45, tracking: 0.7, x: center, y: 322, color: banner.blue ? CLOTH : ORANGE, align: "center", maxWidth: room });
    return;
  }
  if (banner.kind === "ring") {
    g.fillStyle = RING_BLUE;
    g.fillRect(0, 0, width, height);
    drawEmblem(g, center, 160, banner.city);
    drawSewn(g, banner.year, 800, 270, 43, width * 0.8);
    drawSewn(g, "WORLD", 500, 324, 31, width * 0.5);
    drawSewn(g, "CHAMPIONS", 500, 371, 31, width * 0.82);
    return;
  }
  g.fillStyle = BLUE;
  g.fillRect(0, 0, width, height);
  g.fillStyle = ORANGE;
  g.fillRect(0, 0, width, 14);
  g.fillRect(0, height - 14, width, 14);
  drawText(g, "KNICKS", { size: 54, weight: 1.5, tracking: 0.7, x: center, y: 40, color: ORANGE, align: "center", maxWidth: room });
  drawText(g, banner.year, { size: 62, weight: 1.45, x: center, y: 124, color: "#fff", align: "center", maxWidth: room });
  const [first, last] = [214, height - 38];
  const step = (last - first) / banner.lines.length;
  const size = Math.min(56, step * 0.76);
  banner.lines.forEach((line, i) => {
    drawText(g, line, { size, weight: 1.4, x: center, y: first + i * step + (step - size) / 2, color: "#fff", align: "center", maxWidth: room });
  });
};

const createAtlas = (renderer: WebGLRenderer, banners: readonly Banner[]) => {
  const g = createCanvas(ATLAS.width, ATLAS.height);
  banners.forEach((banner, i) => {
    g.save();
    g.translate((i % COLUMNS) * CELL.width, Math.floor(i / COLUMNS) * CELL.height);
    g.beginPath();
    g.rect(0, 0, CELL.width, CELL.height);
    g.clip();
    drawBanner(g, banner);
    g.restore();
  });
  const texture = new CanvasTexture(g.canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return texture;
};

/** Banners hang from a pipe that follows the rim of the ceiling, facing center court. */
export const createBanners = (renderer: WebGLRenderer, builder: SurfaceBuilder, shared: SharedUniforms) => {
  const banners = [...HOME_END, ...FAR_END];
  const texture = createAtlas(renderer, banners);
  const positions: number[] = [];
  const uvs: number[] = [];
  const drops: number[] = [];
  const columns = 4;
  const rows = 6;

  const hang = (group: readonly Banner[], start: number, middleAngle: number) => {
    const angleOf = (slot: number) => middleAngle + ((slot - (group.length - 1) / 2) * HANG.spacing) / HANG.radius;
    const place = (angle: number, side: number, y: number): Point => [
      Math.cos(angle) * HANG.radius - Math.sin(angle) * side,
      y,
      Math.sin(angle) * HANG.radius + Math.cos(angle) * side,
    ];
    group.forEach((_, slot) => {
      const angle = angleOf(slot);
      const index = start + slot;
      const [cellX, cellY] = [index % COLUMNS, Math.floor(index / COLUMNS)];
      const vertex = (column: number, row: number) => {
        positions.push(...place(angle, (column / columns - 0.5) * SIZE.width, HANG.top - (row / rows) * SIZE.height));
        uvs.push(
          ((cellX + column / columns) * CELL.width) / ATLAS.width,
          1 - ((cellY + row / rows) * CELL.height) / ATLAS.height,
        );
        drops.push(row / rows, index * 1.7);
      };
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          vertex(column, row + 1);
          vertex(column + 1, row + 1);
          vertex(column + 1, row);
          vertex(column, row + 1);
          vertex(column + 1, row);
          vertex(column, row);
        }
      }
      for (const side of [-SIZE.width * 0.45, SIZE.width * 0.45]) {
        builder.bar(place(angle, side, HANG.top + 0.05), place(angle, side, ceilingHeight(HANG.radius) - 0.75), 0.03, PALETTE.steel);
      }
    });
    for (let slot = 0; slot < group.length; slot++) {
      const [from, to] = [angleOf(slot - 0.5), angleOf(slot + 0.5)];
      builder.bar(place(from, 0, HANG.top + 0.05), place(to, 0, HANG.top + 0.05), 0.07, PALETTE.steel, 1.5);
    }
  };
  hang(HOME_END, 0, -Math.PI / 2);
  hang(FAR_END, HOME_END.length, Math.PI / 2);

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setAttribute("drop", new BufferAttribute(new Float32Array(drops), 2));

  const material = new ShaderMaterial({
    side: DoubleSide,
    uniforms: { uImage: { value: texture }, uTime: shared.uTime, uPulse: shared.uPulse },
    vertexShader: `
      uniform float uTime;
      /** x: 0 at the pipe, 1 at the hem. y: a different phase for every banner. */
      attribute vec2 drop;
      varying vec2 vUv;
      varying float vShade;
      varying float vDepth;
      void main() {
        vUv = uv;
        // Air from the vents moves the hem a few centimeters.
        float sway = sin(uTime * 0.55 + drop.y) * 0.075 + sin(uTime * 1.27 + drop.y * 2.3 + drop.x * 2.0) * 0.02;
        vec3 inward = -normalize(vec3(position.x, 0.0, position.z));
        vec3 moved = position + inward * sway * drop.x * drop.x;
        float fold = sin(uv.x * 86.0 + drop.y) * 0.5 + sin(uv.x * 41.0 + drop.x * 3.0) * 0.5;
        vShade = 0.92 + 0.08 * fold * (0.4 + drop.x) + sway * 0.5;
        vec4 view = modelViewMatrix * vec4(moved, 1.0);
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
        // Banner spots hang close to the pipe, so the top is a little brighter than the hem.
        vec3 color = texture2D(uImage, vUv).rgb * vec3(1.0, 0.9, 0.78) * vShade * (0.5 + 0.2 * uPulse);
        gl_FragColor = vec4(addHaze(color, vDepth), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = "banners";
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
