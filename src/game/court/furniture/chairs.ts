import { Color, Group, InstancedMesh, MeshStandardMaterial, Object3D } from "three";

import { COLOR } from "@/game/core/constants";
import { buildFloorSeats, type FloorRole } from "@/game/core/seating";
import { createBin } from "@/game/court/bin";
import { box, merge, pad, tube } from "@/game/court/geometry";

const FRAME = 0x5a5d64;
/** Pads are white here and take the color of each instance. */
const CLOTH = 0xffffff;

const SEAT = { height: 0.45, width: 0.46, depth: 0.42 } as const;

/** Padded folding chair with crossed legs. It faces −z, like a person with heading 0. */
const createPads = () =>
  merge([
    pad([SEAT.width, 0.065, SEAT.depth], [0, SEAT.height - 0.01, 0], CLOTH, 0.028, 1),
    pad([SEAT.width, 0.36, 0.055], [0, 0.76, 0.235], CLOTH, 0.025, 1),
  ]);

const createFrame = () => {
  const parts = [];
  for (const side of [-1, 1]) {
    const x = side * (SEAT.width / 2 + 0.008);
    parts.push(
      tube([x, 0, -0.2], [x, 0.93, 0.27], 0.011, FRAME, 5),
      tube([x, 0, 0.24], [x, SEAT.height - 0.02, -0.17], 0.011, FRAME, 5),
    );
  }
  parts.push(
    box([SEAT.width, 0.016, 0.016], [0, 0.11, -0.145], FRAME),
    box([SEAT.width, 0.016, 0.016], [0, 0.11, 0.14], FRAME),
  );
  return merge(parts);
};

const COLORS: Partial<Record<FloorRole, number>> = {
  courtside: 0x15181f,
  bench: COLOR.blue,
  scorer: 0x15181f,
};

/** Every chair on the floor, as two instanced meshes. Photographers sit on the floor itself. */
export const createChairs = () => {
  const bin = createBin();
  const seats = buildFloorSeats().filter((seat) => COLORS[seat.role] !== undefined);
  const padMesh = new InstancedMesh(
    bin.add(createPads()),
    bin.add(new MeshStandardMaterial({ vertexColors: true, roughness: 0.58 })),
    seats.length,
  );
  const frameMesh = new InstancedMesh(
    bin.add(createFrame()),
    bin.add(new MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.4 })),
    seats.length,
  );
  const placer = new Object3D();
  const color = new Color();
  seats.forEach((seat, i) => {
    placer.position.set(seat.x, 0, seat.z);
    placer.rotation.y = seat.heading;
    placer.updateMatrix();
    padMesh.setMatrixAt(i, placer.matrix);
    frameMesh.setMatrixAt(i, placer.matrix);
    padMesh.setColorAt(i, color.set(COLORS[seat.role]!));
  });
  padMesh.castShadow = true;
  padMesh.receiveShadow = true;

  const object = new Group();
  object.name = "chairs";
  object.add(padMesh, frameMesh);
  return {
    object,
    dispose() {
      padMesh.dispose();
      frameMesh.dispose();
      bin.dispose();
    },
  };
};
