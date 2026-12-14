import { readFileSync } from "node:fs";
import path from "node:path";

/** The viewer, fonts and icons live in the Python package; the web app serves the same files, built once. */
export const SITE_DIR = path.join(process.cwd(), "src", "redline", "site");
type Face = [family: string, file: string, style: string, weight: string];
/** fonts/fonts.json: "core" faces load with app.css; "extra" faces load from fonts.css only when a reader picks one in Display. */
const FONTS = JSON.parse(readFileSync(path.join(SITE_DIR, "fonts", "fonts.json"), "utf8")) as Record<"core" | "extra", Face[]>;
export const FONT_FILES = [...FONTS.core, ...FONTS.extra].map(([, file]) => file);

export function siteFile(name: string): Buffer {
  return readFileSync(path.join(SITE_DIR, name));
}

export function fontFaces(group: "core" | "extra"): string {
  return FONTS[group]
    .map(([family, file, style, weight]) => `@font-face { font-family: "${family}"; src: url(/fonts/${file}) format("woff2"); font-weight: ${weight}; font-style: ${style}; font-display: swap; }`)
    .join("\n");
}

export function viewerCss(): string {
  return siteFile("app.css").toString().replace("/*FONTS*/", fontFaces("core")).replace("/*LOADER*/", siteFile("loader.css").toString());
}
