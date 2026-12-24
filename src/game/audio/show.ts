import type { Bank } from "@/game/audio/bank";
import { createCourtSounds } from "@/game/audio/court";
import { createCrowdSounds } from "@/game/audio/crowd";
import { createHouseSounds } from "@/game/audio/house";
import type { Mixer } from "@/game/audio/mixer";
import type { Random } from "@/game/audio/synth";
import type { GameContext } from "@/game/core/types";

export type Show = { update: () => void; dispose: () => void };

/** Levels and tunes change far slower than frames do, so they are refreshed at this interval in seconds. */
const REFRESH = 0.05;

/** Decides who reacts to what: the ball, the people, the organist. */
export const createShow = (ctx: GameContext, mixer: Mixer, bank: Bank, random: Random): Show => {
  const { events, state } = ctx;
  const court = createCourtSounds(mixer, bank, ctx.camera, random);
  const crowd = createCrowdSounds(mixer, bank, state, random);
  const house = createHouseSounds(mixer, state, random);

  const unsubscribe = [
    events.on("ball:hit", court.hit),
    events.on("ball:net", court.net),
    events.on("dribble", court.dribble),
    events.on("footstep", court.step),
    events.on("squeak", court.squeak),
    events.on("ball:caught", court.caught),
    events.on("shot:release", (shot) => {
      crowd.leanIn(shot);
      house.busy();
    }),
    events.on("shot:made", (shot) => {
      if (shot.dunk) court.slam();
      crowd.roarFor(shot);
      house.busy();
      house.streak(shot.streak);
    }),
    events.on("shot:missed", (shot) => {
      crowd.groanFor(shot);
      house.busy();
    }),
    events.on("game:start", () => {
      crowd.tipOff();
      house.tipOff();
    }),
    events.on("clock:tick", ({ seconds }) => house.tick(seconds)),
    events.on("clock:zero", ({ shotInAir }) => {
      house.horn(shotInAir);
      crowd.horn(shotInAir);
    }),
    events.on("game:overtime", () => {
      crowd.overtime();
      house.overtime();
    }),
    events.on("game:buzzer", ({ won }) => {
      crowd.final(won);
      if (won) house.victory();
      else house.hushNow();
    }),
  ];

  let refreshed = -1;
  return {
    update() {
      const now = mixer.context.currentTime;
      if (now - refreshed < REFRESH) return;
      refreshed = now;
      mixer.keepAlive();
      crowd.update();
      house.update();
    },
    dispose() {
      unsubscribe.forEach((off) => off());
    },
  };
};
