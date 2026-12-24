import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: "https://adamesoliman.com/",
      changeFrequency: "monthly",
      priority: 1,
    },
    {
      url: "https://adamesoliman.com/services",
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: "https://adamesoliman.com/basketball",
      changeFrequency: "yearly",
      priority: 0.5,
    },
  ];
}
