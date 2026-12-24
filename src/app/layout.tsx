import type { Metadata } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "@/index.css";
import { Providers } from "./providers";

const homeFont = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-home",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://adamesoliman.com"),
  title: {
    default: "Adam Soliman | Full-Stack & AI Developer",
    template: "%s | Adam Soliman",
  },
  description:
    "Adam Soliman is an incoming software engineer at JPMorganChase and recent NYU computer science graduate who builds AI agents and full-stack products.",
  applicationName: "Adam Soliman",
  authors: [{ name: "Adam Soliman" }],
  creator: "Adam Soliman",
  publisher: "Adam Soliman",
  alternates: {
    canonical: "/",
  },
  keywords: [
    "Adam Soliman",
    "adamsoliman",
    "adamesoliman",
    "Full-Stack Developer",
    "AI Developer",
    "Machine Learning",
    "NYU Computer Science",
    "Software Developer Portfolio",
  ],
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    title: "Adam Soliman | Full-Stack & AI Developer",
    description:
      "Incoming software engineer at JPMorganChase and recent NYU computer science graduate who builds AI agents and full-stack products.",
    type: "website",
    url: "/",
    siteName: "Adam Soliman",
    locale: "en_US",
    images: [
      {
        url: "/logo.png",
        width: 1024,
        height: 1024,
        alt: "Adam Soliman",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Adam Soliman | Full-Stack & AI Developer",
    description:
      "Incoming software engineer at JPMorganChase and recent NYU computer science graduate who builds AI agents and full-stack products.",
    images: ["/logo.png"],
  },
  icons: {
    icon: "/favicon.ico",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={homeFont.variable}>
      <body>
        <Providers>{children}</Providers>
        <Analytics />
      </body>
    </html>
  );
}
