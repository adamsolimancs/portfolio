import { cn } from "@/lib/utils";

export const FOCUS =
  "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-white";

const BUTTON = cn(
  "inline-flex min-h-12 items-center justify-center gap-2.5 rounded-full px-6 text-[17px] font-semibold transition-colors",
  FOCUS,
);

export const PRIMARY = cn(BUTTON, "bg-garden-orange text-home-ink hover:bg-white");
export const SECONDARY = cn(BUTTON, "bg-white/15 text-white backdrop-blur-sm hover:bg-white hover:text-home-ink");

/** The narrow, heavy cut of the site's typeface, for numbers and headlines painted like a gym wall. */
export const POSTER = "font-extrabold leading-[0.9] tracking-[-0.005em] [font-stretch:75%]";
