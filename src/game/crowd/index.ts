import { Group, Vector3 } from "three";

import type { Quality } from "@/game/core/quality";
import { breathe } from "@/game/core/tasks";
import type { Crowd, GameContext } from "@/game/core/types";
import { createAtlas } from "@/game/crowd/atlas";
import { createAudience } from "@/game/crowd/audience";
import { createMaterials, createUniforms } from "@/game/crowd/materials";
import { createMoodHistory } from "@/game/crowd/moodHistory";
import { seatFloorPeople, seatSpectators } from "@/game/crowd/people";
import { createReactions } from "@/game/crowd/reactions";
import { createSparkle } from "@/game/crowd/sparkle";

const ATLAS_CELL: Record<Quality["tier"], number> = { high: 448, medium: 320, low: 256 };
const SPARKLES: Record<Quality["tier"], number> = { high: 1100, medium: 700, low: 350 };

/** A full house: the stands, the people on the floor, their mood, and their cameras and phones. */
export const createCrowd = async (ctx: GameContext): Promise<Crowd> => {
  const { quality, state, renderer } = ctx;
  const reactions = createReactions(ctx);
  const history = createMoodHistory();
  history.fill(reactions.mood);
  const atlas = createAtlas(ATLAS_CELL[quality.tier], Math.min(4, renderer.capabilities.getMaxAnisotropy()));
  await breathe();
  const uniforms = createUniforms(history.texture, atlas);
  uniforms.uBall.value.copy(state.ball.position);
  uniforms.uBallLate.value.copy(state.ball.position);
  const materials = createMaterials(uniforms);

  const spectators = seatSpectators(quality);
  const floor = seatFloorPeople();
  const audience = createAudience(quality, materials, spectators, floor);
  const sparkle = createSparkle(spectators, floor, SPARKLES[quality.tier], uniforms.uTime, renderer);
  const object = new Group();
  object.name = "crowd";
  object.add(audience.object, sparkle.object);

  const eye = new Vector3();
  return {
    object,
    update(dt) {
      reactions.update(dt);
      uniforms.uTime.value = state.time;
      uniforms.uMoodNow.value = history.record(reactions.mood, dt);
      uniforms.uWave.value.copy(reactions.wave);
      uniforms.uPulse.value.copy(reactions.pulse);
      uniforms.uBall.value.lerp(state.ball.position, 1 - Math.exp(-7 * dt));
      uniforms.uBallLate.value.lerp(state.ball.position, 1 - Math.exp(-2.5 * dt));
      sparkle.update(ctx.reducedMotion ? 0 : reactions.flashes, reactions.phones);
      audience.chooseDetail(ctx.camera.getWorldPosition(eye));
    },
    dispose() {
      reactions.dispose();
      audience.dispose();
      sparkle.dispose();
      Object.values(materials).forEach((material) => material.dispose());
      history.dispose();
      atlas.dispose();
    },
  };
};
