import type { Hud } from "@/game/hud";
import { cn } from "@/lib/utils";

const formatClock = (clock: number) => {
  if (clock < 10) return clock.toFixed(1);
  return `${Math.floor(clock / 60)}:${String(clock % 60).padStart(2, "0")}`;
};

const CELL = "flex items-center gap-1.5 px-2.5 sm:gap-3 sm:px-4";
const LABEL = "whitespace-nowrap text-[14px] font-semibold sm:text-[17px]";
const NUMBER = "text-[28px] font-extrabold leading-none tabular-nums tracking-[-0.02em] [font-stretch:75%] sm:text-[40px]";

/** Laid out like the score graphic on a TV broadcast. */
const ScoreBug = ({ hud }: { hud: Hud }) => {
  const hot = hud.streak >= 3;
  return (
    <div className="flex flex-col items-center gap-2 xl:flex-col-reverse xl:items-start [@media(pointer:coarse)]:!flex-col [@media(pointer:coarse)]:!items-center">
      <div className="flex h-12 overflow-hidden rounded-md text-white shadow-[0_6px_24px_rgb(0_0_0/0.45)] sm:h-14">
        {hud.mode === "comeback" ? (
          <>
            <div className={cn(CELL, "bg-garden-blue")}>
              <span className={LABEL}>New York</span>
              <span className={NUMBER}>{hud.home}</span>
            </div>
            <div className={cn(CELL, "bg-home-ink")}>
              <span className={LABEL}>Visitors</span>
              <span className={NUMBER}>{hud.away}</span>
            </div>
            <div className={cn(CELL, "bg-garden-orange text-home-ink")}>
              <span className={LABEL}>{hud.overtime ? "OT" : "4th"}</span>
              <span className={cn(NUMBER, "min-w-[1.75em] text-right")}>{formatClock(hud.clock ?? 0)}</span>
            </div>
          </>
        ) : (
          <>
            <div className={cn(CELL, "bg-garden-blue")}>
              <span className={NUMBER}>{hud.makes}</span>
              <span className={LABEL}>made</span>
            </div>
            <div className={cn(CELL, "bg-home-ink")}>
              <span className={NUMBER}>{hud.attempts}</span>
              <span className={LABEL}>{hud.attempts === 1 ? "shot" : "shots"}</span>
            </div>
          </>
        )}
      </div>
      {hud.streak >= 2 && (
        <p
          key={hud.streak}
          className={cn(
            "rounded-md px-3 py-1 text-[15px] font-semibold animate-in fade-in zoom-in-75 duration-200",
            hot ? "bg-garden-orange text-home-ink" : "bg-home-ink/80 text-white",
          )}
        >
          {hud.streak} in a row
        </p>
      )}
    </div>
  );
};

export default ScoreBug;
