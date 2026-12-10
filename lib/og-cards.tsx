import { CATEGORIES, RULES, type Rule } from "@/lib/data";
import { Burst, Caption, DISPLAY, INK, MUTED, Panel, type Palette, RED, RED_DOTS, SEV_WORD, SHEET, card, iconUri } from "@/lib/og";

/*
 * Every social card, each drawn in a palette: the opengraph-image files use the light one, and /cards serves both,
 * so the README and anything else can show the dark one on a dark page.
 */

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

/* The home card: the pitch on the left; on the right a panel of flagged code, a note in a speech balloon, and the rule
   count on a burst. The README header is this card in both palettes. */
export function homeCard(t: Palette) {
  return card(
    <div style={{ display: "flex", width: "100%", alignItems: "center", gap: 46 }}>
      <div style={{ display: "flex", flexDirection: "column", width: 500, flex: "none" }}>
        <span style={{ ...DISPLAY, fontSize: 74, lineHeight: 1.02 }}>The</span>
        <div style={{ display: "flex", position: "relative", alignSelf: "flex-start" }}>
          <div style={{ position: "absolute", left: -10, right: -14, top: 30, bottom: -6, ...RED_DOTS, transform: "rotate(-2deg)" }} />
          <span style={{ ...DISPLAY, fontSize: 74, lineHeight: 1.02, color: RED }}>superpowered</span>
        </div>
        <span style={{ ...DISPLAY, fontSize: 74, lineHeight: 1.02 }}>diff viewer.</span>
        <span style={{ marginTop: 24, fontSize: 27, lineHeight: 1.38, color: t.muted, maxWidth: 470 }}>
          Reads your change like a senior engineer and flags what AI-written code leaves behind.
        </span>
      </div>
      <div style={{ display: "flex", position: "relative", flex: 1, height: 440, marginTop: 8 }}>
        <Panel tilt={1.2} dark t={t} style={{ position: "absolute", left: 6, top: 18, width: 524, padding: "0 0 14px" }}>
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
            <path d="M6 42 L40 2 L52 42" fill={SHEET} stroke={t.line} strokeWidth="4" strokeLinejoin="round" />
          </svg>
          <div style={{ display: "flex", gap: 14, padding: "16px 22px 16px 18px", background: SHEET, color: INK, border: `4px solid ${t.line}`, borderRadius: 26, boxShadow: `7px 7px 0 ${t.line}`, fontSize: 22, lineHeight: 1.35 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 26, height: 26, marginTop: 2, background: RED, color: "#fff", fontFamily: "Katagami Mono", fontSize: 16, flex: "none" }}>3</div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontWeight: 600 }}>Empty catch.</span>
              <span>The error disappears, and nothing will say this failed.</span>
            </div>
          </div>
          <div style={{ position: "absolute", left: 186, top: 0, width: 44, height: 6, background: SHEET }} />
        </div>
        <Burst big={String(RULES.length)} small="antipatterns" size={176} t={t} style={{ left: -58, top: 300 }} />
      </div>
    </div>,
    { t },
  );
}

/* The rules card: the count over a halftone, and every category as a small inked panel with its icon and size. */
export function rulesCard(t: Palette) {
  const cats = Object.entries(CATEGORIES).map(([id, label]) => ({ id, label, n: RULES.filter((r) => r.category === id).length })).filter((c) => c.n).sort((a, b) => b.n - a.n);
  return card(
    <div style={{ display: "flex", width: "100%", alignItems: "center", gap: 48 }}>
      <div style={{ display: "flex", flexDirection: "column", flex: "none", width: 330 }}>
        <div style={{ display: "flex", position: "relative", alignSelf: "flex-start" }}>
          <div style={{ position: "absolute", left: 18, right: -24, top: 46, bottom: -10, ...RED_DOTS, transform: "rotate(-3deg)" }} />
          <span style={{ ...DISPLAY, fontSize: 190, lineHeight: 0.9, color: RED }}>{RULES.length}</span>
        </div>
        <span style={{ ...DISPLAY, fontSize: 58, marginTop: 16 }}>antipatterns</span>
        <span style={{ fontSize: 25, color: t.muted, marginTop: 14, lineHeight: 1.38 }}>a senior engineer would catch, the AI ones first</span>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 14, flex: 1 }}>
        {cats.map((c, i) => (
          <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 12, width: 322, padding: "7px 14px 7px 10px", background: SHEET, color: INK, border: `3px solid ${t.line}`, boxShadow: `5px 5px 0 ${t.line}`, transform: `rotate(${[-0.6, 0.5, 0.2, -0.4][i % 4]}deg)` }}>
            <img src={iconUri(c.id)} width={38} height={38} />
            <span style={{ fontSize: 24, flex: 1 }}>{c.label}</span>
            <span style={{ display: "flex", padding: "0 8px", background: INK, color: "#fff", fontFamily: "Katagami Mono", fontSize: 20 }}>{c.n}</span>
          </div>
        ))}
      </div>
    </div>,
    { t },
  );
}

const WAYS = [
  { icon: "files", title: "Web app", text: "Drop a diff or a PR link" },
  { icon: "mac", title: "Mac app", text: "Your repos, live as you save" },
  { icon: "cli", title: "CLI", text: "redline check in CI" },
  { icon: "api", title: "API", text: "POST a diff, get JSON" },
  { icon: "agents", title: "Agents", text: "llms.txt and prompts" },
];

/* The docs card: the ways in, each a small inked panel. */
export function docsCard(t: Palette) {
  return card(
    <div style={{ display: "flex", flexDirection: "column", width: "100%", justifyContent: "center", gap: 40 }}>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 26 }}>
        <div style={{ display: "flex", position: "relative" }}>
          <div style={{ position: "absolute", left: 12, right: -16, top: 44, bottom: -6, ...RED_DOTS, transform: "rotate(-2deg)" }} />
          <span style={{ ...DISPLAY, fontSize: 112, lineHeight: 1 }}>Docs</span>
        </div>
        <span style={{ fontSize: 32, color: t.muted, marginBottom: 14 }}>Five ways to run a review</span>
      </div>
      <div style={{ display: "flex", gap: 22 }}>
        {WAYS.map((w, i) => (
          <Panel key={w.title} t={t} tilt={[-1, 0.8, -0.5, 1, -0.8][i]} style={{ flex: 1, gap: 12, padding: "20px 18px" }}>
            <img src={iconUri(w.icon)} width={60} height={60} />
            <span style={{ ...DISPLAY, fontSize: 32 }}>{w.title}</span>
            <span style={{ fontSize: 20, color: MUTED, lineHeight: 1.3 }}>{w.text}</span>
          </Panel>
        ))}
      </div>
    </div>,
    { t },
  );
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S*$/, "")}…` : s);
const plain = (s: string) => s.replace(/`([^`]+)`/g, "$1");
/* Up to three lines of an example, kept in their indentation so the shape of the code reads. */
function exampleLines(code: string) {
  const rows = code.split("\n").filter((l) => l.trim()).slice(0, 3);
  const indent = Math.min(...rows.map((l) => l.length - l.trimStart().length));
  return rows.map((l) => clip(l.slice(indent).trimEnd(), 40));
}
function titleSize(title: string) {
  if (title.length <= 22) return 80;
  return title.length <= 34 ? 66 : 54;
}

/* A rule's card: its category and severity, the title, the reason, and the flagged and better code as two inked panels. */
export function ruleCard(r: Rule, t: Palette) {
  const code = (label: string, rows: string[], bad: boolean) => (
    <Panel t={t} tilt={bad ? -0.8 : 0.8} dark={bad} style={{ flex: 1, minWidth: 0, padding: "12px 18px 14px 14px", gap: 4, borderLeft: `10px solid ${bad ? RED : "#46a36f"}` }}>
      <span style={{ fontFamily: "Katagami Mono", fontSize: 16, letterSpacing: 1.5, textTransform: "uppercase", color: bad ? "#ff8a73" : "#1f7a46" }}>{label}</span>
      {rows.map((l, i) => (
        <span key={`${i}${l}`} style={{ display: "flex", fontFamily: "Katagami Mono", fontSize: 21, whiteSpace: "pre", color: bad ? SHEET : INK, alignSelf: "flex-start" }}>{l}</span>
      ))}
    </Panel>
  );
  return card(
    <div style={{ display: "flex", flexDirection: "column", width: "100%", justifyContent: "center", gap: 18 }}>
      <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
        <Caption t={t} icon={r.category}>{CATEGORIES[r.category]}</Caption>
        <Caption red>{SEV_WORD[r.severity]}</Caption>
      </div>
      <span style={{ ...DISPLAY, fontSize: titleSize(r.title), lineHeight: 1.06, maxWidth: 1080 }}>{r.title}</span>
      <span style={{ fontSize: 26, lineHeight: 1.38, color: t.muted, maxWidth: 1060 }}>{clip(plain(r.why), 150)}</span>
      <div style={{ display: "flex", gap: 26, marginTop: 6, maxWidth: 1080 }}>
        {code("Flagged", exampleLines(r.bad), true)}
        {r.good ? code("Better", exampleLines(r.good), false) : null}
      </div>
    </div>,
    { foot: `${r.id} · ${SEV_WORD[r.severity]}`, t },
  );
}
