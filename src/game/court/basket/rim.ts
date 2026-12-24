import { CylinderGeometry, ExtrudeGeometry, Shape, TorusGeometry } from "three";

import { HOOP } from "@/game/core/constants";
import { box, merge, paint, pad, tube, type Triple } from "@/game/court/geometry";
import { HOOKS } from "@/game/court/basket/netSimulation";

const ORANGE = 0xff6f1a;
const STEEL = 0x8d9096;

/** Distance from the glass to the center of the ring. */
export const REACH = HOOP.boardZ - HOOP.rimZ;

/** The part of the rim that is bolted to the glass: plate, breakaway box and its springs. */
export const createRimMount = () => {
  const parts = [
    pad([0.2, 0.17, 0.014], [0, -0.035, 0.007], ORANGE, 0.005, 1),
    pad([0.13, 0.085, 0.1], [0, -0.056, 0.062], ORANGE, 0.012),
    box([0.1, 0.012, 0.05], [0, -0.164, 0.055], STEEL),
  ];
  for (const side of [-1, 1]) {
    parts.push(paint(new CylinderGeometry(0.013, 0.013, 0.07, 10).translate(side * 0.035, -0.126, 0.055), STEEL));
    for (const y of [0.032, -0.1]) {
      parts.push(paint(new CylinderGeometry(0.008, 0.008, 0.006, 6).rotateX(Math.PI / 2).translate(side * 0.083, y, 0.016), STEEL));
    }
  }
  return parts;
};

/**
 * Ring, its plate and the net hooks as one mesh. The origin is on the glass at rim height, where the
 * hinge is, so turning the mesh about x bends the rim like the real spring does.
 */
export const createRimGeometry = (detailed: boolean) => {
  const ring = HOOP.rimRadius + HOOP.rimTube;
  const center: Triple = [0, 0, REACH];
  const parts = [
    paint(
      new TorusGeometry(ring, HOOP.rimTube, detailed ? 12 : 8, detailed ? 72 : 40).rotateX(Math.PI / 2).translate(...center),
      ORANGE,
    ),
  ];

  // Flat plate from the glass to the back of the ring, cut to follow its curve.
  const spread = 0.62;
  const plate = new Shape();
  plate.moveTo(-0.085, 0.012);
  plate.lineTo(0.085, 0.012);
  plate.lineTo(Math.sin(spread) * ring, REACH - Math.cos(spread) * ring);
  plate.absarc(0, REACH, ring, spread - Math.PI / 2, -spread - Math.PI / 2, true);
  plate.closePath();
  parts.push(
    paint(
      new ExtrudeGeometry(plate, { depth: 0.007, bevelEnabled: false, curveSegments: 16 }).rotateX(Math.PI / 2).translate(0, 0.0035, 0),
      ORANGE,
    ),
  );

  // Braces under the ring.
  for (const side of [-1, 1]) {
    parts.push(
      tube([side * 0.05, -0.085, 0.07], [side * Math.sin(1.05) * ring, -0.004, REACH - Math.cos(1.05) * ring], 0.0065, ORANGE, 8),
    );
  }

  for (let i = 0; i < HOOKS; i++) {
    const angle = (i / HOOKS) * Math.PI * 2;
    parts.push(
      paint(
        new TorusGeometry(0.0085, 0.0024, 5, 8, Math.PI)
          .rotateZ(Math.PI)
          .rotateY(angle + Math.PI / 2)
          .translate(Math.sin(angle) * (ring - 0.006), -HOOP.rimTube * 0.7, REACH + Math.cos(angle) * (ring - 0.006)),
        ORANGE,
      ),
    );
  }
  return merge(parts);
};
