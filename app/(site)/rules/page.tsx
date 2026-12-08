import type { Metadata } from "next";
import { Iso } from "@/components/iso";
import { CATEGORIES, RULES } from "@/lib/data";
import type { Item } from "@/lib/iso";
import { RuleList } from "./rule-list";

export const metadata: Metadata = {
  title: "Rules",
  description: `Every one of redline's ${RULES.length} rules: what it flags, why it matters and what to do instead.`,
};

export default function RulesPage() {
  const rows = RULES.map(({ id, title, severity, category, why, languages }) => ({ id, title, severity, category, why, languages }));
  // Each category gets a small isometric bar chart: one slab per severity, as long as its count.
  const glyphs = Object.fromEntries(Object.keys(CATEGORIES).map((cat) => {
    const count = (s: string) => RULES.filter((r) => r.category === cat && r.severity === s).length;
    const most = Math.max(...Object.keys(CATEGORIES).flatMap((c) => ["high", "medium", "low"].map((s) => RULES.filter((r) => r.category === c && r.severity === s).length)));
    const bars: Item[] = (["high", "medium", "low"] as const).map((s, i) => {
      const w = 0.6 + (5.4 * count(s)) / most;
      return { box: { x: w / 2, y: (1 - i) * 0.75, z: 0, w, h: 0.5, d: 1.1 }, tone: s === "high" ? "red" : s === "medium" ? "flag" : "ctx" };
    });
    const label = `${CATEGORIES[cat]}: ${count("high")} high, ${count("medium")} medium, ${count("low")} low`;
    return [cat, <Iso key={cat} className="cat-iso" items={bars} label={label} pad={0.3} />];
  }));
  return (
    <main className="wrap" style={{ paddingTop: 40 }}>
      <div className="prose">
        <h1>Rules</h1>
        <p className="lead">
          redline checks {RULES.length} things. Each rule below has its own page with the reason, the fix, examples it flags and leaves alone, and the
          research it comes from.
        </p>
      </div>
      <RuleList rows={rows} categories={CATEGORIES} glyphs={glyphs} />
    </main>
  );
}
