import { RULES, RULE_BY_ID } from "@/lib/data";
import { LIGHT, OG_SIZE } from "@/lib/og";
import { ruleCard } from "@/lib/og-cards";

export const alt = "A redline rule: what it flags and why.";
export const size = OG_SIZE;
export const contentType = "image/png";
export const dynamicParams = false;

export function generateStaticParams() {
  return RULES.map((r) => ({ id: r.id }));
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  return ruleCard(RULE_BY_ID.get((await params).id) ?? RULES[0], LIGHT);
}
