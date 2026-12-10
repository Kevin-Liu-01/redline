import { LIGHT, OG_SIZE } from "@/lib/og";
import { homeCard } from "@/lib/og-cards";

export const alt = "redline, the superpowered diff viewer: a changed file with three antipatterns flagged in red, and a note saying why.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return homeCard(LIGHT);
}
