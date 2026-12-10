import type { Metadata } from "next";
import { Iso } from "@/components/iso";
import { PageHead } from "@/components/page-head";
import { CATEGORIES, RULES } from "@/lib/data";
import { pageMeta } from "@/lib/meta";
import type { Item } from "@/lib/iso";
import { RuleList } from "./rule-list";

export const metadata: Metadata = pageMeta({
  title: "Rules",
  description: `All ${RULES.length} antipatterns redline lints for, the ones a senior engineer calls out in review and AI-written code keeps making, by category, each with why it matters and what to write instead.`,
  path: "/rules",
});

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
    <main>
      <PageHead title="Rules" wins={[1, 4]}>
        <p className="page-count num">{RULES.length}</p>
      </PageHead>
      <RuleList rows={rows} categories={CATEGORIES} glyphs={glyphs} />
    </main>
  );
}
