import {
  type Camera,
  DepthTexture,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  PerspectiveCamera,
  Color,
  type Scene,
  UnsignedIntType,
  Vector2,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three";

import { LAYER } from "@/game/core/constants";

/** Mirrors world space in the floor, y = 0. */
const MIRROR = new Matrix4().makeScale(1, -1, 1);
/** Undoes the handedness flip of MIRROR, so triangles keep facing the right way. */
const FLIP_X = new Matrix4().makeScale(-1, 1, 1);

/**
 * Renders the few objects on LAYER.REFLECT as seen from below the floor. The alpha channel says
 * where something was drawn. Everywhere else the floor falls back to the environment map.
 */
export const createReflection = (share: number) => {
  const target = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    generateMipmaps: true,
    magFilter: LinearFilter,
    minFilter: LinearMipmapLinearFilter,
    depthTexture: new DepthTexture(1, 1, UnsignedIntType),
  });
  const mirrored = new PerspectiveCamera();
  mirrored.matrixAutoUpdate = false;
  mirrored.layers.set(LAYER.REFLECT);

  /** World position to clip space of the mirrored camera. */
  const matrix = new Matrix4();
  const size = new Vector2();
  const clearColor = new Color();

  return {
    target,
    matrix,
    camera: mirrored,
    render(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
      renderer.getDrawingBufferSize(size);
      const width = Math.max(1, Math.round(size.x * share));
      const height = Math.max(1, Math.round(size.y * share));
      if (target.width !== width || target.height !== height) target.setSize(width, height);

      const lens = camera as PerspectiveCamera;
      mirrored.near = lens.near;
      mirrored.far = lens.far;
      mirrored.matrix.copy(camera.matrixWorld).premultiply(MIRROR).multiply(FLIP_X);
      mirrored.updateMatrixWorld(true);
      mirrored.projectionMatrix.copy(camera.projectionMatrix);
      // The image is flipped left to right, so an off-center lens must be flipped too.
      mirrored.projectionMatrix.elements[8] *= -1;
      mirrored.projectionMatrixInverse.copy(mirrored.projectionMatrix).invert();
      matrix.multiplyMatrices(mirrored.projectionMatrix, mirrored.matrixWorldInverse);

      const previousTarget = renderer.getRenderTarget();
      const previousAlpha = renderer.getClearAlpha();
      const previousBackground = scene.background;
      const shadowsUpdate = renderer.shadowMap.autoUpdate;
      renderer.getClearColor(clearColor);

      scene.background = null;
      renderer.shadowMap.autoUpdate = false;
      renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(target);
      renderer.state.buffers.depth.setMask(true);
      if (!renderer.autoClear) renderer.clear();
      renderer.render(scene, mirrored);

      renderer.setRenderTarget(previousTarget);
      renderer.setClearColor(clearColor, previousAlpha);
      renderer.shadowMap.autoUpdate = shadowsUpdate;
      scene.background = previousBackground;
    },
    dispose() {
      target.depthTexture?.dispose();
      target.dispose();
    },
  };
};

export type Reflection = ReturnType<typeof createReflection>;
