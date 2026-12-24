import {
  AdditiveBlending,
  Color,
  DoubleSide,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  Vector3,
} from "three";

import { HOOP, LAYER } from "@/game/core/constants";
import type { GameContext } from "@/game/core/types";
import { withBounce } from "@/game/court/basket/bounce";
import {
  CLOCK,
  createBoardGeometry,
  createGlassEdgeGeometry,
  createGlassGeometry,
  createLedGeometry,
  createMarksGeometry,
} from "@/game/court/basket/board";
import { type ClockFace, createClockFace } from "@/game/court/basket/clockFace";
import { createNetMesh } from "@/game/court/basket/netMesh";
import { createNetSimulation, HOOKS } from "@/game/court/basket/netSimulation";
import { createRimGeometry, REACH } from "@/game/court/basket/rim";
import { createSigns } from "@/game/court/basket/signs";
import { createSpring } from "@/game/court/basket/spring";
import { createStanchionGeometry } from "@/game/court/basket/stanchion";
import { type Bin, createBin } from "@/game/court/bin";
import { merge, paint } from "@/game/court/geometry";

const createKit = (ctx: GameContext, bin: Bin, clock: ClockFace) => ({
  solid: bin.add(withBounce(new MeshStandardMaterial({ vertexColors: true, roughness: 0.52 }))),
  rimPaint: bin.add(withBounce(new MeshStandardMaterial({ vertexColors: true, roughness: 0.34 }))),
  marksPaint: bin.add(
    withBounce(new MeshStandardMaterial({ color: 0xf7f7f5, roughness: 0.6, side: DoubleSide })),
  ),
  // Black and additive: the glass adds only what it reflects.
  glass: bin.add(
    new MeshStandardMaterial({ color: 0x000000, roughness: 0.06, envMapIntensity: 3, blending: AdditiveBlending, transparent: true, depthWrite: false }),
  ),
  glassEdge: bin.add(
    new MeshStandardMaterial({ color: 0x9fd9c6, roughness: 0.15, emissive: 0x4f8f80, emissiveIntensity: 0.25, transparent: true, opacity: 0.8 }),
  ),
  clockFace: bin.add(new MeshBasicMaterial({ map: clock.texture, color: new Color(1.7, 1.7, 1.7) })),
  signs: bin.add(createSigns()),
  geometry: {
    stanchion: bin.add(createStanchionGeometry()),
    board: bin.add(createBoardGeometry()),
    marks: bin.add(createMarksGeometry()),
    glass: bin.add(createGlassGeometry()),
    glassEdge: bin.add(createGlassEdgeGeometry()),
    led: bin.add(createLedGeometry()),
    rim: bin.add(createRimGeometry(ctx.quality.tier !== "low")),
    clock: bin.add(createClockPanels()),
  },
});

/** The digits on the front and back of the case. */
const createClockPanels = () => {
  const { width, height, depth, y, z } = CLOCK;
  const face = () => paint(new PlaneGeometry(width, height), 0xffffff);
  return merge([
    face().translate(0, y, z + depth / 2 + 0.001),
    face().rotateY(Math.PI).translate(0, y, z - depth / 2 - 0.001),
  ]);
};

type Kit = ReturnType<typeof createKit>;

const LED_OFF = new Color(0x1c0706);
const LED_ON = new Color(0xff0a04).multiplyScalar(2.4);

/** One hoop with its support, moving parts and net. `end` is −1 for the basket at −Z, 1 for +Z. */
const createBasket = (ctx: GameContext, kit: Kit, end: 1 | -1) => {
  const bin = createBin();
  const object = new Group();
  object.name = end < 0 ? "basket" : "far basket";
  object.position.z = end * HOOP.boardZ;
  object.rotation.y = end < 0 ? 0 : Math.PI;

  const head = new Group();
  head.position.y = HOOP.rimHeight;
  const ledMaterial = bin.add(new MeshBasicMaterial({ color: LED_OFF }));
  const part = (parent: Object3D, geometry: Mesh["geometry"], material: Material, shadow = false) => {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    parent.add(mesh);
    return mesh;
  };
  part(object, kit.geometry.stanchion, kit.solid, true);
  part(object, kit.signs.geometry, kit.signs.material).receiveShadow = true;
  part(head, kit.geometry.board, kit.solid, true);
  part(head, kit.geometry.marks, kit.marksPaint);
  part(head, kit.geometry.led, ledMaterial);
  part(head, kit.geometry.clock, kit.clockFace);
  part(head, kit.geometry.glassEdge, kit.glassEdge);
  part(head, kit.geometry.glass, kit.glass).renderOrder = 1;
  const rim = part(head, kit.geometry.rim, kit.rimPaint, true);
  object.add(head);

  const net = createNetSimulation();
  const netMesh = bin.add(createNetMesh(ctx, net, end < 0 && ctx.quality.tier !== "low"));
  netMesh.mesh.position.set(0, HOOP.rimHeight, REACH);
  netMesh.mesh.receiveShadow = true;
  object.add(netMesh.mesh);

  object.traverse((node) => {
    node.layers.enable(LAYER.REFLECT);
    node.layers.enable(LAYER.FEED);
  });

  const hooks = Array.from({ length: HOOKS }, (_, i) => new Vector3(...net.hookRest(i)));
  const point = new Vector3();
  const ball = new Vector3();

  const bend = createSpring(9, 0.07);
  const roll = createSpring(11, 0.08);
  const push = createSpring(5.5, 0.09);
  const twist = createSpring(6.5, 0.09);
  let hanging = 0;

  const toLocal = (position: Vector3) => {
    ball.set(-end * position.x, position.y - HOOP.rimHeight, HOOP.boardZ - end * position.z);
    return ball;
  };

  const placeHooks = () => {
    head.updateMatrix();
    rim.updateMatrix();
    for (let i = 0; i < HOOKS; i++) {
      const hook = hooks[i];
      point.set(hook.x, hook.y, hook.z + REACH).applyMatrix4(rim.matrix).applyMatrix4(head.matrix);
      net.setHook(i, point.x, point.y - HOOP.rimHeight, point.z - REACH);
    }
  };

  return {
    object,
    setHorn(lit: boolean) {
      ledMaterial.color.copy(lit ? LED_ON : LED_OFF);
    },
    /** The ball struck the ring or the glass. `position` is in world space. */
    hit(surface: "rim" | "backboard", speed: number, position: Vector3) {
      if (Math.sign(position.z) !== end) return;
      const { x, z } = toLocal(position);
      const force = Math.min(speed, 12);
      if (surface === "rim") {
        // Farther from the hinge means more leverage.
        bend.kick(force * 0.17 * Math.min(1, Math.max(0.2, z / (REACH * 1.6))));
        roll.kick(-force * 0.11 * Math.max(-1, Math.min(1, x / HOOP.rimRadius)));
        push.kick(-force * 0.012);
      } else {
        push.kick(-force * 0.035);
        twist.kick(force * 0.022 * Math.max(-1, Math.min(1, x / HOOP.boardHalfWidth)));
        bend.kick(force * 0.05);
      }
    },
    dunk() {
      hanging = 0.24;
      bend.hold(0.36);
      push.kick(0.5);
      twist.kick(0.09);
    },
    update(dt: number) {
      if (hanging > 0) {
        hanging -= dt;
        if (hanging <= 0) bend.release();
      }
      if (!(bend.resting && roll.resting && push.resting && twist.resting)) {
        // The hinge folds down but not up: past level it clacks against its stop.
        bend.step(dt, -0.012);
        roll.step(dt);
        push.step(dt);
        twist.step(dt);
        rim.rotation.set(bend.value, 0, roll.value);
        head.position.z = push.value;
        head.rotation.set(push.value * 0.35, twist.value, 0);
        placeHooks();
        net.awake = true;
      }
      const { x, y, z } = toLocal(ctx.state.ball.position);
      net.update(dt, x, y, z - REACH);
      if (net.awake) netMesh.upload();
      netMesh.measure();
    },
    dispose: () => bin.dispose(),
  };
};

/** Both baskets, wired to the game's events. */
export const createBaskets = (ctx: GameContext) => {
  const bin = createBin();
  const clock = bin.add(createClockFace(ctx));
  const kit = createKit(ctx, bin, clock);
  const baskets = [bin.add(createBasket(ctx, kit, -1)), bin.add(createBasket(ctx, kit, 1))];
  const setHorn = (lit: boolean) => baskets.forEach((basket) => basket.setHorn(lit));

  const { events, reducedMotion } = ctx;
  const stop = [
    events.on("clock:zero", () => setHorn(true)),
    events.on("game:start", () => setHorn(false)),
    events.on("game:overtime", () => setHorn(false)),
  ];
  if (!reducedMotion) {
    stop.push(
      events.on("ball:hit", ({ surface, speed, position }) => {
        if (surface === "rim" || surface === "backboard") baskets.forEach((basket) => basket.hit(surface, speed, position));
      }),
      events.on("shot:made", ({ dunk }) => {
        if (dunk) baskets[0].dunk();
      }),
    );
  }

  const object = new Group();
  object.name = "baskets";
  object.add(...baskets.map((basket) => basket.object));
  return {
    object,
    update(dt: number) {
      clock.update(dt);
      baskets.forEach((basket) => basket.update(dt));
    },
    dispose() {
      stop.forEach((off) => off());
      bin.dispose();
    },
  };
};
