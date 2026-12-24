"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";

/** Next lists the code of a `dynamic` component in the HTML, so the browser fetches it with the page. */
const Engine = dynamic(() => import("@/game/engine").then(() => () => null));

/** Draws nothing. Without it, the engine would only start to download after the page's own code has run. */
const EnginePreload = () => (
  <Suspense>
    <Engine />
  </Suspense>
);

export default EnginePreload;
