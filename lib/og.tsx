import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { SITE } from "./data";

/*
 * Social cards, drawn like the site: a printed comic page. Dotted paper, flat sheets cut a little off square, ink
 * captions, one red. Every card carries the mark and the drawn wordmark. Fonts are static Katagami cuts in
 * lib/og-fonts (scripts/og_fonts.py); icons come from the viewer's sprite with their colour variables resolved.
 */
export const OG_SIZE = { width: 1200, height: 630 };
export const INK = "#161514";
export const PAPER = "#e6e1d5";
export const SHEET = "#fbfaf6";
export const RED = "#e3381f";
export const MUTED = "#5d5953";

const root = process.cwd();
const font = (name: string) => readFileSync(join(root, "lib/og-fonts", name));
const FONTS = [
  { name: "Katagami Sans", data: font("KatagamiSans-Regular.ttf"), weight: 400 as const, style: "normal" as const },
  { name: "Katagami Sans", data: font("KatagamiSans-Semibold.ttf"), weight: 600 as const, style: "normal" as const },
  { name: "Katagami Mono", data: font("KatagamiMono-Medium.ttf"), weight: 500 as const, style: "normal" as const },
  { name: "Redline Display", data: font("RedlineDisplay.ttf"), weight: 700 as const, style: "normal" as const },
];

/** Headlines are set in Redline Display, the face the wordmark is cut from. */
export const DISPLAY = { fontFamily: "Redline Display", fontWeight: 700 } as const;

const svgUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

const SPRITE = readFileSync(join(root, "src/redline/site/icons.svg"), "utf8");
/** One comic icon from the sprite as a standalone image, with its CSS colour variables replaced by their print colours. */
export function iconUri(name: string) {
  const m = SPRITE.match(new RegExp(`<symbol id="i-c-${name}" viewBox="0 0 32 32">([\\s\\S]*?)</symbol>`));
  const body = (m?.[1] ?? "").replace(/var\(--ci-[a-z]+,(#[0-9a-fA-F]+)\)/g, "$1");
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 35 35" width="140" height="140">${body}</svg>`);
}

const MARK = svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 32" width="176" height="128"><rect x="2" y="3" width="26" height="26" rx="1.5" transform="rotate(-5 15 16)" fill="${INK}"/><path d="M8 26V17A7 7 0 0 1 15 10H18V16H16A2 2 0 0 0 14 18V26Z" fill="${SHEET}"/><rect x="18" y="10" width="25" height="6" fill="${RED}"/></svg>`);
const wordmark = (ink: string) => svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100.2 28" width="400.8" height="112"><path fill="${ink}" d="M0 26H4V17.5C4 15.01 6.01 13 8.5 13H11.6V9H8.5C3.81 9 0 12.81 0 17.5ZM30.6 17.5C30.6 17.21 30.59 16.92 30.56 16.63C30.56 16.62 30.55 16.61 30.55 16.6C30.1 12.33 26.49 9 22.1 9C17.41 9 13.6 12.81 13.6 17.5C13.6 22.19 17.41 26 22.1 26C25.51 26 28.45 23.99 29.8 21.1H24.8C24.05 21.67 23.11 22 22.1 22C20.22 22 18.6 20.84 17.93 19.2H30.43C30.52 18.78 30.57 18.34 30.59 17.9C30.6 17.77 30.6 17.63 30.6 17.5ZM17.69 16.6C18.11 14.55 19.92 13 22.1 13C24.28 13 26.09 14.55 26.51 16.6H17.69ZM45.6 26H49.6V2L45.6 4.2V10.29C44.29 9.47 42.75 9 41.1 9C36.41 9 32.6 12.81 32.6 17.5C32.6 22.19 36.41 26 41.1 26C42.75 26 44.29 25.53 45.6 24.71ZM45.6 17.5C45.6 19.99 43.59 22 41.1 22C38.61 22 36.6 19.99 36.6 17.5C36.6 15.01 38.61 13 41.1 13C43.59 13 45.6 15.01 45.6 17.5ZM51.6 26H55.6V2L51.6 4.2ZM80.6 17.5C80.6 12.81 76.79 9 72.1 9C67.41 9 63.6 12.81 63.6 17.5V26H67.6V17.5C67.6 15.01 69.61 13 72.1 13C74.59 13 76.6 15.01 76.6 17.5V26H80.6ZM99.6 17.5C99.6 17.21 99.59 16.92 99.56 16.63C99.56 16.62 99.55 16.61 99.55 16.6C99.1 12.33 95.49 9 91.1 9C86.41 9 82.6 12.81 82.6 17.5C82.6 22.19 86.41 26 91.1 26C94.51 26 97.45 23.99 98.8 21.1H93.8C93.05 21.67 92.11 22 91.1 22C89.22 22 87.6 20.84 86.93 19.2H99.43C99.52 18.78 99.57 18.34 99.59 17.9C99.6 17.77 99.6 17.63 99.6 17.5ZM86.69 16.6C87.11 14.55 88.92 13 91.1 13C93.28 13 95.09 14.55 95.51 16.6H86.69Z"/><rect x="57.6" y="9" width="4" height="17" fill="${RED}"/><rect x="57" y="1.4" width="5.2" height="5.2" fill="${RED}" transform="rotate(-12 59.6 4)"/></svg>`);

export const SEV_WORD: Record<string, string> = { high: "likely bug", medium: "worth fixing", low: "smell" };

/** The tilted ink caption tab the site uses to label a panel. */
export function Caption({ children, red = false, icon }: { children: React.ReactNode; red?: boolean; icon?: string }) {
  return (
    <div style={{ display: "flex", alignSelf: "flex-start", alignItems: "center", gap: 12, padding: icon ? "8px 18px 8px 12px" : "10px 18px", background: red ? RED : INK, color: red ? "#fff" : SHEET, transform: "rotate(-1.5deg)", fontFamily: "Katagami Mono", fontSize: 22, letterSpacing: 1.5, textTransform: "uppercase" }}>
      {icon ? <img src={iconUri(icon)} width={34} height={34} style={{ filter: "none" }} /> : null}
      {children}
    </div>
  );
}

/** A card: dotted paper, the brand on top, the site's address at the foot, and the page's own content between. */
export function card(content: React.ReactNode, foot?: string) {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", padding: "44px 56px 40px", background: PAPER, backgroundImage: "radial-gradient(circle at 8px 8px, rgba(22,21,20,.2) 1.5px, rgba(22,21,20,0) 2px)", backgroundSize: "16px 16px", backgroundRepeat: "repeat", fontFamily: "Katagami Sans", color: INK }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <img src={MARK} width={66} height={48} />
          <img src={wordmark(INK)} width={165} height={46} />
        </div>
        <div style={{ display: "flex", flex: 1, minHeight: 0 }}>{content}</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontFamily: "Katagami Mono", fontSize: 22, color: MUTED }}>
          <span>{foot ?? "Open source · MIT"}</span>
          <span>{SITE.replace(/^https?:\/\//, "")}</span>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: FONTS },
  );
}
