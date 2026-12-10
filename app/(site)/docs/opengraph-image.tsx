import { MUTED, OG_SIZE, SHEET, card, iconUri } from "@/lib/og";

export const alt = "redline docs: the web app, the CLI, the API and agent surfaces.";
export const size = OG_SIZE;
export const contentType = "image/png";

const WAYS = [
  { icon: "files", title: "Web app", text: "Drop a diff or a PR link" },
  { icon: "cli", title: "CLI", text: "redline check, fail on high" },
  { icon: "api", title: "API", text: "POST a diff, get JSON" },
  { icon: "agents", title: "Agents", text: "llms.txt, rules.json, prompts" },
];

/* The docs card: the four ways in. */
export default function Image() {
  return card(
    <div style={{ display: "flex", flexDirection: "column", width: "100%", justifyContent: "center", gap: 34 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 24 }}>
        <span style={{ fontSize: 104, fontWeight: 600, letterSpacing: -4, lineHeight: 1 }}>Docs</span>
        <span style={{ fontSize: 32, color: MUTED }}>Four ways to run a review</span>
      </div>
      <div style={{ display: "flex", gap: 14 }}>
        {WAYS.map((w, i) => (
          <div key={w.title} style={{ display: "flex", flexDirection: "column", gap: 14, flex: 1, padding: "24px 22px", background: SHEET, transform: `rotate(${i % 2 ? 0.8 : -0.8}deg)` }}>
            <img src={iconUri(w.icon)} width={64} height={64} />
            <span style={{ fontSize: 34, fontWeight: 600 }}>{w.title}</span>
            <span style={{ fontSize: 22, color: MUTED, lineHeight: 1.3 }}>{w.text}</span>
          </div>
        ))}
      </div>
    </div>,
  );
}
