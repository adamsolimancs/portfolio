/** Keyboard and touch, merged into one set of controls that the game reads each frame. */
export type Controls = {
  /** Right is positive. */
  x: number;
  /** Toward the basket is positive. */
  y: number;
  sprint: boolean;
  shooting: boolean;
  /** Event timestamps in ms, so timing is finer than one frame. */
  shootPressedAt: number;
  shootReleasedAt: number;
};

const MOVES: Record<string, [number, number]> = {
  KeyW: [0, 1],
  ArrowUp: [0, 1],
  KeyS: [0, -1],
  ArrowDown: [0, -1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]") !== null;

export class Input {
  readonly controls: Controls = {
    x: 0,
    y: 0,
    sprint: false,
    shooting: false,
    shootPressedAt: 0,
    shootReleasedAt: 0,
  };
  /** While false, keys keep their normal page behavior such as scrolling and pressing buttons. */
  enabled = false;

  private readonly held = new Set<string>();
  private stickX = 0;
  private stickY = 0;

  constructor() {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.release);
  }

  setStick(x: number, y: number) {
    this.stickX = x;
    this.stickY = y;
    this.refresh();
  }

  pressShoot(at: number) {
    if (this.controls.shooting || !this.enabled) return;
    this.controls.shooting = true;
    this.controls.shootPressedAt = at;
  }

  releaseShoot(at: number) {
    if (!this.controls.shooting) return;
    this.controls.shooting = false;
    this.controls.shootReleasedAt = at;
  }

  /** Lets go of everything, for example when the game pauses. */
  release = () => {
    this.held.clear();
    this.stickX = this.stickY = 0;
    this.releaseShoot(performance.now());
    this.refresh();
  };

  dispose() {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.release);
  }

  private onKeyDown = (event: KeyboardEvent) => {
    if (!this.enabled || event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
    if (event.code === "Space") {
      event.preventDefault();
      if (!event.repeat) this.pressShoot(event.timeStamp);
      return;
    }
    if (event.code in MOVES || event.key === "Shift") {
      if (event.code in MOVES) event.preventDefault();
      this.held.add(event.key === "Shift" ? "Shift" : event.code);
      this.refresh();
    }
  };

  private onKeyUp = (event: KeyboardEvent) => {
    if (event.code === "Space") {
      if (this.enabled) event.preventDefault();
      this.releaseShoot(event.timeStamp);
      return;
    }
    this.held.delete(event.key === "Shift" ? "Shift" : event.code);
    this.refresh();
  };

  private refresh() {
    let x = this.stickX;
    let y = this.stickY;
    for (const code of this.held) {
      const move = MOVES[code];
      if (!move) continue;
      x += move[0];
      y += move[1];
    }
    const length = Math.hypot(x, y);
    const scale = length > 1 ? 1 / length : 1;
    this.controls.x = x * scale;
    this.controls.y = y * scale;
    // Pushing the stick all the way counts as sprinting.
    this.controls.sprint = this.held.has("Shift") || Math.hypot(this.stickX, this.stickY) > 0.95;
  }
}
