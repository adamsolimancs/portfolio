import {
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  Material,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RedFormat,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  type Object3D,
  type Skeleton,
  type SkinnedMesh,
  type Texture,
} from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

import { LAYER } from "@/game/core/constants";
import type { Quality } from "@/game/core/quality";
import { createRandom } from "@/game/core/random";
import { PLAYER_FILES } from "@/game/download";
import type { GaitTables } from "@/game/player/gait";
import { createShoeTexture } from "@/game/player/shoeTexture";
import { createUniformTextures } from "@/game/player/uniform";

export type PlayerModel = {
  scene: Object3D;
  skeleton: Skeleton;
  gait: GaitTables;
  /** Rest position of each fingertip and eye. */
  tips: Record<string, number[]>;
  dispose: () => void;
};

/** Strands for the hair shells: each layer keeps only the brighter part of this noise. */
const createStrands = () => {
  const size = 128;
  const random = createRandom(7);
  const data = new Uint8Array(size * size);
  for (let i = 0; i < 620; i++) {
    const [cx, cy, r] = [random() * size, random() * size, 2.4 + random() * 2];
    const peak = 150 + random() * 105;
    for (let y = -5; y <= 5; y++) {
      for (let x = -5; x <= 5; x++) {
        const at = ((Math.floor(cy) + y + size) % size) * size + ((Math.floor(cx) + x + size) % size);
        data[at] = Math.max(data[at], peak * Math.max(0, 1 - Math.hypot(x, y) / (r * 1.35)));
      }
    }
  }
  // alphaMap reads the green channel, so spread the value over all of them.
  const rgba = new Uint8Array(size * size * 4);
  data.forEach((value, i) => rgba.fill(value, i * 4, i * 4 + 4));
  const texture = new DataTexture(rgba, size, size);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.repeat.setScalar(5);
  texture.needsUpdate = true;
  return texture;
};

/** Light bleeds a little past the shadow edge on skin, and it warms up as it does. */
const softenSkin = (material: MeshStandardMaterial) => {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <lights_physical_pars_fragment>",
      `#include <lights_physical_pars_fragment>
      void RE_Direct_Skin(const in IncidentLight light, const in vec3 position, const in vec3 normal, const in vec3 viewDir, const in vec3 clearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflected) {
        RE_Direct_Physical(light, position, normal, viewDir, clearcoatNormal, material, reflected);
        float facing = dot(normal, light.direction);
        vec3 wrapped = max(vec3(0.0), (vec3(facing) + vec3(0.42, 0.16, 0.1)) / vec3(1.42, 1.16, 1.1)) - max(0.0, facing);
        reflected.directDiffuse += max(vec3(0.0), wrapped) * light.color * BRDF_Lambert(material.diffuseColor) * 0.8;
      }
      #undef RE_Direct
      #define RE_Direct RE_Direct_Skin`,
    );
  };
};

export const loadPlayerModel = async (quality: Quality, anisotropy: number): Promise<PlayerModel> => {
  const textures = new TextureLoader();
  const image = async (file: string): Promise<Texture> => {
    const texture = await textures.loadAsync(file);
    texture.flipY = false;
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = anisotropy;
    return texture;
  };
  // `scripts/compress-model.mjs` packs the model.
  const models = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [gltf, skinMap, eyeMap] = await Promise.all([
    models.loadAsync(PLAYER_FILES.model),
    image(PLAYER_FILES.skin),
    image(PLAYER_FILES.eye),
  ]);

  const low = quality.tier === "low";
  const uniform = createUniformTextures(quality.tier === "high" ? 2048 : 1024, anisotropy);
  const shoeMap = createShoeTexture();
  const strands = createStrands();

  const skin = low
    ? new MeshStandardMaterial({ map: skinMap, roughness: 0.56 })
    : new MeshPhysicalMaterial({ map: skinMap, roughness: 0.52, specularIntensity: 0.75, sheen: 0.35, sheenRoughness: 0.5, sheenColor: 0xffc9a0 });
  softenSkin(skin);
  const materials: Record<string, Material> = {
    skin,
    eyes: new MeshStandardMaterial({ map: eyeMap, roughness: 0.12 }),
    kit: new MeshStandardMaterial({ map: uniform.map, normalMap: uniform.weave, normalScale: new Vector2(0.35, 0.35), roughness: 0.82, side: DoubleSide }),
    shoes: new MeshStandardMaterial({ map: shoeMap, roughness: 0.48 }),
    hair: new MeshStandardMaterial({ color: 0x1a1411, vertexColors: true, alphaMap: strands, alphaTest: 0.24, roughness: 0.75 }),
  };

  let skeleton: Skeleton | null = null;
  const casters = new Set(["skin", "kit", "shoes"]);
  gltf.scene.traverse((node) => {
    const mesh = node as SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    (mesh.material as Material).dispose();
    mesh.material = materials[mesh.name];
    // He is on screen all game long, and his bounds would have to be recomputed for every pose.
    mesh.frustumCulled = false;
    mesh.castShadow = casters.has(mesh.name);
    mesh.receiveShadow = true;
    mesh.layers.enable(LAYER.FEED);
    if (mesh.castShadow) mesh.layers.enable(LAYER.REFLECT);
    skeleton = mesh.skeleton;
  });
  if (!skeleton) throw new Error("The player model has no skeleton");

  const { gait, tips } = gltf.scene.userData as { gait: GaitTables; tips: Record<string, number[]> };
  return {
    scene: gltf.scene,
    skeleton,
    gait,
    tips,
    dispose() {
      gltf.scene.traverse((node) => (node as SkinnedMesh).geometry?.dispose());
      skeleton?.dispose();
      Object.values(materials).forEach((material) => material.dispose());
      [skinMap, eyeMap, shoeMap, strands].forEach((texture) => texture.dispose());
      uniform.dispose();
    },
  };
};
