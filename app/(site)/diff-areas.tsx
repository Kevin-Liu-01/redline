"use client";

import { useEffect, useState } from "react";
import hero from "@/app/_data/hero.json";

/* Where diff windows may appear, in percent of the hero: the margins around the headline and the input. */
const SLOTS = [
  { x: 3, y: 9 }, { x: 72, y: 7 }, { x: 2, y: 62 }, { x: 74, y: 60 }, { x: 58, y: 82 }, { x: 12, y: 84 },
];
type Note = { key: number; slot: number; snip: number };
type Row = { tag: string; n: number | null; text: string; spans?: number[][] };

function marked(text: string, spans: number[][] = []) {
  if (!spans.length) return text;
  const hit = new Array(text.length).fill(false);
  for (const [a, b] of spans) for (let i = Math.max(0, a); i < Math.min(text.length, b); i++) hit[i] = true;
  const out: React.ReactNode[] = [];
  let i = 0;
  while (i < text.length) {
    let j = i;
    while (j < text.length && hit[j] === hit[i]) j++;
    out.push(hit[i] ? <mark key={i}>{text.slice(i, j)}</mark> : text.slice(i, j));
    i = j;
  }
  return out;
}

/** Real hunks from the demo change drift into the margins, each with redline's flag on the exact characters. */
export function DiffAreas() {
  const [notes, setNotes] = useState<Note[]>([]);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setNotes([{ key: 0, slot: 1, snip: 1 }, { key: 1, slot: 2, snip: 6 }]);
      return;
    }
    let n = 0;
    const tick = () => {
      setNotes((cur) => {
        const used = new Set(cur.map((c) => c.slot));
        const free = SLOTS.map((_, i) => i).filter((i) => !used.has(i));
        const next = [...cur, { key: n, slot: free[(n * 7) % free.length], snip: n % hero.snippets.length }];
        n++;
        return next.slice(-3);
      });
    };
    tick();
    const id = setInterval(tick, 2800);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="diff-areas" aria-hidden="true">
      {notes.map((nt) => {
        const s = hero.snippets[nt.snip];
        const slot = SLOTS[nt.slot];
        return (
          <div key={nt.key} className={`diff-area ${s.severity}`} style={{ left: `${slot.x}%`, top: `${slot.y}%` }}>
            <div className="da-head"><span className={`sev ${s.severity}`} /><span className="da-rule">{s.rule}</span><span className="da-where">{hero.path.split("/").pop()}:{s.line}</span></div>
            {(s.rows as Row[]).map((r, i) => (
              <div key={i} className={`da-row ${r.tag === "+" ? "add" : r.tag === "-" ? "del" : ""}${r.spans ? " flag" : ""}`}>
                <span className="da-n">{r.n ?? ""}</span>
                <span className="da-t">{r.tag === "+" ? "+" : r.tag === "-" ? "−" : " "}</span>
                <code>{marked(r.text, r.spans)}</code>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
