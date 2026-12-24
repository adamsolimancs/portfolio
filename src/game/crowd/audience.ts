import { type BufferGeometry, Group, type Material, type Vector3 } from "three";

import { LAYER } from "@/game/core/constants";
import type { Quality } from "@/game/core/quality";
import { buildPersonGeometry, DETAIL } from "@/game/crowd/body/person";
import { buildPropGeometry, HELD_PROPS } from "@/game/crowd/body/props";
import { createChunk, type Chunk, type Level } from "@/game/crowd/chunk";
import type { CrowdMaterials } from "@/game/crowd/materials";
import { asProp, type Person, type Spectator } from "@/game/crowd/people";

/** Camera distance in meters up to which people get the full and the middle level of detail. */
type Range = readonly [full: number, middle: number];

const DETAIL_RANGE: Record<Quality["tier"], { floor: Range; front: Range; stands: Range }> = {
  high: { floor: [10, 19], front: [10, 19], stands: [0, 5] },
  medium: { floor: [6.5, 15], front: [6.5, 15], stands: [0, 4] },
  low: { floor: [0, 12], front: [0, 6], stands: [0, 0] },
};

/** The closest rows get their own chunks, so that few people need the full level of detail. */
const FRONT_ROWS = 5;

const isFrontRow = ({ seat }: Spectator) => seat.tier === "lower" && seat.row < FRONT_ROWS;
/** Blocks of the upper bowl are small and far away, so two of them share a chunk. */
const blockOf = ({ seat }: Spectator) =>
  seat.tier === "lower" ? `lower ${seat.block}` : `upper ${Math.floor(seat.block / 2)}`;
const floorAreaOf = ({ x, z }: Person) => (Math.abs(z) > 15 ? `end ${z > 0}` : `side ${x > 0} ${Math.round(z / 9)}`);

const groupBy = <T>(items: T[], key: (item: T) => string) => {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const name = key(item);
    const group = groups.get(name);
    if (group) group.push(item);
    else groups.set(name, [item]);
  }
  return [...groups.values()];
};

/** Every person and everything they hold, in chunks the renderer can cull. */
export const createAudience = (
  quality: Quality,
  materials: CrowdMaterials,
  spectators: Spectator[],
  floor: Person[],
) => {
  const object = new Group();
  const chunks: Chunk[] = [];

  const add = (people: Person[], levels: Level[], material: Material) => {
    const chunk = createChunk(people, levels, material);
    chunk.mesh.receiveShadow = material === materials.floor;
    chunks.push(chunk);
    object.add(chunk.mesh);
    return chunk;
  };

  const full = buildPersonGeometry(DETAIL.full);
  const middle = buildPersonGeometry(DETAIL.middle);
  const far = buildPersonGeometry(DETAIL.far);
  const tiny = buildPersonGeometry(DETAIL.tiny);
  const always = (shape: BufferGeometry): Level[] => [{ shape, within: Infinity }];
  const levels = ([fullRange, middleRange]: Range, simplest: BufferGeometry): Level[] => [
    ...(fullRange > 0 ? [{ shape: full, within: fullRange }] : []),
    ...(middleRange > 0 ? [{ shape: middle, within: middleRange }] : []),
    ...always(simplest),
  ];

  const range = DETAIL_RANGE[quality.tier];
  const low = quality.tier === "low";
  const inBowl = low ? tiny : far;
  const front = spectators.filter(isFrontRow);
  const behind = spectators.filter((person) => !isFrontRow(person));
  for (const people of groupBy(front, blockOf)) add(people, levels(range.front, inBowl), materials.bowl);
  for (const people of groupBy(behind, blockOf)) add(people, levels(range.stands, inBowl), materials.bowl);

  for (const people of groupBy(floor, floorAreaOf)) {
    add(people, levels(range.floor, far), materials.floor);

    // Shadows and the scoreboard camera do not need full detail, so a simpler copy stands in for
    // these people there. It draws nothing in the main view.
    const { mesh, size } = add(people, always(low ? far : middle), materials.floor);
    mesh.castShadow = true;
    mesh.customDepthMaterial = materials.depth;
    mesh.layers.enable(LAYER.FEED);
    mesh.onBeforeShadow = () => {
      mesh.geometry.instanceCount = size;
    };
    mesh.onBeforeRender = (_renderer, _scene, camera) => {
      mesh.geometry.instanceCount = camera.layers.isEnabled(LAYER.MAIN) ? 0 : size;
    };
  }

  // Few enough of each that one draw for the whole building is cheaper than culling.
  const props = HELD_PROPS.map((prop) => {
    const shape = buildPropGeometry(prop);
    const holders = (people: Person[]) => people.filter((person) => person.prop === prop).map(asProp);
    const inStands = holders(spectators);
    const onFloor = holders(floor);
    if (inStands.length) add(inStands, always(shape), materials.bowl);
    if (onFloor.length) add(onFloor, always(shape), materials.floor).mesh.layers.enable(LAYER.FEED);
    return shape;
  });

  return {
    object,
    chooseDetail(eye: Vector3) {
      for (const chunk of chunks) chunk.chooseDetail(eye);
    },
    dispose() {
      chunks.forEach((chunk) => chunk.dispose());
      [full, middle, far, tiny, ...props].forEach((shape) => shape.dispose());
    },
  };
};
