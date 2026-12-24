"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import Link from "next/link";

import HowToPlay from "@/components/game/HowToPlay";
import LoadingBall from "@/components/game/LoadingBall";
import Panel from "@/components/game/Panel";
import ScoreBug from "@/components/game/ScoreBug";
import ShotMeter from "@/components/game/ShotMeter";
import TouchControls from "@/components/game/TouchControls";
import { FOCUS, PRIMARY, SECONDARY } from "@/components/game/styles";
import type { Mode } from "@/game/core/types";
import type { Engine } from "@/game/engine";
import { INITIAL_HUD, type Hud, type Result } from "@/game/hud";
import { cn } from "@/lib/utils";

const MUTED_KEY = "garden-muted";
const BEST_KEY = "garden-best-margin";

const ICON_BUTTON = cn(
  "grid h-11 w-11 place-items-center rounded-full bg-home-ink/60 text-white transition-colors hover:bg-white hover:text-home-ink",
  FOCUS,
);

const CREDIT_LINK = cn("rounded-sm underline underline-offset-2 hover:text-white", FOCUS);

const headline = ({ won, home, away }: Result) => {
  if (won) return "Knicks win";
  return away - home <= 6 ? "So close" : "Not tonight";
};

const summary = ({ makes, attempts, threes, bestStreak }: Result) => {
  if (attempts === 0) return "You never got a shot off. Hold the button, then let go on the orange mark.";
  if (attempts === 1) return makes ? "You took one shot and hit it." : "You took one shot and missed. Shoot faster: every second counts.";
  const threesPart = threes === 0 ? "" : threes === makes ? ", all from three" : `, ${threes} from three`;
  const streak = bestStreak >= 3 && bestStreak < attempts ? ` Your best run was ${bestStreak} straight.` : "";
  return `You hit ${makes} of ${attempts}${threesPart}.${streak}`;
};

/** Stored values are a convenience. Private windows may refuse them. */
const read = (key: string) => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Nothing to do: the setting lasts until the page closes.
  }
};

const Basketball = () => {
  const host = useRef<HTMLDivElement>(null);
  const meter = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  const [hud, setHud] = useState<Hud>(INITIAL_HUD);
  const [failed, setFailed] = useState(false);
  const [muted, setMuted] = useState(false);
  const [queued, setQueued] = useState<Mode | null>(null);
  const [best, setBest] = useState<number | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    const storedMute = read(MUTED_KEY) === "1";
    const storedBest = Number.parseInt(read(BEST_KEY) ?? "", 10);
    setMuted(storedMute);
    if (Number.isFinite(storedBest)) setBest(storedBest);

    import("@/game/engine")
      .then(({ createEngine }) =>
        createEngine({ host: host.current, meter: meter.current, onHud: setHud }, abort.signal),
      )
      .then((created) => {
        if (!created) return;
        if (abort.signal.aborted) return created.dispose();
        engine.current = created;
        created.setMuted(storedMute);
      })
      .catch((error) => {
        if (abort.signal.aborted) return;
        console.error("The game could not start", error);
        setFailed(true);
      });

    return () => {
      abort.abort();
      engine.current?.dispose();
      engine.current = null;
    };
  }, []);

  const { result } = hud;
  useEffect(() => {
    if (!result) return;
    const margin = result.home - result.away;
    if (best !== null && best >= margin) return;
    setBest(margin);
    write(BEST_KEY, String(margin));
  }, [result, best]);

  const start = (mode: Mode) => {
    if (engine.current && hud.ready) engine.current.start(mode);
    else setQueued(mode);
  };
  // A click before the arena has loaded starts the game as soon as it has.
  useEffect(() => {
    if (!hud.ready || !queued || !engine.current) return;
    engine.current.start(queued);
    setQueued(null);
  }, [hud.ready, queued]);

  const toggleMuted = useCallback(() => {
    engine.current?.setMuted(!muted);
    write(MUTED_KEY, muted ? "0" : "1");
    setMuted(!muted);
  }, [muted]);

  const { phase, paused } = hud;
  useEffect(() => {
    if (phase !== "playing") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.code === "Escape" || event.code === "KeyP") engine.current?.setPaused(!paused);
      if (event.code === "KeyM") toggleMuted();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [phase, paused, toggleMuted]);

  const playing = phase === "playing" && !paused;

  return (
    <main className="fixed inset-0 overflow-hidden bg-home-ink font-home text-white">
      <div
        ref={host}
        role="img"
        aria-label="A basketball court at Madison Square Garden, seen from behind the player, with a full crowd."
        className={cn("absolute inset-0 transition-opacity duration-1000", hud.ready ? "opacity-100" : "opacity-0")}
      />
      <ShotMeter ref={meter} shot={hud.shot} />

      {playing && (
        <div className="pointer-events-none absolute inset-x-0 top-16 flex justify-center px-3 sm:top-3.5 xl:inset-x-auto xl:bottom-9 xl:left-12 xl:top-auto xl:px-0 [@media(pointer:coarse)]:!inset-x-0 [@media(pointer:coarse)]:!bottom-auto [@media(pointer:coarse)]:sm:!top-3.5">
          <ScoreBug hud={hud} />
        </div>
      )}
      {playing && hud.attempts === 0 && (
        <p className="pointer-events-none absolute inset-x-0 top-32 mx-auto w-fit max-w-[17.5em] text-balance sm:max-w-none rounded-3xl bg-home-ink/80 px-5 py-2.5 text-center text-[16px] font-medium leading-snug sm:top-20 xl:top-6 [@media(pointer:coarse)]:sm:!top-20">
          Hold <span className="[@media(pointer:coarse)]:hidden">Space</span>
          <span className="hidden [@media(pointer:coarse)]:inline">Shoot</span>, let go when the white line hits orange
        </p>
      )}
      {playing && engine.current && <TouchControls input={engine.current.input} />}

      {phase === "menu" && (
        <Panel title="Down 20 with a minute left" onEnter={() => start("comeback")}>
          <p className="mt-5 max-w-[30em] text-[18px] leading-snug lg:text-[21px]">
            {failed
              ? "The arena could not load. The game needs WebGL 2, so check that hardware acceleration is on in your browser, then reload."
              : "It’s the fourth quarter at the Garden and the Knicks need seven threes. You have the ball."}
          </p>
          {!failed && (
            <>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button type="button" className={PRIMARY} onClick={() => start("comeback")}>
                  <Play aria-hidden="true" className="h-[18px] w-[18px] fill-current" />
                  Play the last minute
                </button>
                <button type="button" className={SECONDARY} onClick={() => start("shootaround")}>
                  Just shoot around
                </button>
                <p role="status" className="text-[16px]">
                  {queued && "Getting the arena ready"}
                  {!queued && best !== null && (best > 0 ? `Your best finish: won by ${best}` : `Your best finish: lost by ${-best}`)}
                </p>
              </div>
              <div className="mt-8 border-t border-white/25 pt-5">
                <HowToPlay />
              </div>
            </>
          )}
          <p className="mt-5 max-w-[48em] text-[14px] leading-snug text-white/75">
            Made by a fan. Not affiliated with the Knicks, the NBA or Madison Square Garden. Running motion adapted from{" "}
            <a href="https://doi.org/10.1145/3522618" className={CREDIT_LINK}>
              100STYLE
            </a>{" "}
            by Mason, Starke and Komura,{" "}
            <a href="https://creativecommons.org/licenses/by/4.0/" className={CREDIT_LINK}>
              CC BY 4.0
            </a>
            .
          </p>
        </Panel>
      )}
      {!failed && <LoadingBall done={hud.ready} />}

      {phase === "playing" && paused && (
        <Panel title="Timeout" onEnter={() => engine.current?.setPaused(false)} className="bg-home-ink/45">
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" className={PRIMARY} onClick={() => engine.current?.setPaused(false)}>
              Keep playing
            </button>
            <button type="button" className={SECONDARY} onClick={() => start(hud.mode)}>
              Start over
            </button>
            <button type="button" className={SECONDARY} onClick={() => engine.current?.showMenu()}>
              Main menu
            </button>
          </div>
          <div className="mt-8 border-t border-white/25 pt-5">
            <HowToPlay />
          </div>
        </Panel>
      )}

      {phase === "over" && result && (
        <Panel title={`${headline(result)}, ${result.home}–${result.away}`} onEnter={() => start("comeback")}>
          <p className="mt-5 max-w-[30em] text-[18px] leading-snug lg:text-[21px]">{summary(result)}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" className={PRIMARY} onClick={() => start("comeback")}>
              Run it back
            </button>
            <button type="button" className={SECONDARY} onClick={() => start("shootaround")}>
              Just shoot around
            </button>
            <Link href="/" className={SECONDARY}>
              Back to my site
            </Link>
          </div>
        </Panel>
      )}

      <header className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between px-5 pt-3.5 lg:px-12 lg:pt-6 [&>*]:pointer-events-auto">
        <Link
          href="/"
          className={cn("flex items-center gap-3 rounded-full text-[17px] font-semibold lg:text-[19px]", FOCUS)}
        >
          <img
            src="/headshot-small.jpg"
            alt=""
            width={46}
            height={46}
            className="h-[38px] w-[38px] shrink-0 rounded-full object-cover object-[50%_34%] lg:h-[46px] lg:w-[46px]"
          />
          <span className={cn(phase === "playing" && "sr-only")}>Adam Soliman</span>
        </Link>
        <div className="flex gap-2">
          {phase === "playing" && (
            <button
              type="button"
              aria-label={paused ? "Keep playing" : "Pause"}
              className={ICON_BUTTON}
              onClick={(event) => {
                event.currentTarget.blur();
                engine.current?.setPaused(!paused);
              }}
            >
              {paused ? <Play aria-hidden="true" className="h-5 w-5 fill-current" /> : <Pause aria-hidden="true" className="h-5 w-5 fill-current" />}
            </button>
          )}
          <button
            type="button"
            aria-label="Sound"
            aria-pressed={!muted}
            className={ICON_BUTTON}
            onClick={(event) => {
              event.currentTarget.blur();
              toggleMuted();
            }}
          >
            {muted ? <VolumeX aria-hidden="true" className="h-5 w-5" /> : <Volume2 aria-hidden="true" className="h-5 w-5" />}
          </button>
        </div>
      </header>

      <p className="sr-only" aria-live="polite">
        {playing && hud.attempts > 0 &&
          (hud.mode === "comeback"
            ? `New York ${hud.home}, visitors ${hud.away}`
            : `${hud.makes} made of ${hud.attempts}`)}
      </p>
    </main>
  );
};

export default Basketball;
