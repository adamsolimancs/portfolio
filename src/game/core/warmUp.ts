import {
  BackSide,
  DoubleSide,
  FrontSide,
  Group,
  HalfFloatType,
  Mesh,
  MeshDepthMaterial,
  type Material,
  type Object3D,
  PerspectiveCamera,
  type Points,
  type Scene,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";

import { LAYER } from "@/game/core/constants";
import type { Post } from "@/game/core/post";
import { breathe } from "@/game/core/tasks";

/** A layer no camera in the game looks at. */
const WARM = 31;

/** The faces three draws into a shadow map for each kind of material. */
const SHADOW_SIDE = { [FrontSide]: BackSide, [BackSide]: FrontSide, [DoubleSide]: DoubleSide };

/** Shows an object and everything above it, and returns a function that puts it all back. */
const reveal = (node: Object3D) => {
  const hidden: Object3D[] = [];
  for (let at: Object3D | null = node; at; at = at.parent) if (!at.visible) hidden.push(at);
  const { frustumCulled } = node;
  hidden.forEach((object) => (object.visible = true));
  node.frustumCulled = false;
  node.layers.enable(WARM);
  return () => {
    hidden.forEach((object) => (object.visible = false));
    node.frustumCulled = frustumCulled;
    node.layers.disable(WARM);
  };
};

/**
 * Gets objects ready to draw before anyone sees them. Left alone, a browser compiles each shader when it
 * is first used and stops the page until it is done. On a first visit that adds up to many seconds.
 */
export const createWarmUp = (renderer: WebGLRenderer, scene: Scene, post: Post | null) => {
  const camera = new PerspectiveCamera();
  camera.layers.set(WARM);
  /** Same format as the textures behind the floor reflection and the scoreboard picture. */
  const texture = post && new WebGLRenderTarget(1, 1, { type: HalfFloatType });
  const depthMaterials: Material[] = [];
  let disposed = false;

  /** Stands in for an object in the shadow pass, whose materials three keeps to itself. */
  const shadowOf = (caster: Mesh) => {
    const shadow = caster.clone(false);
    const material = caster.customDepthMaterial ?? new MeshDepthMaterial();
    material.side = SHADOW_SIDE[(caster.material as Material).side];
    if (material !== caster.customDepthMaterial) depthMaterials.push(material);
    shadow.material = material;
    return shadow;
  };

  /** Compiles in the background. Many of these can run side by side. */
  const compile = async (mesh: Mesh) => {
    // The same material needs another shader for the canvas than for a texture, because tone mapping
    // moves to the last pass. Three picks by the target that is set right now.
    renderer.setRenderTarget(post?.target ?? null);
    const compiling = [renderer.compileAsync(mesh, camera, scene)];
    if (mesh.castShadow) compiling.push(renderer.compileAsync(shadowOf(mesh), camera, scene));
    renderer.setRenderTarget(null);
    await Promise.all(compiling);
  };

  /** The graphics chip finishes a shader at its first draw, separately for each kind of target. */
  const draw = (mesh: Mesh) => {
    const restore = reveal(mesh);
    const { shadowMap } = renderer;
    shadowMap.autoUpdate = mesh.castShadow;
    renderer.setRenderTarget(post?.target ?? null);
    renderer.render(scene, camera);
    if (texture && (mesh.layers.isEnabled(LAYER.REFLECT) || mesh.layers.isEnabled(LAYER.FEED))) {
      shadowMap.autoUpdate = false;
      renderer.setRenderTarget(texture);
      renderer.render(scene, camera);
    }
    renderer.setRenderTarget(null);
    shadowMap.autoUpdate = true;
    restore();
  };

  /** The passes that follow the scene have shaders of their own. */
  const passes = new Group();
  post?.materials.forEach((material) => passes.add(new Mesh(undefined, material)));
  const passesReady = renderer.compileAsync(passes, camera);

  return {
    /** `object` must already be in the scene. */
    async warmUp(object: Object3D) {
      // One of each kind is enough: the stands alone are 60 meshes with the same shader.
      const kinds = new Map<string, Mesh>();
      object.traverse((node) => {
        const mesh = node as Mesh;
        const kind = `${(mesh.material as Material)?.uuid} ${mesh.layers.mask} ${mesh.castShadow}`;
        if (mesh.isMesh || (node as Points).isPoints) kinds.set(kind, mesh);
      });
      const warm = async (mesh: Mesh) => {
        await compile(mesh);
        await breathe();
        if (!disposed) draw(mesh);
      };
      await Promise.all([passesReady, ...[...kinds.values()].map(warm)]);
    },
    dispose() {
      disposed = true;
      texture?.dispose();
      // Three drops a shader with its last material, so the stand-ins live as long as the stage.
      depthMaterials.forEach((material) => material.dispose());
    },
  };
};
