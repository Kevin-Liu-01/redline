import { RULE_BY_ID } from "@/lib/data";
import { DARK, LIGHT } from "@/lib/og";
import { docsCard, homeCard, ruleCard, rulesCard } from "@/lib/og-cards";

const PAGES = { home: homeCard, rules: rulesCard, docs: docsCard };

/*
 * Every social card in either palette: /cards/<home|rules|docs>-<light|dark>.png, and /cards/rule-<id>-<light|dark>.png
 * for one rule. The README's headers are the dark and light home and rules cards.
 */
export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const m = (await params).name.match(/^(.+)-(light|dark)\.png$/);
  if (!m) return new Response("Not found", { status: 404 });
  const t = m[2] === "dark" ? DARK : LIGHT;
  if (m[1] in PAGES) return PAGES[m[1] as keyof typeof PAGES](t);
  const rule = m[1].startsWith("rule-") ? RULE_BY_ID.get(m[1].slice(5)) : undefined;
  return rule ? ruleCard(rule, t) : new Response("Not found", { status: 404 });
}
