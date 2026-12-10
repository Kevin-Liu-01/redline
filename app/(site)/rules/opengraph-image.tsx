import { CATEGORIES, RULES } from "@/lib/data";
import { DISPLAY, INK, MUTED, OG_SIZE, RED, RED_DOTS, SHEET, card, iconUri } from "@/lib/og";

export const alt = `All ${RULES.length} redline rules, by category.`;
export const size = OG_SIZE;
export const contentType = "image/png";

/* The rules card: the count over a halftone, and every category as a small inked panel with its icon and size. */
export default function Image() {
  const cats = Object.entries(CATEGORIES).map(([id, label]) => ({ id, label, n: RULES.filter((r) => r.category === id).length })).filter((c) => c.n).sort((a, b) => b.n - a.n);
  return card(
    <div style={{ display: "flex", width: "100%", alignItems: "center", gap: 48 }}>
      <div style={{ display: "flex", flexDirection: "column", flex: "none", width: 330 }}>
        <div style={{ display: "flex", position: "relative", alignSelf: "flex-start" }}>
          <div style={{ position: "absolute", left: 18, right: -24, top: 46, bottom: -10, ...RED_DOTS, transform: "rotate(-3deg)" }} />
          <span style={{ ...DISPLAY, fontSize: 190, lineHeight: 0.9, color: RED }}>{RULES.length}</span>
        </div>
        <span style={{ ...DISPLAY, fontSize: 58, marginTop: 16 }}>antipatterns</span>
        <span style={{ fontSize: 25, color: MUTED, marginTop: 14, lineHeight: 1.38 }}>a senior engineer would catch, the AI ones first</span>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 14, flex: 1 }}>
        {cats.map((c, i) => (
          <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 12, width: 322, padding: "7px 14px 7px 10px", background: SHEET, border: `3px solid ${INK}`, boxShadow: `5px 5px 0 ${INK}`, transform: `rotate(${[-0.6, 0.5, 0.2, -0.4][i % 4]}deg)` }}>
            <img src={iconUri(c.id)} width={38} height={38} />
            <span style={{ fontSize: 24, flex: 1 }}>{c.label}</span>
            <span style={{ display: "flex", padding: "0 8px", background: INK, color: "#fff", fontFamily: "Katagami Mono", fontSize: 20 }}>{c.n}</span>
          </div>
        ))}
      </div>
    </div>,
  );
}
