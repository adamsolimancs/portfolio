import { Color, DoubleSide, Group, Mesh, MeshBasicMaterial, type Object3D } from "three";

import { createAtmosphere } from "@/game/arena/atmosphere";
import { createBanners } from "@/game/arena/banners";
import { addBowl, createSeats } from "@/game/arena/bowl";
import { addCeilingLamps, createCeiling } from "@/game/arena/ceiling";
import { createConfetti } from "@/game/arena/confetti";
import { createDasher } from "@/game/arena/dasher";
import { addMezzanine } from "@/game/arena/mezzanine";
import { createRibbons } from "@/game/arena/ribbons";
import { addRigging } from "@/game/arena/rigging";
import { createScoreboard } from "@/game/arena/scoreboard";
import { createFeedCrowd } from "@/game/arena/scoreboard/feedCrowd";
import { addScoreboardBody } from "@/game/arena/scoreboard/geometry";
import { createShow } from "@/game/arena/show";
import { createSharedUniforms, createSurfaceMaterial, SurfaceBuilder } from "@/game/arena/surface";
import { COLOR, LAYER } from "@/game/core/constants";
import type { Arena, GameContext } from "@/game/core/types";

/** Color the ribbon boards give off while they scroll quietly. */
const CALM_WASH = new Color(COLOR.blue).multiplyScalar(0.35);

/** Everything above and around the floor that is not a person. */
export const createArena = (ctx: GameContext): Arena => {
  const object = new Group();
  object.name = "arena";
  const shared = createSharedUniforms();
  const show = createShow(ctx);

  // All fixed parts end up in one mesh and all glass in another.
  const surfaces = new SurfaceBuilder();
  const panes = new SurfaceBuilder();
  addBowl(surfaces, panes);
  addMezzanine(surfaces, panes);
  addRigging(surfaces, panes);
  addCeilingLamps(surfaces);
  addScoreboardBody(surfaces);
  const banners = createBanners(ctx.renderer, surfaces, shared);
  const scoreboard = createScoreboard(ctx, show, shared);
  const ribbons = createRibbons(ctx, show, shared, scoreboard.numbers);
  const dasher = createDasher(shared);
  const atmosphere = createAtmosphere(ctx, show, shared);
  const confetti = createConfetti(ctx, shared);
  const parts: { object: Object3D; dispose(): void }[] = [banners, scoreboard, ribbons, dasher, atmosphere, confetti];
  if (ctx.quality.feed) parts.push(createFeedCrowd());

  const building = new Mesh(surfaces.build(), createSurfaceMaterial(shared));
  building.name = "building";
  building.layers.enable(LAYER.FEED);
  const seatParts = createSeats(shared);
  const seats = new Mesh(seatParts.geometry, seatParts.material);
  seats.name = "seats";
  const ceilingParts = createCeiling(shared);
  const ceiling = new Mesh(ceilingParts.geometry, ceilingParts.material);
  ceiling.name = "ceiling";
  const glass = new Mesh(
    panes.build(),
    new MeshBasicMaterial({ color: 0x9fb4d8, transparent: true, opacity: 0.05, depthWrite: false, side: DoubleSide }),
  );
  glass.name = "glass";

  const fixed = [building, seats, ceiling, glass];
  for (const mesh of fixed) mesh.matrixAutoUpdate = false;
  object.add(...fixed, ...parts.map((part) => part.object));

  const wash = new Color();
  return {
    object,
    update(dt) {
      show.update(dt);
      shared.uTime.value = ctx.state.time;
      shared.uPulse.value = ctx.reducedMotion ? show.pulse * 0.3 : show.pulse;
      if (show.cue) wash.copy(show.cue.back).multiplyScalar(0.4 + show.cue.energy * 0.6);
      else wash.copy(CALM_WASH);
      shared.uWash.value.lerp(wash, 1 - Math.exp(-dt * 6));
      scoreboard.update(dt);
      ribbons.update(dt);
      atmosphere.update();
      confetti.update(dt);
    },
    dispose() {
      show.dispose();
      parts.forEach((part) => part.dispose());
      for (const mesh of fixed) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
};
