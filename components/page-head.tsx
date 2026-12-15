import { PageLens } from "./page-lens";
import { WinBrackets } from "./win-brackets";

/*
 * A letter window: the letter printed from the riso proof (a halftone until the proof has rendered), inside four
 * bracket marks fitted to the letter's ink. On the homepage the lens opens from it; page titles print a still of the
 * proof and get their own loupe.
 */
export function Win({ at, i = 0, children }: { at: string; i?: number; children: string }) {
  return (
    <span className="win" style={{ ["--bp" as string]: at }} data-win={i} tabIndex={0} role="button" aria-label={`Look through the letter ${children}`}>
      <span className="glyph">{children}</span>
      <i className="brk tl" /><i className="brk tr" /><i className="brk bl" /><i className="brk br" />
    </span>
  );
}

/** A still of the homepage proof print, caught from the live scene. */
const PRINT = "/proof/print.webp";
const SPOTS = ["46% 48%", "58% 40%", "52% 58%", "62% 52%", "40% 44%"];

/** A centered giant title; the letters at `wins` are proof windows. */
export function PageHead({ title, wins = [], size = "sm", children }: { title: string; wins?: number[]; size?: "sm" | "md"; children?: React.ReactNode }) {
  return (
    <header className="page-head" style={wins.length ? { ["--proof-img" as string]: `url(${PRINT})`, ["--proof-size" as string]: "760px auto" } : undefined}>
      <h1 className={`giant ${size}`}>
        {[...title].map((ch, i) => (wins.includes(i) ? <Win key={i} i={wins.indexOf(i)} at={SPOTS[wins.indexOf(i) % SPOTS.length]}>{ch}</Win> : ch))}
      </h1>
      {wins.length > 0 && <><WinBrackets /><PageLens src={PRINT} /></>}
      {children}
    </header>
  );
}

/** Section links as one sticky pill under the header. */
export function PillNav({ items }: { items: [string, string][] }) {
  return (
    <nav className="pillnav" aria-label="On this page">
      {items.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
    </nav>
  );
}
