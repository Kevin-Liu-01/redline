import { homeCard } from "@/lib/og-home";
import { DARK } from "@/lib/og";

/* The home card in the dark palette: the README header on GitHub's dark theme (docs/card-home-dark.png). */
export function GET() {
  return homeCard(DARK);
}
