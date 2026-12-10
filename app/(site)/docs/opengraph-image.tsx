import { DISPLAY, MUTED, OG_SIZE, Panel, RED_DOTS, card, iconUri } from "@/lib/og";

export const alt = "redline docs: the web app, the Mac app, the CLI, the API and agent surfaces.";
export const size = OG_SIZE;
export const contentType = "image/png";

const WAYS = [
  { icon: "files", title: "Web app", text: "Drop a diff or a PR link" },
  { icon: "mac", title: "Mac app", text: "Your repos, live as you save" },
  { icon: "cli", title: "CLI", text: "redline check in CI" },
  { icon: "api", title: "API", text: "POST a diff, get JSON" },
  { icon: "agents", title: "Agents", text: "llms.txt and prompts" },
];

/* The docs card: the ways in, each a small inked panel. */
export default function Image() {
  return card(
    <div style={{ display: "flex", flexDirection: "column", width: "100%", justifyContent: "center", gap: 40 }}>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 26 }}>
        <div style={{ display: "flex", position: "relative" }}>
          <div style={{ position: "absolute", left: 12, right: -16, top: 44, bottom: -6, ...RED_DOTS, transform: "rotate(-2deg)" }} />
          <span style={{ ...DISPLAY, fontSize: 112, lineHeight: 1 }}>Docs</span>
        </div>
        <span style={{ fontSize: 32, color: MUTED, marginBottom: 14 }}>Five ways to run a review</span>
      </div>
      <div style={{ display: "flex", gap: 22 }}>
        {WAYS.map((w, i) => (
          <Panel key={w.title} tilt={[-1, 0.8, -0.5, 1, -0.8][i]} style={{ flex: 1, gap: 12, padding: "20px 18px" }}>
            <img src={iconUri(w.icon)} width={60} height={60} />
            <span style={{ ...DISPLAY, fontSize: 32 }}>{w.title}</span>
            <span style={{ fontSize: 20, color: MUTED, lineHeight: 1.3 }}>{w.text}</span>
          </Panel>
        ))}
      </div>
    </div>,
  );
}
