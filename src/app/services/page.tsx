import type { Metadata } from "next";
import Services from "@/views/Services";

const description =
  "Website design, development, hosting and maintenance for small to medium businesses, by Adam Soliman.";

export const metadata: Metadata = {
  title: "Web Services",
  description,
  alternates: { canonical: "/services" },
  openGraph: {
    title: "Web Services | Adam Soliman",
    description,
    type: "website",
    url: "/services",
    siteName: "Adam Soliman",
    images: [{ url: "/logo.png", width: 1024, height: 1024, alt: "Adam Soliman" }],
  },
};

export default function ServicesPage() {
  return <Services />;
}
