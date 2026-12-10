import { RULES } from "@/lib/data";
import { Burst, DISPLAY, INK, MUTED, OG_SIZE, Panel, RED, RED_DOTS, SHEET, card } from "@/lib/og";

export const alt = `redline, the superpowered diff viewer: a changed file with three antipatterns flagged in red, and a note saying why.`;
export const size = OG_SIZE;
export const contentType = "image/png";

const ADD = "rgba(70,163,111,.16)";
/* A short change as the viewer shows it: [line number, added, parts], where a part with a number is a flag. */
const CODE: [number, boolean, [string, number?][]][] = [
  [11, false, [["for (const id of ids) {"]]],
  [12, true, [["  try {"]]],
  [13, true, [["    rows.push("], ["await db.query(", 1]]],
  [14, true, [["      `"], ["SELECT *", 2], [" FROM orders`));"]]],
  [15, true, [["  } "], ["catch (e) {}", 3]]],
  [16, false, [["}"]]],
];

/* The home card: the pitch on the left; on the right a panel of flagged code, a note in a speech balloon, and the rule count on a burst. */
export default function Image() {
  return card(
    <div style={{ display: "flex", width: "100%", alignItems: "center", gap: 46 }}>
      <div style={{ display: "flex", flexDirection: "column", width: 500, flex: "none" }}>
        <span style={{ ...DISPLAY, fontSize: 74, lineHeight: 1.02 }}>The</span>
        <div style={{ display: "flex", position: "relative", alignSelf: "flex-start" }}>
          <div style={{ position: "absolute", left: -10, right: -14, top: 30, bottom: -6, ...RED_DOTS, transform: "rotate(-2deg)" }} />
          <span style={{ ...DISPLAY, fontSize: 74, lineHeight: 1.02, color: RED }}>superpowered</span>
        </div>
        <span style={{ ...DISPLAY, fontSize: 74, lineHeight: 1.02 }}>diff viewer.</span>
        <span style={{ marginTop: 24, fontSize: 27, lineHeight: 1.38, color: MUTED, maxWidth: 470 }}>
          Reads your change like a senior engineer and flags what AI-written code leaves behind.
        </span>
      </div>
      <div style={{ display: "flex", position: "relative", flex: 1, height: 440, marginTop: 8 }}>
        <Panel tilt={1.2} dark style={{ position: "absolute", left: 6, top: 18, width: 524, padding: "0 0 14px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 18px", borderBottom: "2px solid #34322e", fontFamily: "Katagami Mono", fontSize: 19 }}>
            <span style={{ color: "#8c877e" }}>src/</span>
            <span style={{ marginLeft: -14, fontWeight: 500 }}>orders.ts</span>
            <span style={{ marginLeft: "auto", color: "#73d29c" }}>+4</span>
            <span style={{ color: "#ff8a73" }}>−1</span>
            <span style={{ display: "flex", padding: "0 8px", background: RED, color: "#fff" }}>3</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", paddingTop: 10, fontFamily: "Katagami Mono", fontSize: 20, color: "#d8d3c8" }}>
            {CODE.map(([n, added, parts]) => (
              <div key={n} style={{ display: "flex", alignItems: "center", height: 36, background: added ? ADD : "transparent", borderLeft: `5px solid ${added ? "#46a36f" : "transparent"}` }}>
                <span style={{ width: 50, textAlign: "right", paddingRight: 14, color: "#6f6a62" }}>{n}</span>
                {parts.map(([text, flag]) =>
                  flag ? (
                    <span key={text} style={{ display: "flex", color: SHEET, borderBottom: `3px solid ${RED}`, background: "rgba(227,56,31,.26)" }}>
                      {text}
                      <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 20, height: 20, marginLeft: 3, marginTop: -14, background: RED, color: "#fff", fontSize: 14 }}>{flag}</span>
                    </span>
                  ) : (
                    <span key={text} style={{ whiteSpace: "pre" }}>{text}</span>
                  ),
                )}
              </div>
            ))}
          </div>
        </Panel>
        <div style={{ display: "flex", position: "absolute", left: 146, top: 306, width: 384, transform: "rotate(-1.5deg)" }}>
          <svg width="64" height="44" viewBox="0 0 64 44" style={{ position: "absolute", left: 182, top: -38 }}>
            <path d="M6 42 L40 2 L52 42" fill={SHEET} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
          </svg>
          <div style={{ display: "flex", gap: 14, padding: "16px 22px 16px 18px", background: SHEET, border: `4px solid ${INK}`, borderRadius: 26, boxShadow: `7px 7px 0 ${INK}`, fontSize: 22, lineHeight: 1.35 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 26, height: 26, marginTop: 2, background: RED, color: "#fff", fontFamily: "Katagami Mono", fontSize: 16, flex: "none" }}>3</div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontWeight: 600 }}>Empty catch.</span>
              <span>The error disappears, and nothing will say this failed.</span>
            </div>
          </div>
          <div style={{ position: "absolute", left: 186, top: 0, width: 44, height: 6, background: SHEET }} />
        </div>
        <Burst big={String(RULES.length)} small="antipatterns" size={176} style={{ left: -58, top: 300 }} />
      </div>
    </div>,
  );
}
