import { Group } from "three";

import type { Court, GameContext } from "@/game/core/types";
import { createBaskets } from "@/game/court/basket/basket";
import { createBin } from "@/game/court/bin";
import { createFloor } from "@/game/court/floor/floor";
import { createChairs } from "@/game/court/furniture/chairs";
import { createCoolers } from "@/game/court/furniture/coolers";
import { createScorersTable } from "@/game/court/furniture/scorersTable";

/** Everything at floor level that is not a person: hardwood, baskets, tables and chairs. */
export const createCourt = (ctx: GameContext): Court => {
  const bin = createBin();
  const floor = bin.add(createFloor(ctx));
  const baskets = bin.add(createBaskets(ctx));
  const table = bin.add(createScorersTable(ctx));
  const chairs = bin.add(createChairs());
  const coolers = bin.add(createCoolers());

  const object = new Group();
  object.name = "court";
  object.add(floor.mesh, baskets.object, table.object, chairs.object, coolers.object);
  return {
    object,
    update(dt) {
      baskets.update(dt);
      table.update();
    },
    dispose: () => bin.dispose(),
  };
};
