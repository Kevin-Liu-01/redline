import type { MetadataRoute } from "next";
import { RULES, SITE } from "@/lib/data";

// Every page is built from the same data at deploy time, so the build time is when each last changed.
const BUILT = new Date();

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE}/`, lastModified: BUILT, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE}/rules`, lastModified: BUILT, changeFrequency: "weekly", priority: 0.9 },
    { url: `${SITE}/docs`, lastModified: BUILT, changeFrequency: "weekly", priority: 0.8 },
    ...RULES.map((r) => ({ url: `${SITE}/rules/${r.id}`, lastModified: BUILT, changeFrequency: "monthly" as const, priority: 0.6 })),
  ];
}
