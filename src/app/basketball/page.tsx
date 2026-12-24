import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import EnginePreload from "@/components/game/EnginePreload";
import { preloadPlayer } from "@/game/download";
import Basketball from "@/views/Basketball";

const description =
  "Shoot hoops at a sold-out Madison Square Garden. A 3D basketball game by Adam Soliman that runs in your browser.";

// The rest of the site loads only the weights. The scoreboard also needs the narrow cut.
const gameFont = Bricolage_Grotesque({
  subsets: ["latin"],
  axes: ["wdth", "opsz"],
  variable: "--font-home",
});

export const metadata: Metadata = {
  title: "Basketball at the Garden",
  description,
  alternates: { canonical: "/basketball" },
  openGraph: {
    title: "Basketball at the Garden | Adam Soliman",
    description,
    type: "website",
    url: "/basketball",
    siteName: "Adam Soliman",
    images: [{ url: "/logo.png", width: 1024, height: 1024, alt: "Adam Soliman" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#122a4f",
  viewportFit: "cover",
};

export default function BasketballPage() {
  preloadPlayer();
  return (
    <div className={gameFont.variable}>
      <Basketball />
      <EnginePreload />
    </div>
  );
}
