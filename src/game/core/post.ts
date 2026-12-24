import {
  AdditiveBlending,
  HalfFloatType,
  LinearFilter,
  NoBlending,
  RawShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  type Camera,
  type Material,
  type Scene,
  type WebGLRenderer,
} from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

/** Bloom levels, each half the size of the one before. The first is a quarter of the screen. */
const LEVELS = 5;
const STRENGTH = 0.15;

const VERTEX = `
  precision highp float;
  attribute vec3 position;
  attribute vec2 uv;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

/** Keeps only light brighter than white. The cap stops one hot pixel from flickering across the screen. */
const BRIGHT = `
  precision highp float;
  uniform sampler2D source;
  uniform vec2 texel;
  varying vec2 vUv;
  vec3 glow(vec2 offset) {
    vec3 color = min(texture2D(source, vUv + offset * texel).rgb, vec3(24.0));
    float level = max(color.r, max(color.g, color.b));
    return color * smoothstep(0.85, 1.35, level) / (1.0 + level * 0.08);
  }
  void main() {
    vec3 sum = glow(vec2(-1.0, -1.0)) + glow(vec2(1.0, -1.0)) + glow(vec2(-1.0, 1.0)) + glow(vec2(1.0, 1.0));
    gl_FragColor = vec4(sum * 0.25, 1.0);
  }`;

const SHRINK = `
  precision highp float;
  uniform sampler2D source;
  uniform vec2 texel;
  varying vec2 vUv;
  void main() {
    vec3 sum = texture2D(source, vUv).rgb * 4.0;
    sum += texture2D(source, vUv + texel * vec2(-1.0, -1.0)).rgb;
    sum += texture2D(source, vUv + texel * vec2(1.0, -1.0)).rgb;
    sum += texture2D(source, vUv + texel * vec2(-1.0, 1.0)).rgb;
    sum += texture2D(source, vUv + texel * vec2(1.0, 1.0)).rgb;
    gl_FragColor = vec4(sum / 8.0, 1.0);
  }`;

const GROW = `
  precision highp float;
  uniform sampler2D source;
  uniform vec2 texel;
  varying vec2 vUv;
  void main() {
    vec3 sum = texture2D(source, vUv + texel * vec2(-1.0, 0.0)).rgb;
    sum += texture2D(source, vUv + texel * vec2(1.0, 0.0)).rgb;
    sum += texture2D(source, vUv + texel * vec2(0.0, -1.0)).rgb;
    sum += texture2D(source, vUv + texel * vec2(0.0, 1.0)).rgb;
    sum *= 2.0;
    sum += texture2D(source, vUv + texel * vec2(-0.5, -0.5)).rgb;
    sum += texture2D(source, vUv + texel * vec2(0.5, -0.5)).rgb;
    sum += texture2D(source, vUv + texel * vec2(-0.5, 0.5)).rgb;
    sum += texture2D(source, vUv + texel * vec2(0.5, 0.5)).rgb;
    gl_FragColor = vec4(sum / 12.0, 1.0);
  }`;

/** Tone mapping, darker corners like a broadcast lens, and dither so dark gradients do not band. */
const FINISH = `
  precision highp float;
  uniform sampler2D source;
  uniform sampler2D bloom;
  uniform float strength;
  varying vec2 vUv;
  #include <tonemapping_pars_fragment>
  #include <colorspace_pars_fragment>
  float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  void main() {
    vec3 color = texture2D(source, vUv).rgb + texture2D(bloom, vUv).rgb * strength;
    color = sRGBTransferOETF(vec4(ACESFilmicToneMapping(color), 1.0)).rgb;
    vec2 centered = vUv - 0.5;
    color *= 1.0 - smoothstep(0.18, 0.95, dot(centered, centered) * 2.0) * 0.38;
    color += (noise(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(color, 1.0);
  }`;

const createMaterial = (fragmentShader: string, extra: Record<string, { value: unknown }> = {}) =>
  new RawShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader,
    uniforms: { source: { value: null }, texel: { value: new Vector2() }, ...extra },
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
  });

export type Post = {
  /** What the scene is drawn into. */
  target: WebGLRenderTarget;
  materials: readonly Material[];
  render: (scene: Scene, camera: Camera) => void;
  setSize: (width: number, height: number) => void;
  dispose: () => void;
};

/**
 * Draws the scene once with multisampling, then works on small textures. Three's EffectComposer does
 * every pass at full size into multisampled buffers, which cost more than the whole arena.
 */
export const createPost = (renderer: WebGLRenderer, samples: number): Post => {
  const sceneTarget = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples });
  const levels = Array.from(
    { length: LEVELS },
    () => new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: LinearFilter, depthBuffer: false }),
  );
  const bright = createMaterial(BRIGHT);
  const shrink = createMaterial(SHRINK);
  const grow = createMaterial(GROW);
  grow.blending = AdditiveBlending;
  grow.transparent = true;
  const finish = createMaterial(FINISH, {
    bloom: { value: levels[0].texture },
    strength: { value: STRENGTH },
    toneMappingExposure: { value: 1 },
  });
  const materials = [bright, shrink, grow, finish];
  const quad = new FullScreenQuad();

  const draw = (material: RawShaderMaterial, source: WebGLRenderTarget, target: WebGLRenderTarget | null) => {
    material.uniforms.source.value = source.texture;
    material.uniforms.texel.value.set(1 / source.width, 1 / source.height);
    quad.material = material;
    renderer.setRenderTarget(target);
    quad.render(renderer);
  };

  return {
    target: sceneTarget,
    materials,
    render(scene, camera) {
      renderer.setRenderTarget(sceneTarget);
      renderer.render(scene, camera);

      const { autoClear } = renderer;
      renderer.autoClear = false;
      draw(bright, sceneTarget, levels[0]);
      for (let i = 1; i < LEVELS; i++) draw(shrink, levels[i - 1], levels[i]);
      for (let i = LEVELS - 1; i > 0; i--) draw(grow, levels[i], levels[i - 1]);
      finish.uniforms.toneMappingExposure.value = renderer.toneMappingExposure;
      draw(finish, sceneTarget, null);
      renderer.autoClear = autoClear;
    },
    setSize(width, height) {
      sceneTarget.setSize(width, height);
      levels.forEach((level, i) => {
        const divisor = 4 * 2 ** i;
        level.setSize(Math.max(1, Math.round(width / divisor)), Math.max(1, Math.round(height / divisor)));
      });
    },
    dispose() {
      sceneTarget.dispose();
      levels.forEach((level) => level.dispose());
      materials.forEach((material) => material.dispose());
      quad.dispose();
    },
  };
};
