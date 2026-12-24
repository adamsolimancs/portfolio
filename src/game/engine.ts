import { Vector3 } from "three";

import { createArena } from "@/game/arena";
import { createAudio } from "@/game/audio";
import { GameEvents } from "@/game/core/events";
import { detectQuality } from "@/game/core/quality";
import { createStage } from "@/game/core/stage";
import { createState } from "@/game/core/state";
import { breathe } from "@/game/core/tasks";
import type { GameContext, GameSystem, Mode } from "@/game/core/types";
import { createCourt } from "@/game/court";
import { createCrowd } from "@/game/crowd";
import { INITIAL_HUD, type Hud, type Result } from "@/game/hud";
import { CameraRig } from "@/game/play/camera";
import { Game } from "@/game/play/game";
import { Input } from "@/game/play/input";
import { Meter } from "@/game/play/meter";
import { createBall, createPlayer } from "@/game/player";

export type Engine = {
  readonly input: Input;
  start: (mode: Mode) => void;
  showMenu: () => void;
  setPaused: (paused: boolean) => void;
  setMuted: (muted: boolean) => void;
  dispose: () => void;
};

type EngineOptions = {
  /** Element the canvas is added to. The engine fills it. */
  host: HTMLElement;
  /** Element that follows the player and shows the shot timing. */
  meter: HTMLElement;
  onHud: (hud: Hud) => void;
};

const MAX_STEP = 1 / 20;
/** An average frame slower than this for a while lowers the resolution. */
const SLOW_FRAME = 1 / 52;
const MIN_PIXEL_RATIO = 0.7;

export const createEngine = async (
  { host, meter: meterElement, onHud }: EngineOptions,
  signal: AbortSignal,
): Promise<Engine | null> => {
  // A fresh canvas every time: two renderers must never share one WebGL context.
  const canvas = document.createElement("canvas");
  canvas.className = "block h-full w-full";
  host.append(canvas);

  const quality = detectQuality();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const stage = createStage(canvas, quality);
  const events = new GameEvents();
  const state = createState();
  const ctx: GameContext = {
    scene: stage.scene,
    renderer: stage.renderer,
    camera: stage.camera,
    events,
    quality,
    state,
    reducedMotion,
  };

  const audio = createAudio(ctx);
  const input = new Input();
  const game = new Game(state, events, input.controls);
  const camera = new CameraRig(stage.camera, state, events, reducedMotion);
  const meter = new Meter(meterElement, stage.camera, state, game);
  const systems: GameSystem[] = [];
  const add = <T extends GameSystem>(system: T) => {
    if (system.object) stage.scene.add(system.object);
    systems.push(system);
    return system;
  };

  let frame = 0;
  let disposed = false;
  let paused = false;
  let hud = INITIAL_HUD;
  let threes = 0;
  let bestStreak = 0;
  let result: Result | null = null;
  const observer = new ResizeObserver(() => {
    stage.resize(host.clientWidth, host.clientHeight);
    if (paused) stage.render();
  });

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    document.removeEventListener("visibilitychange", onVisibility);
    input.dispose();
    camera.dispose();
    audio.dispose();
    systems.forEach((system) => system.dispose());
    events.clear();
    stage.dispose();
    canvas.remove();
  };

  const publish = () => {
    const { clock } = state;
    const next: Hud = {
      ready: true,
      phase: state.phase,
      mode: state.mode,
      paused,
      home: state.home,
      away: state.away,
      clock: clock === Infinity ? null : clock < 10 ? Math.ceil(clock * 10) / 10 : Math.ceil(clock),
      overtime: state.overtime,
      streak: state.streak,
      makes: state.makes,
      attempts: state.attempts,
      shot: game.lastShot,
      result,
    };
    const changed = (Object.keys(next) as (keyof Hud)[]).some((key) => next[key] !== hud[key]);
    if (!changed) return;
    hud = next;
    onHud(hud);
  };

  const setPaused = (value: boolean) => {
    const next = value && state.phase === "playing";
    if (next === paused) return;
    paused = next;
    input.release();
    input.enabled = state.phase === "playing" && !paused;
    publish();
  };
  function onVisibility() {
    if (document.hidden) setPaused(true);
  }

  // Building the arena takes a while, so every part pauses now and then to let the page paint. Shaders
  // compile in the background from the moment their part is there.
  const player = add(createPlayer(ctx));
  const ball = add(createBall(ctx));
  const warming = [stage.warmUp(ball.object)];
  for (const create of [createArena, createCrowd, createCourt]) {
    await breathe();
    const system = add(await create(ctx));
    if (signal.aborted) return dispose(), null;
    warming.push(stage.warmUp(system.object));
  }
  document.addEventListener("visibilitychange", onVisibility);

  events.on("game:start", () => {
    threes = bestStreak = 0;
    result = null;
  });
  events.on("shot:made", ({ points, streak }) => {
    if (points === 3) threes++;
    bestStreak = Math.max(bestStreak, streak);
  });
  events.on("game:buzzer", ({ won, home, away }) => {
    result = { won, home, away, makes: state.makes, attempts: state.attempts, threes, bestStreak };
    input.enabled = false;
    input.release();
  });

  const anchor = new Vector3();
  let previous = performance.now();
  let pixelRatio = stage.renderer.getPixelRatio();
  let average = 1 / 60;
  let slowFor = 0;

  const adaptResolution = (elapsed: number) => {
    // Long gaps are a tab switch or a one-time hitch, not a slow graphics chip.
    if (elapsed > 0.25) return;
    average += (elapsed - average) * 0.05;
    slowFor = average > SLOW_FRAME ? slowFor + elapsed : 0;
    if (slowFor < 1.2 || pixelRatio <= MIN_PIXEL_RATIO) return;
    slowFor = 0;
    average = 1 / 60;
    pixelRatio = Math.max(MIN_PIXEL_RATIO, pixelRatio * 0.82);
    stage.setPixelRatio(pixelRatio);
  };

  const step = (elapsed: number, now: number) => {
    const dt = Math.min(MAX_STEP, elapsed) * game.timeScale;
    state.time += dt;
    game.update(dt, now);
    player.update(dt);
    game.carryBall(player.ballAnchor(anchor), dt);
    ball.update(dt);
    camera.update(dt);
    for (const system of systems) if (system !== player && system !== ball) system.update(dt);
    audio.update(dt);
    meter.update();
    stage.renderer.info.reset();
    stage.render();
  };

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    const elapsed = Math.max(0, (now - previous) / 1000);
    previous = now;
    if (paused) return;
    adaptResolution(elapsed);
    step(elapsed, now);
    publish();
  };

  await player.loaded;
  if (signal.aborted) return dispose(), null;
  warming.push(stage.warmUp(player.object));
  await Promise.all(warming);
  if (signal.aborted) return dispose(), null;

  observer.observe(host);
  stage.resize(host.clientWidth, host.clientHeight);
  camera.update(0);
  step(0, performance.now());
  previous = performance.now();
  frame = requestAnimationFrame(tick);
  publish();

  return {
    input,
    start(mode) {
      void audio.start();
      paused = false;
      input.release();
      input.enabled = true;
      game.start(mode);
      publish();
    },
    showMenu() {
      paused = false;
      input.enabled = false;
      input.release();
      game.showMenu();
      publish();
    },
    setPaused,
    setMuted: (muted) => audio.setMuted(muted),
    dispose,
  };
};
