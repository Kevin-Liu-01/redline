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

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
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
                <Icon name="github-logo" />
                <span className="wide">GitHub</span>
              </a>
              <ThemeToggle />
            </nav>
          </div>
        </header>
        {children}
        <footer className="foot">
          <span>redline {VERSION}</span>
          <a href={`${REPO}/blob/main/LICENSE`}>MIT license</a>
          <a href={`${REPO}/fork`}>Fork</a>
          <a href={`${REPO}/archive/refs/heads/main.zip`}>Download</a>
          <Link href="/llms.txt">llms.txt</Link>
          <Link href="/rules.json">rules.json</Link>
          <span>Katagami type, Phosphor icons</span>
        </footer>
      </body>
    </html>
  );
}
