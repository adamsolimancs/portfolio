import { HalfFloatType, MathUtils, PerspectiveCamera, Vector3, WebGLRenderTarget } from "three";

import { HOOP, LAYER } from "@/game/core/constants";
import type { GameContext } from "@/game/core/types";

const WIDTH = 640;
const HEIGHT = 360;
const CLOSE_UP_SECONDS = 2.6;

/**
 * The television camera whose picture fills the big screens. It films from the −X sideline and cuts
 * to a close-up after a basket. Only objects on LAYER.FEED are in the picture, and the screens are
 * not on that layer, so the picture never contains itself.
 */
export const createFeed = ({ scene, renderer, state, events }: GameContext) => {
  // Half float keeps the linear scene values, so tone mapping happens once, with the rest of the frame.
  const target = new WebGLRenderTarget(WIDTH, HEIGHT, { type: HalfFloatType });
  const camera = new PerspectiveCamera(26, WIDTH / HEIGHT, 0.5, 90);
  camera.layers.set(LAYER.FEED);

  const focus = new Vector3(0, 1.5, 0);
  const wanted = new Vector3();
  let closeUp = 0;

  const off = events.on("shot:made", () => {
    closeUp = CLOSE_UP_SECONDS;
  });

  const aimWide = (dt: number) => {
    const { player, ball } = state;
    const spread = Math.hypot(ball.position.x - player.position.x, ball.position.z - player.position.z);
    wanted.set(
      (player.position.x + ball.position.x) / 2,
      MathUtils.lerp(1.4, 2.6, Math.min(1, spread / 6)),
      (player.position.z + ball.position.z) / 2,
    );
    focus.lerp(wanted, 1 - Math.exp(-dt * 4));
    camera.position.set(-17, 5.6, focus.z * 0.72);
    camera.fov = MathUtils.clamp(14 + spread * 2, 14, 36);
  };

  const aimClose = () => {
    const { position } = state.player;
    // Stand between the player and the basket and look back at him.
    const toHoop = Math.atan2(-position.x, -HOOP.rimZ - position.z);
    const angle = toHoop + 0.5 + closeUp * 0.12;
    camera.position.set(position.x + Math.sin(angle) * 4.6, 1.25, position.z + Math.cos(angle) * 4.6);
    focus.set(position.x, position.y + 1.35, position.z);
    camera.fov = 34;
  };

  return {
    texture: target.texture,
    render(dt: number) {
      const close = closeUp > 0 || state.phase === "over";
      closeUp = Math.max(0, closeUp - dt);
      if (close) aimClose();
      else aimWide(dt);
      camera.lookAt(focus);
      camera.updateProjectionMatrix();

      const { shadowMap } = renderer;
      const { autoUpdate } = shadowMap;
      const previous = renderer.getRenderTarget();
      // The shadow maps from the last frame are good enough and expensive to redo.
      shadowMap.autoUpdate = false;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(previous);
      shadowMap.autoUpdate = autoUpdate;
    },
    dispose() {
      off();
      target.dispose();
    },
  };
};
