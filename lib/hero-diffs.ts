import { preloadPatchDiff } from "@pierre/diffs/ssr";
import hero from "@/app/_data/hero.json";
import { RULES } from "@/lib/data";

/*
 * The hero's diff windows, rendered by Pierre's diffs library (@pierre/diffs, Apache-2.0) at build time: real
 * hunks from the demo change with syntax tint and word-level change marks. Each card's code is static HTML for a
 * shadow root; the library's stylesheet is sent once and shared by every card. redline's comment is slotted under
 * the flagged line through Pierre's annotation slot.
 */
type Row = { tag: string; n: number | null; o: number | null; text: string; spans?: number[][] };
export type HeroCard = {
  rule: string; title: string; severity: string; category: string; line: number; html: string; spans: number[][];
  notes: { rule: string; title: string; severity: string; message: string }[];
};

function patchFor(path: string, rows: Row[]) {
  const oldStart = rows.find((r) => r.o != null)?.o ?? 0;
  const newStart = rows.find((r) => r.n != null)?.n ?? 0;
  const oldCount = rows.filter((r) => r.tag !== "+").length;
  const newCount = rows.filter((r) => r.tag !== "-").length;
  const body = rows.map((r) => `${r.tag === " " ? " " : r.tag}${r.text}`).join("\n");
  return `diff --git a/${path} b/${path}\n--- a/${path}\n+++ b/${path}\n@@ -${oldStart},${oldCount} +${newStart},${newCount} @@\n${body}\n`;
}

let cached: Promise<{ css: string; cards: HeroCard[] }> | null = null;

export function heroDiffs() {
  cached ??= (async () => {
    let css = "";
    const cards = await Promise.all(
      hero.snippets.map(async (s) => {
        const rows = s.rows as Row[];
        const { prerenderedHTML: html } = await preloadPatchDiff({
          patch: patchFor(hero.path, rows),
          annotations: [{ side: "additions", lineNumber: s.line, metadata: null }],
          options: { diffStyle: "unified", disableFileHeader: true, hunkSeparators: "simple", diffIndicators: "classic", lineDiffType: "word-alt", overflow: "scroll" },
        });
        // Split the shared core stylesheet off the card's own markup (its theme rules and the code).
        const start = html.indexOf("<style data-core-css");
        const end = html.indexOf("</style>", start) + "</style>".length;
        if (!css && start >= 0) css = html.slice(html.indexOf(">", start) + 1, end - "</style>".length);
        const own = start >= 0 ? html.slice(end) : html;
        const flagged = rows.find((r) => r.n === s.line);
        const category = RULES.find((r) => r.id === s.rule)?.category ?? "design";
        return { rule: s.rule, title: s.title, severity: s.severity, category, line: s.line, html: own, spans: flagged?.spans ?? [], notes: s.notes };
      }),
    );
    return { css, cards };
  })();
  return cached;
}
