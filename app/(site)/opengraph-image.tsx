import { RULES } from "@/lib/data";
import { INK, MUTED, OG_SIZE, RED, SHEET, card } from "@/lib/og";

export const alt = "redline: drop a diff, read the redline. A flagged line of code with redline's comment under it.";
export const size = OG_SIZE;
export const contentType = "image/png";

/* The home card: the headline, and one flagged line with its comment as proof. */
export default function Image() {
  return card(
    <div style={{ display: "flex", width: "100%", alignItems: "center", gap: 40 }}>
      <div style={{ display: "flex", flexDirection: "column", fontSize: 84, fontWeight: 600, lineHeight: 0.98, letterSpacing: -3 }}>
        <span>Drop a diff.</span>
        <span style={{ display: "flex" }}>Read the&nbsp;<span style={{ color: RED }}>redline.</span></span>
        <span style={{ marginTop: 26, fontSize: 30, fontWeight: 400, letterSpacing: 0, lineHeight: 1.35, color: MUTED, maxWidth: 540 }}>
          Every changed file in full, and {RULES.length} kinds of problems written as comments that say why.
        </span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", width: 420, flex: "none", transform: "rotate(1.5deg)" }}>
        <div style={{ display: "flex", flexDirection: "column", background: INK, padding: "18px 0", fontFamily: "Katagami Mono", fontSize: 21, color: "#d8d3c8" }}>
          <div style={{ display: "flex", padding: "4px 20px", color: "#8c877e" }}>8&nbsp;&nbsp;const q = req.query.q;</div>
          <div style={{ display: "flex", padding: "4px 20px", background: "rgba(227,56,31,.22)" }}>
            <span style={{ color: "#ff8a73" }}>9</span>&nbsp;&nbsp;db.query(<span style={{ color: SHEET, borderBottom: `3px solid ${RED}` }}>`SELECT *…${"${q}"}`</span>)
          </div>
          <div style={{ display: "flex", padding: "4px 20px", color: "#8c877e" }}>10 return rows;</div>
        </div>
        <div style={{ display: "flex", gap: 14, marginTop: 18, marginLeft: 20, padding: "18px 28px 18px 22px", background: SHEET, border: `3px solid ${INK}`, borderRadius: 22, fontSize: 22, lineHeight: 1.35 }}>
          <div style={{ width: 14, height: 14, marginTop: 9, background: RED, flex: "none" }} />
          <div style={{ display: "flex", flexDirection: "column" }}><span style={{ fontWeight: 600 }}>SQL built from strings.</span><span>Any value pasted in can rewrite the query.</span></div>
        </div>
      </div>
    </div>,
  );
}
