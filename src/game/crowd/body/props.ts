import { layForward, MeshBuilder, type Ring } from "@/game/crowd/body/meshBuilder";
import { BONE, PART, PROP } from "@/game/crowd/rig";

/** Hand-shaped foam with one finger up, continuing the line of the forearm. */
const FOAM_FINGER: Ring[] = [
  { y: 0.2, rx: 0.045, rz: 0.075 },
  { y: 0.23, rx: 0.06, rz: 0.11 },
  { y: 0.36, rx: 0.065, rz: 0.15 },
  { y: 0.48, rx: 0.062, rz: 0.15 },
  { y: 0.53, rx: 0.05, rz: 0.125, cz: -0.02 },
  { y: 0.545, rx: 0.046, rz: 0.05, cz: -0.085 },
  { y: 0.76, rx: 0.044, rz: 0.045, cz: -0.085 },
  { y: 0.8, rx: 0.015, rz: 0.017, cz: -0.085 },
];

const CUP: Ring[] = [
  { y: -0.075, rx: 0.01, rz: 0.01 },
  { y: -0.07, rx: 0.031, rz: 0.031 },
  { y: 0.075, rx: 0.042, rz: 0.042 },
  { y: 0.085, rx: 0.044, rz: 0.044 },
  { y: 0.09, rx: 0.008, rz: 0.008 },
];

const LENS: Ring[] = [
  { y: 0.035, rx: 0.036, rz: 0.036 },
  { y: 0.155, rx: 0.038, rz: 0.038 },
  { y: 0.175, rx: 0.052, rz: 0.052 },
  { y: 0.305, rx: 0.056, rz: 0.056 },
  { y: 0.285, rx: 0.044, rz: 0.044, ao: 0.2 },
  { y: 0.285, rx: 0.004, rz: 0.004, ao: 0.2 },
].map((ring) => ({ ...ring, cx: -0.055, cz: 0.015 }));

const solid = (part: number) => ({ front: part, back: part, sides: part });

type HeldProp = Exclude<(typeof PROP)[keyof typeof PROP], typeof PROP.none>;

const BUILDERS: Record<HeldProp, (builder: MeshBuilder) => void> = {
  [PROP.towel]: (builder) => builder.sheet(7, 1, BONE.cloth, PART.plain),
  [PROP.foam]: (builder) =>
    builder.loft(FOAM_FINGER, { bone: BONE.forearm, part: PART.plain, segments: 8, power: 2.6 }),
  [PROP.phone]: (builder) =>
    builder.box([0, 0.03, -0.012], [0.075, 0.155, 0.011], BONE.held, {
      front: PART.trim,
      back: PART.screen,
      sides: PART.trim,
    }),
  [PROP.cup]: (builder) => builder.loft(CUP, { bone: BONE.held, part: PART.plain, segments: 8 }),
  [PROP.sign]: (builder) =>
    builder.box([0, 0.12, -0.02], [0.72, 0.36, 0.012], BONE.sign, {
      front: PART.poster,
      back: PART.plain,
      sides: PART.plain,
    }),
  [PROP.camera]: (builder) => {
    builder.box([-0.055, 0.02, 0], [0.14, 0.1, 0.075], BONE.held, solid(PART.plain));
    builder.box([-0.055, 0.085, 0.005], [0.055, 0.035, 0.05], BONE.held, solid(PART.plain));
    builder.loft(LENS, { bone: BONE.held, part: PART.plain, segments: 12, orient: layForward });
  },
};

export const HELD_PROPS = [PROP.towel, PROP.foam, PROP.phone, PROP.cup, PROP.sign, PROP.camera] as const;

export const buildPropGeometry = (prop: HeldProp) => {
  const builder = new MeshBuilder();
  BUILDERS[prop](builder);
  return builder.build();
};
