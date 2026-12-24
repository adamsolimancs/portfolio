import {
  ACESFilmicToneMapping,
  Color,
  type Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector2,
  WebGLRenderer,
} from "three";

import { createEnvironment, createLights } from "@/game/core/lighting";
import { createPost } from "@/game/core/post";
import type { Quality } from "@/game/core/quality";
import { createWarmUp } from "@/game/core/warmUp";

export type Stage = {
  scene: Scene;
  camera: PerspectiveCamera;
  renderer: WebGLRenderer;
  /** Settles once an object in the scene can be drawn without a hitch. */
  warmUp: (object: Object3D) => Promise<void>;
  render: () => void;
  resize: (width: number, height: number) => void;
  setPixelRatio: (ratio: number) => void;
  dispose: () => void;
};

/** Renderer, camera, lights, reflections and post-processing. Everything on screen goes through here. */
export const createStage = (canvas: HTMLCanvasElement, quality: Quality): Stage => {
  const renderer = new WebGLRenderer({
    canvas,
    // With post-processing the scene is drawn off screen, so the canvas itself can stay plain.
    antialias: !quality.bloom,
    depth: !quality.bloom,
    powerPreference: "high-performance",
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  // Several renders make up one frame. The engine resets the counters itself.
  renderer.info.autoReset = false;

  const scene = new Scene();
  scene.background = new Color(0x05070d);
  const environment = createEnvironment(renderer);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.55;
  const lights = createLights(quality);
  scene.add(lights);

  const camera = new PerspectiveCamera(50, 1, 0.1, 160);

  const post = quality.bloom ? createPost(renderer, quality.samples) : null;
  const { warmUp, dispose: disposeWarmUp } = createWarmUp(renderer, scene, post);

  const size = new Vector2(1, 1);
  const pixels = new Vector2();
  const apply = () => {
    renderer.setSize(size.x, size.y, false);
    renderer.getDrawingBufferSize(pixels);
    post?.setSize(pixels.x, pixels.y);
    camera.aspect = size.x / size.y;
    camera.updateProjectionMatrix();
  };
  const setPixelRatio = (ratio: number) => {
    renderer.setPixelRatio(ratio);
    apply();
  };
  setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.pixelRatio));

  return {
    scene,
    camera,
    renderer,
    warmUp,
    render() {
      if (post) post.render(scene, camera);
      else renderer.render(scene, camera);
    },
    resize(width, height) {
      size.set(Math.max(1, width), Math.max(1, height));
      apply();
    },
    setPixelRatio,
    dispose() {
      disposeWarmUp();
      post?.dispose();
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
};
