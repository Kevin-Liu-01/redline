import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "../globals.css";
import { Icon } from "@/components/icon";
import { REPO, RULES, SITE, VERSION } from "@/lib/data";
import { mono, sans } from "@/lib/fonts";
import { THEME_SCRIPT } from "@/lib/theme";
import { ThemeToggle } from "./theme-toggle";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "redline: code review that explains itself", template: "%s · redline" },
  description: `Drop a pull request or a diff. redline shows every changed file in full and writes ${RULES.length} kinds of problems as comments that say what is wrong, why it matters and what to do.`,
  openGraph: { type: "website", siteName: "redline", images: ["/screenshot.png"] },
  twitter: { card: "summary_large_image" },
  alternates: { types: { "text/plain": "/llms.txt", "application/json": "/rules.json" } },
};

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f7f6f3" }, { media: "(prefers-color-scheme: dark)", color: "#121211" }],
};

// The site's author: the same Person (by @id) as on www.kevinliu.studio, so search engines read one author across
// Kevin's sites.
const KEVIN = {
  "@type": "Person",
  "@id": "https://www.kevinliu.studio/#kevin",
  name: "Kevin Liu",
  url: "https://www.kevinliu.studio",
  sameAs: ["https://github.com/Kevin-Liu-01", "https://x.com/kevskgs", "https://www.linkedin.com/in/kevin-liu-princeton"],
};
const JSON_LD = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "redline",
  url: SITE,
  author: KEVIN,
  creator: KEVIN,
}).replace(/</g, "\\u003c");

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON_LD }} />
      </head>
      <body>
        <div className="sheet">
        <header className="top">
          <div className="top-in">
            <Link href="/" className="mark" aria-label="redline home">
              <i />
              redline
            </Link>
            <nav aria-label="Main">
              <Link href="/rules">Rules</Link>
              <Link href="/docs">Docs</Link>
              <a href={REPO} aria-label="GitHub repository">
                <Icon name="github" />
                <span className="wide">GitHub</span>
              </a>
              <ThemeToggle />
            </nav>
          </div>
        </header>
        {children}
        </div>
        <footer className="foot">
          <span>redline {VERSION}</span>
          <a href={`${REPO}/blob/main/LICENSE`}>MIT</a>
          <a href={`${REPO}/fork`}>Fork</a>
          <a href={`${REPO}/archive/refs/heads/main.zip`}>Download</a>
          <Link href="/llms.txt">llms.txt</Link>
          <Link href="/rules.json">rules.json</Link>
          <a href="https://www.kevinliu.studio">Kevin Liu</a>
        </footer>
      </body>
    </html>
  );
}
