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

const mark = (tile: string, r: string) => svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 32" width="176" height="128"><rect x="2" y="3" width="26" height="26" rx="1.5" transform="rotate(-5 15 16)" fill="${tile}"/><path d="M8 26V17A7 7 0 0 1 15 10H18V16H16A2 2 0 0 0 14 18V26Z" fill="${r}"/><rect x="18" y="10" width="25" height="6" fill="${RED}"/></svg>`);
const wordmark = (ink: string) => svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100.2 28" width="400.8" height="112"><path fill="${ink}" d="M0 26H4V17.5C4 15.01 6.01 13 8.5 13H11.6V9H8.5C3.81 9 0 12.81 0 17.5ZM30.6 17.5C30.6 17.21 30.59 16.92 30.56 16.63C30.56 16.62 30.55 16.61 30.55 16.6C30.1 12.33 26.49 9 22.1 9C17.41 9 13.6 12.81 13.6 17.5C13.6 22.19 17.41 26 22.1 26C25.51 26 28.45 23.99 29.8 21.1H24.8C24.05 21.67 23.11 22 22.1 22C20.22 22 18.6 20.84 17.93 19.2H30.43C30.52 18.78 30.57 18.34 30.59 17.9C30.6 17.77 30.6 17.63 30.6 17.5ZM17.69 16.6C18.11 14.55 19.92 13 22.1 13C24.28 13 26.09 14.55 26.51 16.6H17.69ZM45.6 26H49.6V2L45.6 4.2V10.29C44.29 9.47 42.75 9 41.1 9C36.41 9 32.6 12.81 32.6 17.5C32.6 22.19 36.41 26 41.1 26C42.75 26 44.29 25.53 45.6 24.71ZM45.6 17.5C45.6 19.99 43.59 22 41.1 22C38.61 22 36.6 19.99 36.6 17.5C36.6 15.01 38.61 13 41.1 13C43.59 13 45.6 15.01 45.6 17.5ZM51.6 26H55.6V2L51.6 4.2ZM80.6 17.5C80.6 12.81 76.79 9 72.1 9C67.41 9 63.6 12.81 63.6 17.5V26H67.6V17.5C67.6 15.01 69.61 13 72.1 13C74.59 13 76.6 15.01 76.6 17.5V26H80.6ZM99.6 17.5C99.6 17.21 99.59 16.92 99.56 16.63C99.56 16.62 99.55 16.61 99.55 16.6C99.1 12.33 95.49 9 91.1 9C86.41 9 82.6 12.81 82.6 17.5C82.6 22.19 86.41 26 91.1 26C94.51 26 97.45 23.99 98.8 21.1H93.8C93.05 21.67 92.11 22 91.1 22C89.22 22 87.6 20.84 86.93 19.2H99.43C99.52 18.78 99.57 18.34 99.59 17.9C99.6 17.77 99.6 17.63 99.6 17.5ZM86.69 16.6C87.11 14.55 88.92 13 91.1 13C93.28 13 95.09 14.55 95.51 16.6H86.69Z"/><rect x="57.6" y="9" width="4" height="17" fill="${RED}"/><rect x="57" y="1.4" width="5.2" height="5.2" fill="${RED}" transform="rotate(-12 59.6 4)"/></svg>`);

export const SEV_WORD: Record<string, string> = { high: "likely bug", medium: "worth fixing", low: "smell" };

/** The tilted ink caption tab the site uses to label a panel. */
export function Caption({ children, red = false, icon, size = 22, t = LIGHT }: { children: React.ReactNode; red?: boolean; icon?: string; size?: number; t?: Palette }) {
  return (
    <div style={{ display: "flex", alignSelf: "flex-start", alignItems: "center", gap: 12, padding: icon ? "8px 18px 8px 12px" : "9px 16px", background: red ? RED : t.line, color: red ? "#fff" : t.paper, transform: "rotate(-1.5deg)", fontFamily: "Katagami Mono", fontSize: size, letterSpacing: 1.5, textTransform: "uppercase" }}>
      {icon ? <img src={iconUri(icon)} width={34} height={34} /> : null}
      {children}
    </div>
  );
}

/**
 * The card's colours. Light is the printed page every card uses; dark is the site's dark comic skin, for the README
 * header on GitHub's dark theme. Sheets stay cream in both, so text on a sheet is always ink.
 */
export type Palette = { paper: string; dots: string; ink: string; line: string; muted: string; code: string };
export const LIGHT: Palette = { paper: PAPER, dots: "rgba(22,21,20,.18)", ink: INK, line: INK, muted: MUTED, code: INK };
export const DARK: Palette = { paper: "#121211", dots: "rgba(239,233,220,.13)", ink: "#efe9dc", line: "#efe9dc", muted: "#a9a59d", code: "#1f1e1c" };

/** Dotted print screen, as the site's paper and halftone shading. */
const dots = (color: string, step = 16, r = 1.6) => ({
  backgroundImage: `radial-gradient(circle at ${step / 2}px ${step / 2}px, ${color} ${r}px, rgba(0,0,0,0) ${r + 0.5}px)`,
  backgroundSize: `${step}px ${step}px`,
  backgroundRepeat: "repeat" as const,
});
export const RED_DOTS = dots("rgba(227,56,31,.55)", 9, 2.2);

/** An inked comic panel: a flat sheet with a heavy border and a hard offset shadow, set a little off square. */
export function Panel({ children, tilt = 0, dark = false, t = LIGHT, style }: { children: React.ReactNode; tilt?: number; dark?: boolean; t?: Palette; style?: React.CSSProperties }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", background: dark ? t.code : SHEET, color: dark ? SHEET : INK, border: `4px solid ${t.line}`, boxShadow: `9px 9px 0 ${t.line}`, transform: tilt ? `rotate(${tilt}deg)` : undefined, ...style }}>
      {children}
    </div>
  );
}

/** A starburst sticker with its text, for one number worth shouting. */
export function Burst({ big, small, size = 200, t = LIGHT, style }: { big: string; small: string; size?: number; t?: Palette; style?: React.CSSProperties }) {
  const pts = Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 0.78 : 1;
    return `${(50 + 48 * r * Math.cos(a)).toFixed(1)},${(50 + 48 * r * Math.sin(a)).toFixed(1)}`;
  }).join(" ");
  const star = (fill: string, dx = 0) => svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 108 108"><polygon points="${pts}" transform="translate(${dx} ${dx})" fill="${fill}" stroke="${t.line}" stroke-width="2.6" stroke-linejoin="round"/></svg>`);
  return (
    <div style={{ display: "flex", position: "absolute", width: size, height: size, alignItems: "center", justifyContent: "center", transform: "rotate(-9deg)", ...style }}>
      <img src={star(t.line, 4)} width={size} height={size} style={{ position: "absolute", left: 0, top: 0 }} />
      <img src={star(RED)} width={size} height={size} style={{ position: "absolute", left: 0, top: 0 }} />
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", color: "#fff", marginTop: -4 }}>
        <span style={{ ...DISPLAY, fontSize: size * 0.3, lineHeight: 1 }}>{big}</span>
        <span style={{ fontFamily: "Katagami Mono", fontSize: size * 0.068, letterSpacing: 1, textTransform: "uppercase", marginTop: 4 }}>{small}</span>
      </div>
    </div>
  );
}

/** A card: dotted paper, the brand on top, the site's address in a tab at the foot (with `foot` beside it), and the page's own content between. */
export function card(content: React.ReactNode, { foot, t = LIGHT }: { foot?: string; t?: Palette } = {}) {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", padding: "38px 52px 34px", background: t.paper, ...dots(t.dots), fontFamily: "Katagami Sans", color: t.ink }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <img src={mark(t.ink, t.paper)} width={61} height={44} />
          <img src={wordmark(t.ink)} width={154} height={43} />
        </div>
        <div style={{ display: "flex", flex: 1, minHeight: 0 }}>{content}</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontFamily: "Katagami Mono", fontSize: 21 }}>
          <span style={{ color: t.muted }}>{foot}</span>
          <span style={{ display: "flex", padding: "6px 14px", background: t.line, color: t.paper, transform: "rotate(-1deg)" }}>{SITE.replace(/^https?:\/\//, "")}</span>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: FONTS },
  );
}
