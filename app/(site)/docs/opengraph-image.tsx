import { LIGHT, OG_SIZE } from "@/lib/og";
import { docsCard } from "@/lib/og-cards";

export const alt = "redline docs: the web app, the Mac app, the CLI, the API and agent surfaces.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return docsCard(LIGHT);
}
