import { readFileSync } from "node:fs";
import path from "node:path";

/** The viewer, fonts and icons live in the Python package; the web app serves the same files, built once. */
export const SITE_DIR = path.join(process.cwd(), "src", "redline", "site");
export const FONT_FILES = ["KatagamiSans.woff2", "KatagamiSans-Italic.woff2", "KatagamiMono.woff2", "RedlineDisplay.woff2"];

export function siteFile(name: string): Buffer {
  return readFileSync(path.join(SITE_DIR, name));
}

export function viewerCss(): string {
  const faces = [
    ["Katagami Sans", "KatagamiSans.woff2", "normal"],
    ["Katagami Sans", "KatagamiSans-Italic.woff2", "italic"],
    ["Katagami Mono", "KatagamiMono.woff2", "normal"],
    ["Redline Display", "RedlineDisplay.woff2", "normal"],
  ]
    .map(([family, file, style]) => `@font-face { font-family: "${family}"; src: url(/fonts/${file}) format("woff2"); font-weight: 100 900; font-style: ${style}; font-display: swap; }`)
    .join("\n");
  return siteFile("app.css").toString().replace("/*FONTS*/", faces).replace("/*LOADER*/", siteFile("loader.css").toString());
}
