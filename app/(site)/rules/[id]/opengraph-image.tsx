import { CATEGORIES, RULES, RULE_BY_ID } from "@/lib/data";
import { Caption, DISPLAY, INK, MUTED, OG_SIZE, Panel, RED, SEV_WORD, SHEET, card } from "@/lib/og";

export const alt = "A redline rule: what it flags and why.";
export const size = OG_SIZE;
export const contentType = "image/png";
export const dynamicParams = false;

export function generateStaticParams() {
  return RULES.map((r) => ({ id: r.id }));
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S*$/, "")}…` : s);
const plain = (s: string) => s.replace(/`([^`]+)`/g, "$1");

/* A rule's card: its category and severity, the title, the reason, and the flagged and better code as two inked panels. */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const r = RULE_BY_ID.get((await params).id) ?? RULES[0];
  const size = r.title.length <= 22 ? 80 : r.title.length <= 34 ? 66 : 54;
  // Up to three lines of each example, kept in their indentation so the shape of the code reads.
  const lines = (code: string) => {
    const rows = code.split("\n").filter((l) => l.trim()).slice(0, 3);
    const indent = Math.min(...rows.map((l) => l.length - l.trimStart().length));
    return rows.map((l) => clip(l.slice(indent).trimEnd(), 40));
  };
  const code = (label: string, rows: string[], bad: boolean) => (
    <Panel tilt={bad ? -0.8 : 0.8} dark={bad} style={{ flex: 1, minWidth: 0, padding: "12px 18px 14px 14px", gap: 4, borderLeft: `10px solid ${bad ? RED : "#46a36f"}` }}>
      <span style={{ fontFamily: "Katagami Mono", fontSize: 16, letterSpacing: 1.5, textTransform: "uppercase", color: bad ? "#ff8a73" : "#1f7a46" }}>{label}</span>
      {rows.map((l, i) => (
        <span key={i} style={{ display: "flex", fontFamily: "Katagami Mono", fontSize: 21, whiteSpace: "pre", color: bad ? SHEET : INK, alignSelf: "flex-start" }}>{l}</span>
      ))}
    </Panel>
  );
  return card(
    <div style={{ display: "flex", flexDirection: "column", width: "100%", justifyContent: "center", gap: 18 }}>
      <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
        <Caption icon={r.category}>{CATEGORIES[r.category]}</Caption>
        <Caption red>{SEV_WORD[r.severity]}</Caption>
      </div>
      <span style={{ ...DISPLAY, fontSize: size, lineHeight: 1.06, maxWidth: 1080 }}>{r.title}</span>
      <span style={{ fontSize: 26, lineHeight: 1.38, color: MUTED, maxWidth: 1060 }}>{clip(plain(r.why), 150)}</span>
      <div style={{ display: "flex", gap: 26, marginTop: 6, maxWidth: 1080 }}>
        {code("Flagged", lines(r.bad), true)}
        {r.good ? code("Better", lines(r.good), false) : null}
      </div>
    </div>,
    { foot: `${r.id} · ${SEV_WORD[r.severity]}` },
  );
}
