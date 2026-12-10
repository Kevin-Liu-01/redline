import type { MetadataRoute } from "next";
import { SITE } from "@/lib/data";

// Reviews are private to the browser that made them, so /review stays out of indexes. Everything else, including
// /llms.txt and /rules.json for agents, is open.
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/review", "/api/"] }], sitemap: `${SITE}/sitemap.xml`, host: SITE };
}
