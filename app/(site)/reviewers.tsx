"use client";

import { useEffect, useState } from "react";
import hero from "@/app/_data/hero.json";

/* Where pens may appear, in percent of the hero: clear of the headline and the input. */
const SLOTS = [
  { x: 6, y: 14 }, { x: 74, y: 10 }, { x: 4, y: 66 }, { x: 78, y: 58 }, { x: 64, y: 84 }, { x: 14, y: 86 },
];
type Note = { key: number; slot: number; flag: number };

/** redline as the reviewer in the room: pens tagged with rule ids drift in and leave the comments it wrote on the demo file. */
export function Reviewers() {
  const [notes, setNotes] = useState<Note[]>([]);
  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setNotes([{ key: 0, slot: 1, flag: 2 }, { key: 1, slot: 2, flag: 9 }]);
      return;
    }
    let n = 0;
    const tick = () => {
      setNotes((cur) => {
        const used = new Set(cur.map((c) => c.slot));
        const free = SLOTS.map((_, i) => i).filter((i) => !used.has(i));
        const slot = free[(n * 7) % free.length];
        const next = [...cur, { key: n, slot, flag: n % hero.flags.length }];
        n++;
        return next.slice(-3);
      });
    };
    tick();
    const id = setInterval(tick, 2600);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="reviewers" aria-hidden="true">
      {notes.map((nt) => {
        const f = hero.flags[nt.flag];
        const s = SLOTS[nt.slot];
        const msg = f.message.replace(/`/g, "");
        return (
          <div key={nt.key} className={`pen-note ${f.severity}`} style={{ left: `${s.x}%`, top: `${s.y}%` }}>
            <svg className="pen-cursor" viewBox="0 0 16 16"><path d="M1 1 L14 6 L8 8 L6 14 Z" /></svg>
            <span className="pen-tag">{f.rule}</span>
            <span className="pen-comment"><b>{f.title}.</b> {msg.length > 70 ? `${msg.slice(0, 68)}…` : msg}</span>
          </div>
        );
      })}
    </div>
  );
}
