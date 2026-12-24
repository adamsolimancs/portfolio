import { Vector3, type PerspectiveCamera } from "three";

import type { FrameState } from "@/game/core/types";
import type { Game } from "@/game/play/game";
import { CHARGE_LIMIT } from "@/game/play/shot";

const LINGER = 0.7;
/** Pixels the arc and the label need to the right of the player. */
const LABEL_ROOM = 250;

/**
 * Draws shot timing next to the player. It changes every frame, so it writes to the page directly
 * instead of going through React. The element holds SVG arcs with pathLength="1" named by data-arc.
 */
export class Meter {
  private readonly element: HTMLElement;
  private readonly camera: PerspectiveCamera;
  private readonly state: FrameState;
  private readonly game: Game;
  private readonly arcs: Record<"good" | "perfect" | "fill", SVGPathElement | null>;
  private readonly point = new Vector3();
  private shown = false;
  private shownWindow: Game["window"] | null = null;

  constructor(element: HTMLElement, camera: PerspectiveCamera, state: FrameState, game: Game) {
    this.element = element;
    this.camera = camera;
    this.state = state;
    this.game = game;
    const find = (name: string) => element.querySelector<SVGPathElement>(`[data-arc="${name}"]`);
    this.arcs = { good: find("good"), perfect: find("perfect"), fill: find("fill") };
  }

  update() {
    const { player, phase } = this.state;
    const charging = player.action === "charge";
    const visible = phase === "playing" && (charging || (player.action === "follow" && player.actionTime < LINGER));
    if (visible !== this.shown) {
      this.shown = visible;
      this.element.style.opacity = visible ? "1" : "0";
    }
    if (!visible) return;

    if (charging && this.shownWindow !== this.game.window) {
      this.shownWindow = this.game.window;
      this.setBand(this.arcs.good, this.game.window.good);
      this.setBand(this.arcs.perfect, this.game.window.perfect);
    }
    const share = Math.min(1, player.charge / CHARGE_LIMIT);
    this.arcs.fill?.setAttribute("stroke-dasharray", `${share} 2`);
    this.element.dataset.grade = charging ? "" : (this.game.lastShot?.grade ?? "");

    const { clientWidth, clientHeight } = this.element.parentElement;
    this.point.copy(player.position);
    this.point.y += 1.35;
    this.point.project(this.camera);
    const x = (this.point.x * 0.5 + 0.5) * clientWidth;
    this.element.dataset.side = x + LABEL_ROOM > clientWidth ? "left" : "right";
    const y = (0.5 - this.point.y * 0.5) * clientHeight;
    this.element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }

  private setBand(arc: SVGPathElement | null, halfWidth: number) {
    const from = (1 - halfWidth) / CHARGE_LIMIT;
    const length = (halfWidth * 2) / CHARGE_LIMIT;
    arc?.setAttribute("stroke-dasharray", `0 ${from} ${length} 2`);
  }
}
