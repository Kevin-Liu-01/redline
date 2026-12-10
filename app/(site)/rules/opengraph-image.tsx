import { CATEGORIES, RULES } from "@/lib/data";
import { INK, MUTED, OG_SIZE, RED, SHEET, card, iconUri } from "@/lib/og";

export const alt = `All ${RULES.length} redline rules, by category.`;
export const size = OG_SIZE;
export const contentType = "image/png";

/* The rules card: the count, and every category with its icon and size. */
export default function Image() {
  const cats = Object.entries(CATEGORIES).map(([id, label]) => ({ id, label, n: RULES.filter((r) => r.category === id).length })).filter((c) => c.n).sort((a, b) => b.n - a.n);
  return card(
    <div style={{ display: "flex", width: "100%", alignItems: "center", gap: 56 }}>
      <div style={{ display: "flex", flexDirection: "column", flex: "none", width: 330 }}>
        <span style={{ fontSize: 190, fontWeight: 600, lineHeight: 0.9, letterSpacing: -8, color: RED }}>{RULES.length}</span>
        <span style={{ fontSize: 56, fontWeight: 600, letterSpacing: -2, marginTop: 6 }}>rules</span>
        <span style={{ fontSize: 26, color: MUTED, marginTop: 14, lineHeight: 1.35 }}>for AI-written code and classic smells</span>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, flex: 1 }}>
        {cats.map((c) => (
          <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 12, width: 318, padding: "10px 14px", background: SHEET }}>
            <img src={iconUri(c.id)} width={38} height={38} />
            <span style={{ fontSize: 25, flex: 1 }}>{c.label}</span>
            <span style={{ fontFamily: "Katagami Mono", fontSize: 22, color: INK }}>{c.n}</span>
          </div>
        ))}
      </div>
    </div>,
  );
}
