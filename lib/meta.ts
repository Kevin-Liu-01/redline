import type { Metadata } from "next";
import { RULES, SITE, REPO, VERSION } from "./data";

export const NAME = "redline";
export const TAGLINE = "The superpowered diff viewer";
export const DESCRIPTION = `redline is a superpowered diff viewer. It shows a pull request or a diff as whole files and lints it for ${RULES.length} antipatterns a senior engineer would catch, above all the ones AI-written code leaves behind. Every flag says what is wrong, why it matters and what to write instead.`;
export const KEYWORDS = [
  "code review", "AI code review", "pull request review", "diff viewer", "static analysis", "linter", "code smells",
  "AI-generated code", "LLM code", "vibe coding", "agent prompt", "GitHub pull request", "open source",
];

/** Title, description, canonical link and social card text for one page. The card image comes from the route's opengraph-image. */
export function pageMeta({ title, description, path, type = "website" }: { title?: string; description: string; path: string; type?: "website" | "article" }): Metadata {
  const full = title ? `${title} · ${NAME}` : `${NAME}: ${TAGLINE.toLowerCase()}`;
  return {
    ...(title ? { title } : {}),
    description,
    alternates: { canonical: path },
    openGraph: { title: full, description, url: path, type, siteName: NAME, locale: "en_US" },
    twitter: { card: "summary_large_image", title: full, description, creator: "@kevskgs" },
  };
}

export const KEVIN = {
  "@type": "Person",
  "@id": "https://www.kevinliu.studio/#kevin",
  name: "Kevin Liu",
  url: "https://www.kevinliu.studio",
  sameAs: ["https://github.com/Kevin-Liu-01", "https://x.com/kevskgs", "https://www.linkedin.com/in/kevin-liu-princeton"],
};

export const APP_LD = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "@id": `${SITE}/#app`,
  name: NAME,
  url: `${SITE}/`,
  description: DESCRIPTION,
  applicationCategory: "DeveloperApplication",
  operatingSystem: "Web, macOS, Linux, Windows",
  softwareVersion: VERSION,
  license: "https://opensource.org/licenses/MIT",
  isAccessibleForFree: true,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  author: KEVIN,
  sameAs: [REPO],
  featureList: [
    "Whole-file, split and unified diff views",
    `${RULES.length} rules for AI-written code tells and classic code smells`,
    "Comments that explain why a line matters and how to fix it",
    "Export findings as an agent prompt, Markdown or a GitHub review",
    "JSON API and command line",
  ],
};

/** Server-rendered JSON-LD. The text is escaped so a "<" in data can never close the script element. */
export function ld(data: object) {
  return { __html: JSON.stringify(data).replace(/</g, "\\u003c") };
}
