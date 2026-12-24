import {
  Color,
  Mesh,
  MeshStandardMaterial,
  type PerspectiveCamera,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector4,
} from "three";

import { COLOR, LAYER } from "@/game/core/constants";
import { BOWL } from "@/game/core/seating";
import type { GameContext } from "@/game/core/types";
import { createBin } from "@/game/court/bin";
import { ART, artRect, createFloorArt, type Decal, fieldSpan } from "@/game/court/floor/floorArt";
import { FLOOR_FRAGMENT, FLOOR_VERTEX } from "@/game/court/floor/floorShader";
import { markingDefines } from "@/game/court/floor/markings";
import { createReflection } from "@/game/court/floor/reflection";
import { bakeWoodTile, NORMAL_RANGE, PANEL } from "@/game/court/floor/woodTile";

/** Tucks the edge of the floor under the first step of the bowl. */
const OVERLAP = 0.35;

const createOutline = () => {
  const x = BOWL.halfX + OVERLAP;
  const z = BOWL.halfZ + OVERLAP;
  const r = BOWL.radius + OVERLAP;
  const shape = new Shape();
  shape.moveTo(-x + r, -z);
  shape.lineTo(x - r, -z);
  shape.absarc(x - r, -z + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(x, z - r);
  shape.absarc(x - r, z - r, r, 0, Math.PI / 2, false);
  shape.lineTo(-x + r, z);
  shape.absarc(-x + r, z - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(-x, -z + r);
  shape.absarc(-x + r, -z + r, r, Math.PI, Math.PI * 1.5, false);
  return new ShapeGeometry(shape, 12).rotateX(-Math.PI / 2);
};

const decalUniforms = (name: string, decal: Decal) => ({
  [`${name}Rect`]: { value: new Vector4(...artRect(decal)) },
  [`${name}Size`]: { value: new Vector2(decal.width, decal.height) },
  [`${name}Span`]: { value: fieldSpan(decal) },
});

/** The whole playing surface: maple, paint, lines, lettering and the soft reflection on top. */
export const createFloor = (ctx: GameContext) => {
  const { renderer, quality } = ctx;
  const bin = createBin();
  const wood = bin.add(bakeWoodTile(renderer, quality.tier === "low" ? 1024 : 2048));
  const art = bin.add(createFloorArt());
  art.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const reflection = quality.reflection > 0 ? bin.add(createReflection(quality.reflection)) : null;

  const uniforms = {
    woodTile: { value: wood.texture },
    floorArt: { value: art },
    ...decalUniforms("center", ART.center),
    ...decalUniforms("garden", ART.garden),
    ...decalUniforms("newYork", ART.newYork),
    ...decalUniforms("knicks", ART.knicks),
    maplePale: { value: new Color(0xf3dab2) },
    mapleDark: { value: new Color(0xbf9060) },
    paintBlue: { value: new Color(0x0a4fa8) },
    paintNavy: { value: new Color(0x0b2350) },
    paintOrange: { value: new Color(COLOR.orange) },
    paintWhite: { value: new Color(0xf4f2ec) },
    arenaFloor: { value: new Color(0x10151f) },
    reflectionMap: { value: reflection?.target.texture ?? null },
    reflectionDepth: { value: reflection?.target.depthTexture ?? null },
    reflectionMatrix: { value: reflection?.matrix ?? null },
    reflectionLens: { value: new Vector4() },
    reflectionOn: { value: 0 },
  };

  const material = bin.add(new MeshStandardMaterial());
  material.defines = {
    ...material.defines,
    ...markingDefines(),
    PANEL_WIDTH: PANEL.width.toFixed(5),
    PANEL_LENGTH: PANEL.length.toFixed(5),
    NORMAL_RANGE: NORMAL_RANGE.toFixed(4),
    ...(reflection ? { FLOOR_REFLECTION: "" } : {}),
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    for (const [chunk, code] of Object.entries(FLOOR_VERTEX)) {
      shader.vertexShader = shader.vertexShader.replace(`#include <${chunk}>`, code);
    }
    for (const [chunk, code] of Object.entries(FLOOR_FRAGMENT)) {
      shader.fragmentShader = shader.fragmentShader.replace(`#include <${chunk}>`, code);
    }
  };

  const mesh = new Mesh(bin.add(createOutline()), material);
  mesh.name = "floor";
  mesh.receiveShadow = true;
  mesh.layers.enable(LAYER.FEED);
  // Runs right before the floor is drawn, when the camera and everyone on the court have moved.
  mesh.onBeforeRender = (_, scene, camera) => {
    // The mirror image only fits the view it was made for, not the scoreboard's camera.
    uniforms.reflectionOn.value = reflection && camera === ctx.camera ? 1 : 0;
    if (!reflection || camera !== ctx.camera) return;
    reflection.render(renderer, scene, camera);
    const { near, far, projectionMatrix } = camera as PerspectiveCamera;
    uniforms.reflectionLens.value.set(near, far, projectionMatrix.elements[0], projectionMatrix.elements[5]);
  };

  return { mesh, dispose: () => bin.dispose() };
};
