import { CATEGORIES, REPO, RULES, SITE, TEMPLATES, VERSION } from "./data";
import { DESCRIPTION } from "./meta";

/*
 * Plain-text docs for models and coding agents: /llms.txt is the short index (llmstxt.org shape), /llms-full.txt
 * carries everything, including every rule written out. Both are built from the same data as the site.
 */
const ANALYZE = `curl -s ${SITE}/api/analyze \\
  -H 'content-type: application/json' \\
  -d "$(jq -n --arg diff "$(git diff main...HEAD)" '{changes: [{title: "My branch", diff: $diff}]}')"`;

/** What "Get started with your agent" copies: a coding agent installs redline, reviews its branch with it, and keeps doing so. */
export const AGENT_START = [
  "Set up redline in this repository. redline is a superpowered diff viewer that lints for bad AI antipatterns, the ones a senior engineer would catch. Each flag says what is wrong, why it matters and what to write instead.",
  "",
  `1. Install it: pip install git+${REPO} (it needs Python 3.11 or later and git).`,
  `2. Read ${SITE}/llms.txt to learn what it checks.`,
  "3. Review this branch against the repository's default branch: redline check $(git diff --name-only <default branch>...HEAD) --fail-on high",
  `4. Fix every high finding, then the medium ones that apply. Each finding names its rule, and ${SITE}/rules/<rule> explains it.`,
  "5. From now on, run that check after each change you make and before you say the work is done.",
].join("\n");

const SUMMARY = [
  "# redline",
  "",
  `> ${DESCRIPTION} Version ${VERSION}, MIT license.`,
  "",
  "redline is open source code review. It reads a unified diff (or a GitHub pull request), shows every changed file in full, and flags lines with rules that each carry a title, a message, why it matters, the fix, and a flagged and better example. The same engine runs in the browser app, the JSON API and the Python CLI. It never posts anything and stores nothing on a server.",
  "",
];

const USE = [
  "## Use it",
  "",
  `- [Web app](${SITE}/): drop a .diff or .patch file, paste a diff, or paste a public GitHub pull request link. The review stays in that browser.`,
  `- [API](${SITE}/docs#api): POST {"changes": [{"diff": "..."}]} to ${SITE}/api/analyze for findings as JSON. Open, any origin, nothing stored, up to 20 changes and 3 MB of diff each.`,
  `- [CLI](${SITE}/docs#cli): pip install git+${REPO}. \`redline check <files> --fail-on high\` prints path:line:col: severity rule: message and exits 1 at that severity. \`redline build\` writes a static review site.`,
  `- [Docs](${SITE}/docs): the viewer, keyboard, exports, config, your own rules, privacy, self-hosting.`,
  "",
];

const AGENT = [
  "## For coding agents",
  "",
  "- Run a review step after each edit: `redline check $(git diff --name-only) --fail-on high`, or send `git diff` to the API.",
  "- Each finding names a rule id. Cite its page (`" + SITE + "/rules/<id>`) when you explain or fix a finding.",
  "- A finding can be wrong. Read the code around it; if it does not apply, say why in one line instead of changing code.",
  "- The viewer's Export writes the visible findings as an agent prompt, Markdown, or a GitHub review payload.",
  `- Working on redline itself: read [AGENTS.md](${REPO}/blob/main/AGENTS.md) first.`,
  "",
];

function rulesIndex() {
  const out: string[] = [];
  for (const [cat, label] of Object.entries(CATEGORIES)) {
    const rules = RULES.filter((r) => r.category === cat);
    if (!rules.length) continue;
    out.push(`## Rules: ${label} (${rules.length})`, "");
    for (const r of rules) out.push(`- [${r.title}](${SITE}/rules/${r.id}) \`${r.id}\`, ${r.severity}`);
    out.push("");
  }
  return out;
}

export function llmsTxt() {
  return [
    ...SUMMARY, ...USE, ...AGENT,
    ...rulesIndex(),
    "## Optional",
    "",
    `- [llms-full.txt](${SITE}/llms-full.txt): this file with the API shape, export templates and every rule written out in full.`,
    `- [rules.json](${SITE}/rules.json): every rule as data: id, title, severity, category, languages, why, fix, examples, research source.`,
    `- [Source](${REPO}) and [research behind the rules](${REPO}/blob/main/docs/research.md).`,
    "",
  ].join("\n");
}

export function llmsFullTxt() {
  const out = [...SUMMARY, ...USE, ...AGENT];
  out.push(
    "## API",
    "",
    `POST ${SITE}/api/analyze`,
    "",
    "Request:",
    "",
    "```json",
    `{
  "changes": [{
    "diff": "diff --git a/src/x.ts b/src/x.ts ...",
    "title": "Add retries",
    "files": { "src/x.ts": { "new": "whole new file", "old": "whole old file" } }
  }],
  "rules": { "disable": ["em-dash"], "severity": { "todo-marker": "high" }, "options": {} }
}`,
    "```",
    "",
    "Only `diff` is required. Sending whole files lets rules that need context (for example unused imports) see the file.",
    "",
    "Response: `details[].files[].findings` holds one array per finding: `[rule, line, endLine, [[startCol, endCol]], message, addedByThisChange]`. `manifest.rules` describes every rule. Errors are `{\"error\": \"...\"}` with status 400 or 413.",
    "",
    "From a branch:",
    "",
    "```bash",
    ANALYZE,
    "```",
    "",
    "## Config",
    "",
    "A `redline.config.json` beside the repo picks changes (pull requests, git ranges or folder pairs) and tunes rules: `rules.disable`, `rules.severity`, `rules.options`, `rules.custom` (regex rules with why and fix), `rules.plugins` (Python files with a `RULES` list) and `words` (names that must never ship).",
    "",
    "## Export templates",
    "",
    "The agent prompt export can open with one of these templates:",
    "",
  );
  for (const t of TEMPLATES) out.push(`### ${t.title}`, "", t.body.trim(), "");
  out.push("## Rules", "");
  for (const [cat, label] of Object.entries(CATEGORIES)) {
    const rules = RULES.filter((r) => r.category === cat);
    if (!rules.length) continue;
    out.push(`## ${label}`, "");
    for (const r of rules) {
      out.push(
        `### ${r.title}`,
        "",
        `id: \`${r.id}\` · severity: ${r.severity} · languages: ${r.languages.join(", ")} · scope: ${r.scope} · ${SITE}/rules/${r.id}`,
        "",
        `Why: ${r.why}`,
        "",
        `Fix: ${r.fix}`,
        "",
        "Flagged:",
        "",
        "```" + r.lang,
        r.bad,
        "```",
        "",
        "Better:",
        "",
        "```" + r.lang,
        r.good,
        "```",
        "",
      );
    }
  }
  return out.join("\n");
}
