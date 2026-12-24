import { useRef, type PointerEvent } from "react";

import type { Input } from "@/game/play/input";

const REACH = 52;

/** A thumb stick on the left and a shoot button on the right, shown only on touch screens. */
const TouchControls = ({ input }: { input: Input }) => {
  const knob = useRef<HTMLDivElement>(null);
  const finger = useRef<{ id: number; x: number; y: number } | null>(null);

  const move = (x: number, y: number) => {
    const length = Math.hypot(x, y);
    const scale = length > REACH ? REACH / length : 1;
    if (knob.current) knob.current.style.transform = `translate(${x * scale}px, ${y * scale}px)`;
    input.setStick((x * scale) / REACH, (-y * scale) / REACH);
  };

  const onStickDown = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    finger.current = { id: event.pointerId, x: box.left + box.width / 2, y: box.top + box.height / 2 };
    event.currentTarget.setPointerCapture(event.pointerId);
    move(event.clientX - finger.current.x, event.clientY - finger.current.y);
  };
  const onStickMove = (event: PointerEvent) => {
    if (finger.current?.id !== event.pointerId) return;
    move(event.clientX - finger.current.x, event.clientY - finger.current.y);
  };
  const onStickEnd = (event: PointerEvent) => {
    if (finger.current?.id !== event.pointerId) return;
    finger.current = null;
    move(0, 0);
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden touch-none select-none items-end justify-between px-6 pb-[max(2rem,env(safe-area-inset-bottom))] [@media(pointer:coarse)]:flex">
      <div
        className="pointer-events-auto grid h-36 w-36 place-items-center rounded-full border-2 border-white/35 bg-home-ink/35"
        onPointerDown={onStickDown}
        onPointerMove={onStickMove}
        onPointerUp={onStickEnd}
        onPointerCancel={onStickEnd}
        onLostPointerCapture={onStickEnd}
      >
        <div ref={knob} className="h-16 w-16 rounded-full bg-white/85" />
      </div>
      <button
        type="button"
        className="pointer-events-auto h-28 w-28 rounded-full bg-garden-orange text-[19px] font-bold text-home-ink [-webkit-touch-callout:none] active:bg-white"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          input.pressShoot(event.timeStamp);
        }}
        onPointerUp={(event) => input.releaseShoot(event.timeStamp)}
        onPointerCancel={(event) => input.releaseShoot(event.timeStamp)}
        onContextMenu={(event) => event.preventDefault()}
      >
        Shoot
      </button>
    </div>
  );
};

export default TouchControls;
