import { useState } from "react";

import { cn } from "@/lib/utils";

/**
 * A ball dribbling on an unlit floor until the arena is ready, then it fades as the lights come up.
 * It is part of the server's HTML and moves with CSS transforms alone, so it starts before any script
 * has loaded and keeps bouncing while the arena is being built.
 */
const LoadingBall = ({ done }: { done: boolean }) => {
  const [gone, setGone] = useState(false);
  if (gone) return null;

  return (
    <div
      onTransitionEnd={() => setGone(true)}
      className={cn(
        "pointer-events-none absolute left-1/2 top-[17%] transition-opacity duration-500 landscape:left-[80%] landscape:top-1/2 lg:landscape:left-[70%]",
        done && "opacity-0",
      )}
    >
      <p role="status" className="sr-only">
        {!done && "Loading the arena"}
      </p>
      <div aria-hidden="true" className="loading-ball">
        <span className="loading-ball-ring" />
        <span className="loading-ball-shadow" />
        <span className="loading-ball-bounce">
          <svg viewBox="0 0 48 48" className="loading-ball-spin">
            <circle cx="24" cy="24" r="23" className="fill-garden-orange" />
            <path
              d="M24 1V47M1 24H47M8.5 6.2C17 15 17 33 8.5 41.8M39.5 6.2C31 15 31 33 39.5 41.8"
              className="fill-none stroke-home-ink"
              strokeWidth="2"
            />
          </svg>
        </span>
      </div>
    </div>
  );
};

export default LoadingBall;
