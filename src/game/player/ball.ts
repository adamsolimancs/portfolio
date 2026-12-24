import { Group, Mesh, MeshStandardMaterial, Quaternion, Vector2, Vector3 } from "three";

import { BALL_RADIUS, LAYER } from "@/game/core/constants";
import type { GameContext, GameSystem } from "@/game/core/types";
import { createContactShadow } from "@/game/player/contactShadow";
import { createHeat } from "@/game/player/heat";
import { createBallGeometry, createLeatherTextures } from "@/game/player/leather";
import { approach, ramp } from "@/game/player/math";

const UP = new Vector3(0, 1, 0);

/** A little light of its own in the air, so the ball stands out from the dark stands behind it. */
const FLIGHT_GLOW = 0.16;

/** The ball. It goes where `state.ball` says, spins, warms up on a streak and marks the floor below it. */
export const createBall = (ctx: GameContext): GameSystem & { object: Group } => {
  const { state, quality, reducedMotion } = ctx;
  const textures = createLeatherTextures(Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy()));
  const geometry = createBallGeometry(quality.tier === "low" ? 8 : 14);
  const material = new MeshStandardMaterial({ ...textures, roughness: 1, normalScale: new Vector2(0.8, 0.8), emissive: 0xff6a18, emissiveIntensity: 0 });
  const mesh = new Mesh(geometry, material);
  mesh.name = "ball";
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.layers.enable(LAYER.REFLECT);
  mesh.layers.enable(LAYER.FEED);
  const heatEffect = createHeat();
  const shadow = createContactShadow(BALL_RADIUS * 1.5, 0.6);
  const object = new Group().add(mesh, heatEffect.object, shadow.mesh);

  const previous = new Vector3().copy(state.ball.position);
  const travel = new Vector3();
  const spin = new Vector3();
  const axis = new Vector3();
  const step = new Quaternion();
  const laced = new Quaternion();
  let heat = 0;
  let flight = 0;

  /** In the hands: rolls a little with the dribble, then turns its seams across the fingers for the shot. */
  const spinInHands = (dt: number) => {
    const { player } = state;
    if (dt > 0) travel.subVectors(state.ball.position, previous).divideScalar(dt);
    const shooting = player.action === "charge" || player.action === "dunk";
    axis.set(travel.z, 0, -travel.x).multiplyScalar(shooting ? 0 : 0.9);
    spin.lerp(axis, approach(8, dt));
    if (shooting) mesh.quaternion.slerp(laced.setFromAxisAngle(UP, player.heading), approach(9, dt));
  };

  return {
    object,
    update(dt) {
      const { ball, player, streak, time } = state;
      if (ball.held) spinInHands(dt);
      else spin.copy(ball.spin);
      const rate = spin.length();
      if (rate > 1e-3) mesh.quaternion.premultiply(step.setFromAxisAngle(axis.copy(spin).divideScalar(rate), rate * dt)).normalize();
      mesh.position.copy(ball.position);
      previous.copy(ball.position);

      const target = streak >= 5 ? 1 : streak >= 3 ? 0.5 : 0;
      heat += (target - heat) * approach(4, dt);
      flight += ((ball.held || player.action === "dunk" ? 0 : ramp(ball.velocity.length(), 2, 6)) - flight) * approach(9, dt);
      const pulse = reducedMotion ? 1 : 0.88 + 0.12 * Math.sin(time * 7);
      material.emissiveIntensity = heat * 0.14 * pulse + flight * FLIGHT_GLOW;
      heatEffect.update(dt, reducedMotion ? 0 : time, ball.position, ctx.camera, heat * pulse, flight);
      shadow.update(ball.position.x, ball.position.z, ball.position.y - BALL_RADIUS);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      Object.values(textures).forEach((texture) => texture.dispose());
      heatEffect.dispose();
      shadow.dispose();
    },
  };
};
