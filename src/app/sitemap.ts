import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_SITE_URL || "https://jacobi.local";
  return [
    { url: `${base}/`, lastModified: new Date(), priority: 1 },
    { url: `${base}/docs/claims`, lastModified: new Date(), priority: 0.5 },
  ];
}
