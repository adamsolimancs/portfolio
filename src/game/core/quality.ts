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
  high: { tier: "high", pixelRatio: 1.75, shadowSize: 2048, crowdDensity: 0.96, reflection: 0.5, feed: true, bloom: true, samples: 4 },
  medium: { tier: "medium", pixelRatio: 1.25, shadowSize: 1024, crowdDensity: 0.8, reflection: 0.33, feed: true, bloom: true, samples: 4 },
  low: { tier: "low", pixelRatio: 1, shadowSize: 1024, crowdDensity: 0.5, reflection: 0, feed: false, bloom: false, samples: 0 },
};

export const qualityFor = (tier: QualityTier): Quality => ({ ...TIERS[tier] });

export const detectQuality = (): Quality => {
  const forced = new URLSearchParams(window.location.search).get("quality");
  if (forced === "high" || forced === "medium" || forced === "low") return qualityFor(forced);

  const touch = window.matchMedia("(pointer: coarse)").matches;
  const cores = navigator.hardwareConcurrency || 4;
  if (touch) return qualityFor(cores >= 6 ? "medium" : "low");
  return qualityFor(cores >= 8 ? "high" : "medium");
};
