import type { Vector3 } from "three";

import type { Mode } from "@/game/core/types";

export type Surface = "floor" | "rim" | "backboard" | "stanchion";
export type Grade = "early" | "slightly-early" | "perfect" | "slightly-late" | "late";

export type EventMap = {
  /** `position` vectors are reused. Copy them if you keep them past the handler. */
  "ball:hit": { surface: Surface; speed: number; position: Vector3 };
  /** The ball meets the net. `clean` is true if it never touched the rim or backboard. */
  "ball:net": { speed: number; clean: boolean };
  /** One floor contact of a live dribble. */
  dribble: { position: Vector3; strength: number };
  footstep: { position: Vector3; strength: number };
  /** A hard cut or stop. */
  squeak: { position: Vector3; strength: number };
  "shot:release": { grade: Grade; distance: number; points: 2 | 3; position: Vector3 };
  "shot:made": {
    points: 2 | 3;
    clean: boolean;
    dunk: boolean;
    distance: number;
    streak: number;
    /** This basket put the home team ahead for the first time. */
    takesLead: boolean;
    buzzerBeater: boolean;
  };
  "shot:missed": { distance: number; points: 2 | 3; airball: boolean; streakLost: number };
  "ball:caught": { position: Vector3 };
  "game:start": { mode: Mode };
  /** Fired once per whole second for the last ten seconds. */
  "clock:tick": { seconds: number };
  /** The horn. A shot already in the air still counts, so the result may come a moment later. */
  "clock:zero": { shotInAir: boolean };
  /** Tied at the horn. Play goes on for `seconds` more. */
  "game:overtime": { seconds: number };
  /** The game is decided. In shootaround this never fires. */
  "game:buzzer": { won: boolean; home: number; away: number };
};

type Handler<K extends keyof EventMap> = (payload: EventMap[K]) => void;

export class GameEvents {
  private handlers = new Map<keyof EventMap, Set<(payload: never) => void>>();

  /** Returns a function that removes the handler. */
  on<K extends keyof EventMap>(name: K, handler: Handler<K>): () => void {
    let set = this.handlers.get(name);
    if (!set) this.handlers.set(name, (set = new Set()));
    set.add(handler);
    return () => set.delete(handler);
  }

  emit<K extends keyof EventMap>(name: K, payload: EventMap[K]) {
    this.handlers.get(name)?.forEach((handler) => (handler as Handler<K>)(payload));
  }

  clear() {
    this.handlers.clear();
  }
}
