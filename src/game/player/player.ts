import { Group } from "three";

import type { GameContext, PlayerRig } from "@/game/core/types";
import { createContactShadow } from "@/game/player/contactShadow";
import { loadPlayerModel, type PlayerModel } from "@/game/player/model";
import { Rig } from "@/game/player/rig";
import { Body } from "@/game/player/skeleton";

/** The player. Returns at once and appears when `loaded` settles. Without a model, the ball still dribbles. */
export const createPlayer = (ctx: GameContext): PlayerRig => {
  const rig = new Rig(ctx);
  const shadow = createContactShadow(0.42, 0.5);
  shadow.mesh.visible = false;
  const object = new Group().add(rig.root, shadow.mesh);
  let model: PlayerModel | null = null;
  let disposed = false;

  const loaded = loadPlayerModel(ctx.quality, Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy()))
    .then((result) => {
      if (disposed) return result.dispose();
      model = result;
      rig.attach(new Body(result.skeleton, result.tips), result.gait);
      rig.root.add(result.scene);
    })
    .catch((error: unknown) => console.error("Could not load the player model", error));

  return {
    object,
    loaded,
    ballAnchor: (out) => rig.anchor(out),
    update(dt) {
      rig.update(dt);
      const { x, y, z } = ctx.state.player.position;
      if (model) shadow.update(x, z, y);
    },
    dispose() {
      disposed = true;
      rig.dispose();
      shadow.dispose();
      model?.dispose();
    },
  };
};
