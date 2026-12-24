import { useEffect, useRef, type ReactNode } from "react";

import { POSTER } from "@/components/game/styles";
import { cn } from "@/lib/utils";

type PanelProps = {
  title: string;
  children: ReactNode;
  /** Runs on Enter while the title has focus, so a rematch never needs the mouse. */
  onEnter?: () => void;
  className?: string;
};

/** Headline and actions over the live arena: the menu, the pause screen and the final score. */
const Panel = ({ title, children, onEnter, className }: PanelProps) => {
  const heading = useRef<HTMLHeadingElement>(null);

  // Focus the title and not a button: Space is still being hammered when the horn sounds.
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  return (
    <div
      className={cn(
        "absolute inset-0 flex flex-col overflow-y-auto bg-[linear-gradient(to_top,hsl(var(--home-ink)/0.94),hsl(var(--home-ink)/0.72)_30%,hsl(var(--home-ink)/0.22)_62%,transparent_85%)] px-5 pb-6 pt-20 animate-in fade-in duration-500 lg:px-12 lg:pb-10",
        className,
      )}
    >
      <h1
        ref={heading}
        tabIndex={-1}
        onKeyDown={(event) => event.key === "Enter" && onEnter?.()}
        className={cn("mt-auto max-w-[7em] text-balance text-[clamp(44px,min(15vw,15vh),136px)] outline-none", POSTER)}
      >
        {title}
      </h1>
      {children}
    </div>
  );
};

export default Panel;
