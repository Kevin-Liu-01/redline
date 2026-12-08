/*
 * A letter window: the letter printed from the riso proof (a halftone until the proof has rendered), inside four
 * corner marks. Hovered or tapped, the frame grows into a window onto the live proof and the corners ride out with it.
 */
export function Win({ at, children }: { at: string; children: string }) {
  return (
    <span className="win" style={{ ["--bp" as string]: at }} tabIndex={0}>
      <span className="glyph">{children}</span>
      <span className="win-window" aria-hidden="true">
        <canvas />
        <i className="c tl" /><i className="c tr" /><i className="c bl" /><i className="c br" />
      </span>
    </span>
  );
}

const SPOTS = ["46% 48%", "58% 40%", "52% 58%", "62% 52%", "40% 44%"];

/** A centered giant title; the letters at `wins` are proof windows. */
export function PageHead({ title, wins = [], size = "sm", children }: { title: string; wins?: number[]; size?: "sm" | "md"; children?: React.ReactNode }) {
  return (
    <header className="page-head">
      <h1 className={`giant ${size}`}>
        {[...title].map((ch, i) => (wins.includes(i) ? <Win key={i} at={SPOTS[wins.indexOf(i) % SPOTS.length]}>{ch}</Win> : ch))}
      </h1>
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
