import type { MetadataRoute } from "next";
import { RULES, SITE } from "@/lib/data";

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${SITE}/` }, { url: `${SITE}/rules` }, { url: `${SITE}/docs` }, ...RULES.map((r) => ({ url: `${SITE}/rules/${r.id}` }))];
}
