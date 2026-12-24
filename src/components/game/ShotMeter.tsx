import { forwardRef } from "react";

import type { Hud } from "@/game/hud";
import type { Grade } from "@/game/core/events";

const LABELS: Record<Grade, string> = {
  early: "Too early",
  "slightly-early": "A touch early",
  perfect: "Perfect",
  "slightly-late": "A touch late",
  late: "Too late",
};

const arc = (radius: number) => {
  const angle = (70 * Math.PI) / 180;
  const x = (radius * Math.cos(angle)).toFixed(2);
  const y = (radius * Math.sin(angle)).toFixed(2);
  return `M ${x} ${y} A ${radius} ${radius} 0 0 0 ${x} -${y}`;
};

/**
 * Sits next to the player while a shot is charging. The engine moves it and fills the arcs every
 * frame (see game/play/meter.ts). Let go when the white line reaches the orange mark.
 */
const ShotMeter = forwardRef<HTMLDivElement, { shot: Hud["shot"] }>(({ shot }, ref) => (
  <div
    ref={ref}
    aria-hidden="true"
    className="group pointer-events-none absolute left-0 top-0 opacity-0 transition-opacity duration-150"
  >
    <svg viewBox="-110 -110 220 220" className="absolute h-[220px] w-[220px] -translate-x-1/2 -translate-y-1/2 fill-none sm:h-[260px] sm:w-[260px]">
      <path d={arc(88)} className="stroke-home-ink/60" strokeWidth={17} strokeLinecap="round" />
      <path d={arc(94)} data-arc="good" pathLength={1} className="stroke-white/45" strokeWidth={5} />
      <path d={arc(94)} data-arc="perfect" pathLength={1} className="stroke-garden-orange" strokeWidth={5} />
      <path
        d={arc(85)}
        data-arc="fill"
        pathLength={1}
        className="stroke-white group-data-[grade=perfect]:stroke-garden-orange"
        strokeWidth={8}
      />
    </svg>
    <p className="invisible absolute left-[118px] top-0 -translate-y-1/2 whitespace-nowrap rounded-2xl bg-home-ink/80 px-4 py-2 text-[20px] font-bold leading-tight text-white group-data-[grade=early]:visible group-data-[grade=late]:visible group-data-[grade=perfect]:visible group-data-[grade=slightly-early]:visible group-data-[grade=slightly-late]:visible group-data-[grade=perfect]:text-garden-orange group-data-[side=left]:!left-auto group-data-[side=left]:right-[64px] max-sm:left-[96px] max-sm:px-3 max-sm:py-1.5 max-sm:text-[17px]">
      {shot && LABELS[shot.grade]}
      <span className="block text-[15px] font-medium text-white">{shot && `${Math.round(shot.distance * 3.28084)} ft`}</span>
    </p>
  </div>
));
ShotMeter.displayName = "ShotMeter";

export default ShotMeter;
