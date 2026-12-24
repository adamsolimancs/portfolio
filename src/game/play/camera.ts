import { MathUtils, Vector3, type PerspectiveCamera } from "three";

import { HOOP } from "@/game/core/constants";
import type { GameEvents } from "@/game/core/events";
import type { FrameState } from "@/game/core/types";
import { INTRO_SECONDS } from "@/game/play/game";

const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const ease = (t: number) => t * t * t * (t * (6 * t - 15) + 10);

/** Over the shoulder in play, a slow orbit in the menu, and a circle around the player at the end. */
export class CameraRig {
  private readonly camera: PerspectiveCamera;
  private readonly state: FrameState;
  private readonly still: boolean;
  private readonly unsubscribe: () => void;

  private readonly position = new Vector3();
  private readonly look = new Vector3();
  private readonly wantPosition = new Vector3();
  private readonly wantLook = new Vector3();
  private readonly introPosition = new Vector3();
  private readonly introLook = new Vector3();
  private introLeft = 0;
  private settled = false;
  private shake = 0;
  /** 0 to 1: how far the camera has pushed in on the basket to watch a shot. */
  private watch = 0;
  private watchLeft = 0;
  private yaw = 0;
  private portrait = false;
  private overFor = 0;

  constructor(camera: PerspectiveCamera, state: FrameState, events: GameEvents, still: boolean) {
    this.camera = camera;
    this.state = state;
    this.still = still;
    const offs = [
      events.on("game:start", () => {
        this.introPosition.copy(this.position);
        this.introLook.copy(this.look);
        this.introLeft = INTRO_SECONDS;
        this.overFor = 0;
      }),
      events.on("shot:release", ({ distance }) => {
        this.watchLeft = distance > 3 ? 4 : 0;
      }),
      events.on("shot:missed", () => {
        this.watchLeft = Math.min(this.watchLeft, 0.35);
      }),
      events.on("shot:made", ({ dunk, points, takesLead, buzzerBeater }) => {
        this.watchLeft = Math.min(this.watchLeft, 0.8);
        this.shake = Math.min(1, (dunk ? 0.9 : points === 3 ? 0.3 : 0.15) + (takesLead || buzzerBeater ? 0.4 : 0));
      }),
    ];
    this.unsubscribe = () => offs.forEach((off) => off());
  }

  update(dt: number) {
    const { state, camera } = this;
    this.portrait = camera.aspect < 1;
    this.watchLeft = Math.max(0, this.watchLeft - dt);
    const watching = this.watchLeft > 0 && state.phase === "playing";
    this.watch += ((watching ? 1 : 0) - this.watch) * damp(watching ? 2.6 : 4, dt);

    if (state.phase === "menu") this.orbit();
    else if (state.phase === "over") this.circlePlayer(dt);
    else this.follow(dt);

    if (this.introLeft > 0) {
      this.introLeft = Math.max(0, this.introLeft - dt);
      const t = ease(1 - this.introLeft / INTRO_SECONDS);
      this.position.lerpVectors(this.introPosition, this.wantPosition, t);
      this.look.lerpVectors(this.introLook, this.wantLook, t);
    } else if (!this.settled || state.phase === "menu") {
      this.position.copy(this.wantPosition);
      this.look.copy(this.wantLook);
      this.settled = true;
    } else {
      const rate = state.phase === "over" ? 1.6 : 9;
      this.position.lerp(this.wantPosition, damp(rate, dt));
      this.look.lerp(this.wantLook, damp(state.phase === "over" ? 2.5 : 8, dt));
    }

    camera.position.copy(this.position);
    if (!this.still && this.shake > 0.005) {
      const t = state.time * 34;
      const size = this.shake * this.shake * 0.09;
      camera.position.x += Math.sin(t) * size;
      camera.position.y += Math.sin(t * 1.31 + 1) * size;
    }
    this.shake *= Math.exp(-dt * 5);
    camera.lookAt(this.look);

    const { player } = state;
    const charging = player.action === "charge" ? Math.min(1, player.charge) : 0;
    const base = state.phase === "playing" ? (this.portrait ? 64 : 46) : this.portrait ? 72 : 52;
    const fov = base - charging * 2.5 - this.watch * (this.still ? 0 : 9);
    const next = MathUtils.lerp(camera.fov, fov, damp(6, dt));
    if (Math.abs(next - camera.fov) > 0.001) {
      camera.fov = next;
      camera.updateProjectionMatrix();
    }
  }

  dispose() {
    this.unsubscribe();
  }

  private orbit() {
    const angle = this.still ? 0.7 : 0.7 + this.state.time * 0.05;
    this.wantPosition.set(Math.sin(angle) * 13, 5.4 + Math.sin(angle * 1.7) * 1.2, Math.cos(angle) * 19);
    this.wantLook.set(0, 5, 0);
  }

  private follow(dt: number) {
    const { position, velocity } = this.state.player;
    const rimZ = -HOOP.rimZ;
    const distance = Math.hypot(position.x, position.z - rimZ);

    // Turn toward the basket, but less from the corners, where the stands are close behind.
    // Under the rim the angle would spin, so hold it.
    if (distance > 1.2) {
      const angle = Math.atan2(position.x, position.z - rimZ + 1.2);
      this.yaw += (angle * 0.86 - this.yaw) * damp(5, dt);
    }
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const near = MathUtils.smoothstep(distance, 1.5, 7);
    // Moves up behind the shooter while the ball is in the air, but never through them.
    const push = this.still ? 0 : this.watch * near;
    const back = MathUtils.lerp(6.4, 6.1, near) + (this.portrait ? 0.9 : 0) - push * 1.1;
    const height = MathUtils.lerp(2.7, 2.95, near) + push * 0.35;
    const shoulder = this.portrait ? 0.35 : 0.95;
    this.wantPosition.set(
      position.x + sin * back + cos * shoulder + velocity.x * 0.05,
      height + position.y * 0.25,
      position.z + cos * back - sin * shoulder + velocity.z * 0.05,
    );
    this.wantPosition.x = MathUtils.clamp(this.wantPosition.x, -11.6, 11.6);
    this.wantPosition.z = MathUtils.clamp(this.wantPosition.z, -19.5, 19.5);

    const focus = MathUtils.lerp(0.72, 0.9, near);
    this.wantLook.set(
      MathUtils.lerp(position.x, 0, focus),
      MathUtils.lerp(1.75, 2.0, near) + this.watch * 0.65,
      MathUtils.lerp(position.z, rimZ, focus),
    );
  }

  private circlePlayer(dt: number) {
    this.overFor += dt;
    const { position } = this.state.player;
    const angle = (this.still ? 0.4 : 0.4 + this.overFor * 0.22) + Math.PI;
    this.wantPosition.set(position.x + Math.sin(angle) * 5, 1.5, position.z + Math.cos(angle) * 5);
    this.wantPosition.x = MathUtils.clamp(this.wantPosition.x, -11, 11);
    this.wantPosition.z = MathUtils.clamp(this.wantPosition.z, -18, 18);
    if (this.portrait) {
      // The final score covers the lower half of a phone.
      this.wantLook.set(position.x, 0.6, position.z);
      return;
    }
    // The final score sits on the left, so the player goes on the right.
    const aside = 1.5;
    this.wantLook.set(position.x - Math.cos(angle) * aside, 2.1, position.z + Math.sin(angle) * aside);
  }
}
