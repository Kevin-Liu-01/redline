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
];

const svgUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

const SPRITE = readFileSync(join(root, "src/redline/site/icons.svg"), "utf8");
/** One comic icon from the sprite as a standalone image, with its CSS colour variables replaced by their print colours. */
export function iconUri(name: string) {
  const m = SPRITE.match(new RegExp(`<symbol id="i-c-${name}" viewBox="0 0 32 32">([\\s\\S]*?)</symbol>`));
  const body = (m?.[1] ?? "").replace(/var\(--ci-[a-z]+,(#[0-9a-fA-F]+)\)/g, "$1");
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 35 35" width="140" height="140">${body}</svg>`);
}

const MARK = svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 32" width="176" height="128"><rect x="2" y="3" width="26" height="26" rx="1.5" transform="rotate(-5 15 16)" fill="${INK}"/><path d="M8 26V17A7 7 0 0 1 15 10H18V16H16A2 2 0 0 0 14 18V26Z" fill="${SHEET}"/><rect x="18" y="10" width="25" height="6" fill="${RED}"/></svg>`);
const wordmark = (ink: string) => svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 101 28" width="404" height="112"><g fill="none" stroke="${ink}" stroke-width="4.4"><path d="M2.2 26V18.5a5.3 5.3 0 0 1 5.3-5.3H10.6"/><path d="M16.4 18.5H27A5.3 5.3 0 1 0 25.76 21.91"/><path d="M45.6 18.5a5.3 5.3 0 1 1-10.6 0a5.3 5.3 0 1 1 10.6 0"/><path d="M69.6 26V18.5a5.3 5.3 0 0 1 10.6 0V26"/><path d="M88.2 18.5H98.8A5.3 5.3 0 1 0 97.56 21.91"/></g><path fill="${ink}" d="M43.4 4.2L47.8 2V26H43.4ZM51.4 4.2L55.8 2V26H51.4Z"/><rect x="59.4" y="11" width="4.4" height="15" fill="${RED}"/><rect x="59" y="2.4" width="5.2" height="5.2" fill="${RED}" transform="rotate(-12 61.6 5)"/></svg>`);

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
          <img src={wordmark(INK)} width={166} height={46} />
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
