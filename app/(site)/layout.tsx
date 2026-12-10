import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "../globals.css";
import "../../src/redline/site/loader.css";
import { LogoMark, Wordmark } from "@/components/logo";
import { REPO, RULES, SITE } from "@/lib/data";
import { DESCRIPTION, KEVIN, KEYWORDS, NAME, TAGLINE, ld, pageMeta } from "@/lib/meta";
import { display, mono, sans } from "@/lib/fonts";
import { THEME_SCRIPT } from "@/lib/theme";
import { SiteFoot } from "./site-foot";
import { SiteNav } from "./site-nav";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: `${NAME}: ${TAGLINE.toLowerCase()}`, template: `%s · ${NAME}` },
  description: DESCRIPTION,
  applicationName: NAME,
  keywords: KEYWORDS,
  authors: [{ name: "Kevin Liu", url: "https://www.kevinliu.studio" }],
  creator: "Kevin Liu",
  publisher: "Kevin Liu",
  category: "developer tools",
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
  ...pageMeta({ description: DESCRIPTION, path: "/" }),
  alternates: {
    canonical: "/",
    types: { "text/plain": [{ url: "/llms.txt", title: "llms.txt" }, { url: "/llms-full.txt", title: "llms-full.txt" }], "application/json": "/rules.json" },
  },
};

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#e6e1d5" }, { media: "(prefers-color-scheme: dark)", color: "#0a0a09" }],
};

// The site's author is the same Person (by @id) as on www.kevinliu.studio, so search engines read one author
// across Kevin's sites.
const SITE_LD = { "@context": "https://schema.org", "@type": "WebSite", "@id": `${SITE}/#site`, name: NAME, url: `${SITE}/`, description: DESCRIPTION, inLanguage: "en", author: KEVIN, creator: KEVIN, publisher: KEVIN };

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} ${display.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={ld(SITE_LD)} />
      </head>
      <body>
        <div className="sheet">
        <header className="top">
          <div className="top-in">
            <Link href="/" className="mark" aria-label="redline home">
              <LogoMark />
              <Wordmark />
            </Link>
            <SiteNav repo={REPO} rules={RULES.length} />
          </div>
        </header>
        {children}
        </div>
        <SiteFoot />
      </body>
    </html>
  );
}
