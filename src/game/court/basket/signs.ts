import { CanvasTexture, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

import { withBounce } from "@/game/court/basket/bounce";
import { BASE_FRONT, MAST } from "@/game/court/basket/stanchion";
import { createBin } from "@/game/court/bin";
import { drawLettering, fitLettering } from "@/game/court/lettering";

const WIDTH = 512;
const ROW = 96;

/** Both words share one texture: KNICKS in the top half, NEW YORK in the bottom half. */
const drawWords = () => {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = ROW * 2;
  const context = canvas.getContext("2d")!;
  context.strokeStyle = "#ffffff";
  ["KNICKS", "NEW YORK"].forEach((text, row) => {
    const style = fitLettering(text, WIDTH - 16, { size: 78, weight: 0.23, spacing: 0.16 });
    drawLettering(context, text, 8, ROW * row + (ROW + style.size) / 2, style);
  });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
};

const word = (row: 0 | 1, width: number) => {
  const plane = new PlaneGeometry(width, (width * ROW) / WIDTH);
  const uv = plane.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, (uv.getY(i) + 1 - row) / 2);
  return plane;
};

/** Lettering sewn onto the pads of the support, facing the court. */
export const createSigns = () => {
  const bin = createBin();
  const lean = Math.atan2(MAST.zTop - MAST.zBottom, MAST.top - MAST.bottom);
  const middle = (MAST.zTop + MAST.zBottom) / 2;
  const parts = [
    // Runs up the mast, and leans with it.
    word(0, 1.55)
      .rotateZ(Math.PI / 2)
      .translate(0, 0.05, MAST.depth / 2 + 0.003)
      .rotateX(lean)
      .translate(0, (MAST.top + MAST.bottom) / 2, middle),
    word(1, 0.86).translate(0, 0.27, BASE_FRONT + 0.002),
  ];
  const geometry = bin.add(mergeGeometries(parts));
  parts.forEach((part) => part.dispose());
  const map = bin.add(drawWords());
  const material = bin.add(
    withBounce(new MeshStandardMaterial({ map, transparent: true, roughness: 0.6, depthWrite: false })),
  );
  return { geometry, material, dispose: () => bin.dispose() };
};
