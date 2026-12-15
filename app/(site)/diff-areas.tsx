"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import hero from "@/app/_data/hero.json";
import type { HeroCard } from "@/lib/hero-diffs";
import { Icon } from "@/components/icon";

/* Where diff windows may appear, in percent of the hero: the margins around the headline and the input.
   Top slots hang from their top edge; bottom slots stand on their bottom edge, so an opened comment grows into the hero, never out of it. */
const SLOTS: { x: number; top?: number; bottom?: number }[] = [
  { x: 3, top: 9 }, { x: 72, top: 7 }, { x: 1.5, bottom: 22 }, { x: 75.5, bottom: 24 }, { x: 58, bottom: 3 }, { x: 28, bottom: 2 },
];
type Note = { key: number; slot: number; snip: number; leaving?: boolean };

/* Inside each shadow root: Pierre's stylesheet, then redline's flag on top of it. */
const FLAG_CSS = `
:host { --diffs-font-family: var(--font-mono), ui-monospace, monospace; --diffs-header-font-family: var(--font-sans), sans-serif;
  --diffs-font-size: 11.5px; --diffs-line-height: 19px; --diffs-light-bg: var(--da-bg); --diffs-dark-bg: var(--da-bg); color-scheme: inherit; }
pre { background: transparent !important; }
[data-rl-flag] { background-color: color-mix(in srgb, var(--red) 13%, transparent) !important; }
[data-rl-flag][data-column-number] { color: var(--red) !important; }
mark.rl { color: inherit; background: color-mix(in srgb, var(--red) 24%, transparent); border-radius: 2px; box-shadow: inset 0 -2px 0 var(--red); }
:host([data-sev="low"]) mark.rl { background: none; }
[data-annotation-content] { padding: 0 !important; background: none !important; }
`;

let sheet: CSSStyleSheet | null = null;
function sharedSheet(css: string) {
  if (!sheet) { sheet = new CSSStyleSheet(); sheet.replaceSync(css + FLAG_CSS); }
  return sheet;
}

/** Wraps the flagged characters of one rendered line in <mark>, across Pierre's token spans. */
function markSpans(line: Element, raw: number[][]) {
  // Two flags can cover overlapping characters: merge them into disjoint ranges first.
  const spans: number[][] = [];
  for (const [a, b] of [...raw].sort((x, y) => x[0] - y[0])) {
    const last = spans[spans.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b); else spans.push([a, b]);
  }
  const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  let at = 0;
  for (const node of nodes) {
    const start = at, end = at + node.data.length;
    at = end;
    const hits = spans.map(([a, b]) => [Math.max(a, start), Math.min(b, end)]).filter(([a, b]) => a < b);
    for (const [a, b] of hits.reverse()) {
      const mid = node.splitText(a - start);
      mid.splitText(b - a);
      const m = document.createElement("mark");
      m.className = "rl";
      mid.replaceWith(m);
      m.append(mid);
    }
  }
}

export function PierreCode({ card, css, children }: { card: HeroCard; css: string; children: React.ReactNode }) {
  const attach = useCallback((el: HTMLDivElement | null) => {
    if (!el || el.shadowRoot) return;
    const root = el.attachShadow({ mode: "open" });
    root.adoptedStyleSheets = [sharedSheet(css)];
    root.innerHTML = card.html;
    for (const n of root.querySelectorAll(`[data-line="${card.line}"]:not([data-line-type="change-deletion"]), [data-column-number="${card.line}"]:not([data-line-type="change-deletion"])`)) {
      n.setAttribute("data-rl-flag", "");
      if (n.hasAttribute("data-line")) markSpans(n, card.spans);
    }
  }, [card, css]);
  return <div className="da-code" data-sev={card.severity} ref={attach}>{children}</div>;
}

const tick = (s: string) => s.split(/(`[^`]+`)/g).map((p, i) => (p.startsWith("`") && p.endsWith("`") ? <code key={i}>{p.slice(1, -1)}</code> : p));

/**
 * Real hunks from the demo change drift into the margins, each with redline's flag on the exact characters.
 * Hovering one holds it: the others step back, and redline's comment opens under the flagged line.
 */
export function DiffAreas({ cards, css }: { cards: HeroCard[]; css: string }) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [hot, setHot] = useState<number | null>(null);
  const hotRef = useRef<number | null>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setNotes([{ key: 0, slot: 1, snip: 1 }, { key: 1, slot: 2, snip: 6 }]);
      return;
    }
    let n = 0;
    const step = () => {
      if (hotRef.current !== null) return;  // nothing moves while you read one
      setNotes((cur) => {
        const live = cur.filter((c) => !c.leaving);
        const used = new Set(live.map((c) => c.slot));
        const free = SLOTS.map((_, i) => i).filter((i) => !used.has(i));
        const next = [...live, { key: n, slot: free[(n * 7) % free.length], snip: n % cards.length }];
        n++;
        return next.slice(-3);
      });
    };
    step();
    const id = setInterval(step, 2800);
    return () => clearInterval(id);
  }, [cards.length]);

  const enter = (key: number) => { hotRef.current = key; setHot(key); };
  const leave = (key: number) => {
    hotRef.current = null; setHot(null);
    // The card you held has used up its time on screen: it leaves now rather than vanishing mid-fade later.
    setNotes((cur) => cur.map((c) => (c.key === key ? { ...c, leaving: true } : c)));
    setTimeout(() => setNotes((cur) => cur.filter((c) => c.key !== key)), 320);
  };

  return (
    <div className={hot !== null ? "diff-areas held" : "diff-areas"} aria-hidden="true">
      {notes.map((nt) => {
        const c = cards[nt.snip];
        const slot = SLOTS[nt.slot];
        const cls = `diff-area ${c.severity}${hot === nt.key ? " hot" : ""}${nt.leaving ? " leaving" : ""}`;
        return (
          <div key={nt.key} className={cls} style={{ left: `${slot.x}%`, top: slot.top === undefined ? undefined : `${slot.top}%`, bottom: slot.bottom === undefined ? undefined : `${slot.bottom}%` }} onPointerEnter={() => enter(nt.key)} onPointerLeave={() => leave(nt.key)}>
            <div className="da-head"><Icon name={`c-${c.category}`} className="cicon da-icon" /><span className="da-rule">{c.rule}</span><span className="da-where">{hero.path.split("/").pop()}:{c.line}</span></div>
            <PierreCode card={c} css={css}>
              <div slot={`annotation-additions-${c.line}`} className="da-note">
                <div className="da-note-in">
                  {c.notes.map((x) => <p key={x.rule}><span className={`sev ${x.severity}`} /><span><b>{x.title}.</b> {tick(x.message)}</span></p>)}
                  <a href={`/review?demo&explain=${c.rule}#search-api`} tabIndex={-1}>Open this in the review →</a>
                </div>
              </div>
            </PierreCode>
          </div>
        );
      })}
    </div>
  );
}

/** One hero card at reading size with its comment open: the home page's "every flag says why" panel. */
export function DiffShowcase({ card, css }: { card: HeroCard; css: string }) {
  return (
    <div className="da-show">
      <div className="da-head"><Icon name={`c-${card.category}`} className="cicon da-icon" /><span className="da-rule">{hero.path}</span><span className="da-where">line {card.line}</span></div>
      <PierreCode card={card} css={css}>
        <div slot={`annotation-additions-${card.line}`} className="da-note">
          <div className="da-note-in">
            {card.notes.map((x) => <p key={x.rule}><span className={`sev ${x.severity}`} /><span><b>{x.title}.</b> {tick(x.message)}</span></p>)}
          </div>
        </div>
      </PierreCode>
    </div>
  );
}
