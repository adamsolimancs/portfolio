import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

const Key = ({ children, className }: { children: ReactNode; className?: string }) => (
  <kbd
    className={cn(
      "inline-grid h-8 min-w-8 place-items-center rounded-md border border-white/40 bg-home-ink/70 px-2 font-home text-[15px] font-semibold shadow-[inset_0_-2px_0_rgb(255_255_255/0.25)]",
      className,
    )}
  >
    {children}
  </kbd>
);

const Row = ({ keys, children }: { keys: ReactNode; children: ReactNode }) => (
  <div className="flex items-center gap-3">
    <dt className="flex shrink-0 gap-1">{keys}</dt>
    <dd className="leading-snug">{children}</dd>
  </div>
);

/** Shows keys to people with a keyboard and thumbs to people on a touch screen. */
const HowToPlay = () => (
  <>
    <dl className="flex flex-wrap gap-x-9 gap-y-3 text-[16px] [@media(pointer:coarse)]:hidden">
      <Row keys={<><Key>W</Key><Key>A</Key><Key>S</Key><Key>D</Key></>}>or arrow keys to move</Row>
      <Row keys={<Key>Shift</Key>}>to sprint</Row>
      <Row keys={<Key className="min-w-24">Space</Key>}>
        Hold to shoot, let go on the orange mark. Run at the rim and press it to dunk.
      </Row>
    </dl>
    <p className="hidden max-w-[34em] text-[16px] leading-snug [@media(pointer:coarse)]:block">
      Move with the stick. Hold Shoot and let go on the orange mark. Run at the rim and tap it to dunk.
    </p>
  </>
);

export default HowToPlay;
