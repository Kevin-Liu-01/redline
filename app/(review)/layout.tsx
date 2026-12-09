import type { Metadata, Viewport } from "next";
import { SKIN_SCRIPT, THEME_SCRIPT } from "@/lib/theme";

/* The review screen is the same viewer the CLI writes, so it gets its own document: no site chrome, no shared CSS. */
export const metadata: Metadata = { title: "Review · redline", robots: { index: false } };
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f7f6f3" }, { media: "(prefers-color-scheme: dark)", color: "#121211" }] };

export default function ReviewLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT + SKIN_SCRIPT }} />
        <link rel="stylesheet" href="/viewer/app.css" />
        <link rel="preload" href="/fonts/KatagamiMono.woff2" as="font" type="font/woff2" crossOrigin="" />
      </head>
      <body>{children}</body>
    </html>
  );
}
