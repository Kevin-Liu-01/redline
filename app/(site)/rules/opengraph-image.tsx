import { RULES } from "@/lib/data";
import { LIGHT, OG_SIZE } from "@/lib/og";
import { rulesCard } from "@/lib/og-cards";

export const alt = `All ${RULES.length} redline rules, by category.`;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return rulesCard(LIGHT);
}
