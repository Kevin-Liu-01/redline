import { CATEGORIES, RULES, RULE_BY_ID } from "@/lib/data";
import { Caption, INK, MUTED, OG_SIZE, RED, SEV_WORD, SHEET, card } from "@/lib/og";

export const alt = "A redline rule: what it flags and why.";
export const size = OG_SIZE;
export const contentType = "image/png";
export const dynamicParams = false;

export function generateStaticParams() {
  return RULES.map((r) => ({ id: r.id }));
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S*$/, "")}…` : s);
const plain = (s: string) => s.replace(/`([^`]+)`/g, "$1");

/* A rule's card: its category, title, the reason, and the flagged example as a strip of code. */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const r = RULE_BY_ID.get((await params).id) ?? RULES[0];
  const size = r.title.length <= 22 ? 84 : r.title.length <= 34 ? 70 : 58;
  const bad = r.bad.split("\n").filter((l) => l.trim()).slice(0, 2);
  return card(
    <div style={{ display: "flex", flexDirection: "column", width: "100%", justifyContent: "center", gap: 20 }}>
      <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
        <Caption icon={r.category}>{CATEGORIES[r.category]}</Caption>
        <Caption red>{SEV_WORD[r.severity]}</Caption>
      </div>
      <span style={{ fontSize: size, fontWeight: 600, letterSpacing: -2.5, lineHeight: 1.02, maxWidth: 1060 }}>{r.title}</span>
      <span style={{ fontSize: 28, lineHeight: 1.38, color: MUTED, maxWidth: 1040 }}>{clip(plain(r.why), 190)}</span>
      <div style={{ display: "flex", flexDirection: "column", background: INK, padding: "14px 22px", fontFamily: "Katagami Mono", fontSize: 22, color: SHEET, transform: "rotate(-0.6deg)", maxWidth: 1060 }}>
        {bad.map((l, i) => (
          <div key={i} style={{ display: "flex", gap: 16 }}>
            <span style={{ color: RED }}>{i === 0 ? "−" : " "}</span>
            <span style={{ borderBottom: i === 0 ? `3px solid ${RED}` : "none" }}>{clip(l.trim(), 72)}</span>
          </div>
        ))}
      </div>
    </div>,
    `${r.id} · ${SEV_WORD[r.severity]}`,
  );
}
