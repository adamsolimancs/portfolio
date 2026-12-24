import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry } from "three";

import { clamp } from "@/game/player/math";

/** Just above the boards, so it never flickers against them. */
const LIFT = 0.006;

/** A soft dark spot on the floor that spreads and fades as whatever casts it rises. */
export const createContactShadow = (radius: number, strength: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d")!;
  const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (let i = 0; i <= 8; i++) fade.addColorStop(i / 8, `rgba(0,0,0,${(1 - i / 8) ** 2})`);
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  const texture = new CanvasTexture(canvas);
  const material = new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const mesh = new Mesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), material);
  mesh.renderOrder = 1;

  return {
    mesh,
    /** `height` is the gap between the floor and the lowest point of the object. */
    update(x: number, z: number, height: number, amount = 1) {
      const rise = clamp(height / 2.6);
      mesh.position.set(x, LIFT, z);
      mesh.scale.setScalar(radius * (1 + rise * 1.6));
      material.opacity = strength * (1 - rise) ** 2 * amount;
      mesh.visible = material.opacity > 0.01;
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
};
