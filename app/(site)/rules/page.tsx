import type { Metadata } from "next";
import { CATEGORIES, RULES } from "@/lib/data";
import { RuleList } from "./rule-list";

export const metadata: Metadata = {
  title: "Rules",
  description: `Every one of redline's ${RULES.length} rules: what it flags, why it matters and what to do instead.`,
};

export default function RulesPage() {
  const rows = RULES.map(({ id, title, severity, category, why, languages }) => ({ id, title, severity, category, why, languages }));
  return (
    <main className="wrap" style={{ paddingTop: 40 }}>
      <div className="prose">
        <h1>Rules</h1>
        <p className="lead">
          redline checks {RULES.length} things. Each rule below has its own page with the reason, the fix, examples it flags and leaves alone, and the
          research it comes from.
        </p>
      </div>
      <RuleList rows={rows} categories={CATEGORIES} />
    </main>
  );
}
