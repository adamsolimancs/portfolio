export type QualityTier = "high" | "medium" | "low";

export type Quality = {
  tier: QualityTier;
  /** Upper limit for devicePixelRatio. */
  pixelRatio: number;
  shadowSize: number;
  /** Share of seats that get a person, 0 to 1. */
  crowdDensity: number;
  /** Floor reflection width as a share of the canvas. 0 turns it off. */
  reflection: number;
  /** Show the live camera on the scoreboard. */
  feed: boolean;
  bloom: boolean;
  samples: number;
};

const TIERS: Record<QualityTier, Quality> = {
  high: { tier: "high", pixelRatio: 1.5, shadowSize: 2048, crowdDensity: 0.96, reflection: 0.4, feed: true, bloom: true, samples: 4 },
  medium: { tier: "medium", pixelRatio: 1.25, shadowSize: 1024, crowdDensity: 0.8, reflection: 0.33, feed: true, bloom: true, samples: 4 },
  low: { tier: "low", pixelRatio: 1, shadowSize: 1024, crowdDensity: 0.5, reflection: 0, feed: false, bloom: false, samples: 0 },
};

export const qualityFor = (tier: QualityTier): Quality => ({ ...TIERS[tier] });

/** Name of the graphics chip where the browser shares it, for example "Apple M3" or "Intel Iris". */
const readGpuName = () => {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return "";
  const name = String(gl.getParameter(gl.RENDERER) ?? "");
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return name;
};

export const detectQuality = (): Quality => {
  const forced = new URLSearchParams(window.location.search).get("quality");
  if (forced === "high" || forced === "medium" || forced === "low") return qualityFor(forced);

  const touch = window.matchMedia("(pointer: coarse)").matches;
  const cores = navigator.hardwareConcurrency || 4;
  const gpu = readGpuName();
  if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) return qualityFor("low");
  if (/intel|mali|adreno/i.test(gpu)) return qualityFor(touch ? "low" : "medium");
  if (touch) return qualityFor(cores >= 6 ? "medium" : "low");
  return qualityFor(cores >= 8 ? "high" : "medium");
};
