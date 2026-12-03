import { CATEGORIES, REPO, RULES, SITE, VERSION } from "@/lib/data";

export const dynamic = "force-static";

export function GET() {
  const lines = [
    "# redline",
    "",
    `> redline reviews a diff the way a careful reviewer would. It shows each changed file in full and writes ${RULES.length} kinds of problems (AI-written code tells and classic smells) as comments that explain what is wrong, why it matters and the fix. Version ${VERSION}, MIT.`,
    "",
    "## Use it",
    "",
    `- [Web app](${SITE}/): drop a .diff or .patch file, paste a diff, or paste a public GitHub pull request link.`,
    `- [API](${SITE}/docs#api): POST {"changes": [{"diff": "..."}]} to ${SITE}/api/analyze and get findings as JSON. Nothing is stored.`,
    `- [CLI](${SITE}/docs#cli): pip install git+${REPO}; redline check <files> prints path:line:col: severity rule: message and exits 1 at --fail-on.`,
    `- [All rules as JSON](${SITE}/rules.json): id, title, severity, languages, why, fix, flagged and clean examples, research sources.`,
    `- [Docs](${SITE}/docs) and [source](${REPO}).`,
    "",
  ];
  for (const [cat, label] of Object.entries(CATEGORIES)) {
    const rules = RULES.filter((r) => r.category === cat);
    if (!rules.length) continue;
    lines.push(`## Rules: ${label}`, "");
    for (const r of rules) lines.push(`- [${r.title}](${SITE}/rules/${r.id}) \`${r.id}\` (${r.severity}): ${r.why}`);
    lines.push("");
  }
  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
