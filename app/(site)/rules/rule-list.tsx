"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/components/icon";

type Row = { id: string; title: string; severity: "high" | "medium" | "low"; category: string; why: string; languages: string[] };

export function RuleList({ rows, categories, glyphs }: { rows: Row[]; categories: Record<string, string>; glyphs: Record<string, React.ReactNode> }) {
  const [q, setQ] = useState("");
  const [sev, setSev] = useState<Row["severity"] | null>(null);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => (!sev || r.severity === sev) && (!needle || `${r.title} ${r.id} ${r.why}`.toLowerCase().includes(needle)));
  }, [rows, q, sev]);
  return (
    <div className="rules-wrap">
      <div className="rule-filter">
        <input className="pill-field" type="search" placeholder="Filter" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter rules" />
        {(["high", "medium", "low"] as const).map((s) => (
          <button key={s} className="chip" aria-pressed={sev === s} onClick={() => setSev(sev === s ? null : s)}>
            <span className={`sev ${s}`} />
            {s[0].toUpperCase() + s.slice(1)}
          </button>
        ))}
        <span className="num" style={{ color: "var(--ink-3)", fontSize: 13 }}>{shown.length}</span>
      </div>
      {Object.entries(categories).map(([cat, label]) => {
        const list = shown.filter((r) => r.category === cat);
        if (!list.length) return null;
        return (
          <section className="cat" key={cat} id={cat}>
            <h2>{glyphs[cat]}<Icon name={`c-${cat}`} className="cicon cat-icon" /><span>{label}</span><span className="num">{list.length}</span></h2>
            {list.map((r) => (
              <Link key={r.id} href={`/rules/${r.id}`} className="rule-row" prefetch={false} title={r.why}>
                <span className={`sev ${r.severity}`} aria-label={r.severity} />
                <span className="t">{r.title}</span>
                <span className="id">{r.id}</span>
              </Link>
            ))}
          </section>
        );
      })}
    </div>
  );
}
