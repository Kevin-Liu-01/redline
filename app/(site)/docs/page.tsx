import type { Metadata } from "next";
import Link from "next/link";
import { WaysIn } from "@/components/figures";
import { Icon } from "@/components/icon";
import { PageHead, PillNav } from "@/components/page-head";
import type { ReactNode } from "react";
import { REPO, RULES, SITE, TEMPLATES } from "@/lib/data";
import { pageMeta } from "@/lib/meta";

export const metadata: Metadata = pageMeta({ title: "Docs", description: "How to use redline: the web app, the CLI, the JSON API, configs, writing your own rules, and the surfaces built for coding agents.", path: "/docs" });

const SECTIONS: [string, string][] = [
  ["start", "Start a review"], ["viewer", "Reading a review"], ["keys", "Keyboard"], ["export", "Exports"], ["cli", "CLI"],
  ["config", "Config"], ["own-rules", "Your own rules"], ["api", "API"], ["agents", "Agents"], ["privacy", "Privacy"],
  ["self-host", "Fork and self-host"], ["speed", "How it stays fast"], ["contribute", "Add a rule"],
];

const CONFIG = `{
  "title": "redline",
  "repo": "../my-app",
  "github": "my-org/my-app",
  "fetch": true,
  "out": "out",
  "groups": [
    { "name": "Auth stack", "prs": [412, 413, 415] },
    { "name": "Local work", "ranges": [{ "title": "Search rewrite", "base": "main", "head": "search-v2" }] },
    { "name": "Experiments", "folders": [{ "title": "Two copies", "before": "./old", "after": "./new" }] }
  ],
  "words": [{ "id": "client-name", "words": ["Globex", "Initech"], "severity": "high" }],
  "rules": {
    "disable": ["em-dash"],
    "severity": { "todo-marker": "medium" },
    "options": { "long-function": { "max_lines": 80 }, "deep-nesting": { "max_depth": 4 } },
    "custom": [{ "id": "no-lodash", "pattern": "from [\\"']lodash[\\"']", "where": "any", "why": "…", "fix": "…" }],
    "plugins": ["team_rules.py"]
  }
}`;

const PLUGIN = `from redline.rules import Pattern, Rule

RULES = [
    Rule(
        id="no-moment", title="moment.js import", severity="low", category="custom",
        why="moment is large and in maintenance mode.", fix="Use Intl or Temporal.",
        bad='import moment from "moment";', good="new Intl.DateTimeFormat(locale)",
        research="custom-rules",
        patterns=(Pattern(r"from ['\\"]moment['\\"]", where="any"),),
        hits=('import m from "moment";',), clean=('import { format } from "date-fns";',),
    ),
]`;

const REQUEST = `curl -s ${SITE}/api/analyze \\
  -H 'content-type: application/json' \\
  -d "$(jq -n --arg diff "$(git diff main...HEAD)" '{changes: [{title: "My branch", diff: $diff}]}')" \\
  | jq '.details[0].files[] | {path, findings: [.findings[] | {rule: .[0], line: .[1], message: .[4]}]}'`;

const RESPONSE = `{
  "manifest": { "rules": [...], "templates": [...], "groups": [{ "name": "Your changes", "items": [{ "id", "title", "counts", "sev", ... }] }] },
  "details": [{
    "id": "my-branch",
    "files": [{
      "path": "src/search.ts", "status": "modified", "lang": "ts", "add": 27, "del": 2,
      "lines": [...] | null,          // the whole new file when you sent it
      "hunks": [[oldStart, newStart, "section", ["+added", "-removed", " context"]]],
      "findings": [["sql-injection", 9, 9, [[24, 71]], "Builds SQL by pasting values…", 1]]
               //  rule            line end spans      message                       added by this change
    }]
  }]
}`;

/** One docs section as a comic panel: the section name on a caption tab, the text on the sheet. */
/** The comic icon printed in each section's corner. */
const ICON: Record<string, string> = {
  start: "link", viewer: "eye", keys: "keys", export: "download", templates: "files", cli: "cli", config: "config", "own-rules": "custom",
  api: "api", agents: "agents", privacy: "lock", "self-host": "fork", speed: "perf", contribute: "rules",
};

function Panel({ id, title, span, red = false, children }: { id: string; title: string; span: 4 | 5 | 6 | 7 | 12; red?: boolean; children: ReactNode }) {
  return (
    <section id={id} className={`panel-c prose doc-p s${span}`}>
      <Icon name={`c-${ICON[id]}`} className="cicon doc-icon" />
      <h2 className={red ? "caption-c red" : "caption-c"}>{title}</h2>
      {children}
    </section>
  );
}

export default function Docs() {
  return (
    <main className="docs-page comic-page">
      <section className="panel-c shade p-dochead">
        <PageHead title="Docs" wins={[1]}>
          <p className="lead center">One engine, four ways in.</p>
        </PageHead>
        <WaysIn rules={RULES.length} />
      </section>
      <PillNav items={SECTIONS.map(([id, label]) => [`#${id}`, label])} />
      <Panel id="start" title="Start a review" span={5}>
        <p>On the <Link href="/">home page</Link>, do any of these:</p>
        <ul>
          <li><strong>Paste a pull request link</strong>, or several, one per line. Your browser reads the diff and the changed files from GitHub.</li>
          <li><strong>Drag a pull request link</strong> from a GitHub tab onto the page.</li>
          <li><strong>Drop .diff or .patch files</strong> anywhere on the page, or use Choose files. Each file becomes one change.</li>
          <li><strong>Paste a diff</strong>, such as the output of <code>git diff main...HEAD</code>.</li>
        </ul>
        <p>
          Public repositories need nothing else. For a private repository, or when GitHub rate-limits you (60 requests an hour without a token), open
          the token field and paste a token with read access. Append <code>.diff</code> to any pull request URL to download a diff you can drop
          instead.
        </p>
        <p>A diff alone gets the diff views. Whole files, which GitHub links provide, also unlock the whole-file view.</p>

      </Panel>

      <Panel id="viewer" title="Reading a review" span={7}>
        <ul>
          <li><strong>Changes</strong> lists each change with its flag count and a reviewed check. The open change shows its files with a bar for how dense the flags are.</li>
          <li><strong>Whole</strong> shows every file in full. Added lines are tinted green. Removed lines sit where they were as collapsed <code>was</code> rows that open on click. Unchanged stretches fold away.</li>
          <li><strong>Split</strong> shows old and new side by side. <strong>Diff</strong> shows hunks only.</li>
          <li><strong>The rail</strong> on the right edge maps the whole change. Green marks are added lines and red marks are flags; a full-width red mark is high severity. Click or drag it to jump.</li>
          <li><strong>Comments</strong> sit under the line they flag, one card per line. The bulb opens why it matters, the fix and a flagged-versus-better example. The eye hides that rule everywhere. The cross dismisses one finding, with a reason.</li>
          <li><strong>Findings</strong> lists every comment for the change, with filters by severity and rule. <strong>Existing</strong> also shows flags on lines the change did not touch.</li>
          <li><strong>Rules</strong> shows one rule at a time across every change.</li>
        </ul>
        <p>Severity: <strong>high</strong> is a likely bug or hole, <strong>medium</strong> is a problem worth fixing in this change, <strong>low</strong> is a smell worth a look.</p>
        <p>Reviewed marks, dismissals, filters and the theme live in this browser only.</p>

      </Panel>

      <Panel id="keys" title="Keyboard" span={5}>
        <ul className="keys">
          {[["j / k", "Next or previous finding"], ["n / p", "Next or previous change"], ["v", "Whole, split, diff"], ["c", "Inline comments on or off"], ["a", "Settings: theme, skin, display"], ["w", "Wrap long lines"], ["f", "Findings panel"],
            ["o", "Show flags on untouched lines"], ["x", "Mark the change reviewed"], ["d", "Dismiss the current finding"], ["e", "Export"], ["r", "Rules view"], ["t", "Theme, light or dark"], ["s", "Skin: plain, comic or mono, or ?skin= in the URL"], ["?", "All keys"]]
            .map(([k, v]) => <li key={k}><kbd>{k}</kbd><span>{v}</span></li>)}
        </ul>

      </Panel>

      <Panel id="export" title="Exports" span={7}>
        <p>Export takes the findings you can see, after filters and dismissals, for this change or every change.</p>
        <ul>
          <li><strong>Agent prompt</strong>: each finding with its file and line, the problem, why it matters, the fix and the code, under a review template.</li>
          <li><strong>Markdown</strong>: a report grouped by file, with your dismissals and their reasons.</li>
          <li><strong>GitHub review</strong>: a JSON payload for the pull request review API. Comments land on lines inside the diff; findings outside it go in the review body. redline never posts it. You run <code>gh api repos/OWNER/REPO/pulls/N/reviews --input review.json</code>.</li>
        </ul>
      </Panel>

      <Panel id="templates" title="Prompt templates" span={12}>
        <table>
          <thead><tr><th>Template</th><th>What it asks the agent to do</th></tr></thead>
          <tbody>{TEMPLATES.map((t) => <tr key={t.id}><td>{t.title}</td><td>{t.body.split("\n")[0].slice(0, 180)}{t.body.length > 180 ? "…" : ""}</td></tr>)}</tbody>
        </table>

      </Panel>

      <Panel id="cli" title="CLI" span={6} red>
        <p>The CLI needs Python 3.11 or later and git, and nothing else.</p>
        <pre>{`pip install git+${REPO}`}</pre>
        <h3>Review pull requests or branches</h3>
        <pre>{"redline build --config redline.config.json\nopen out/index.html"}</pre>
        <p>
          <code>build</code> reads each pull request with <code>gh</code>, diffs it as <code>base...head</code> so a PR in a stack shows only its own commits,
          and writes a static site to <code>out/</code>. It opens from disk with no server.
        </p>
        <h3>Gate CI or an agent loop</h3>
        <pre>{"redline check $(git diff --name-only main...HEAD) --fail-on high"}</pre>
        <p>
          <code>check</code> reads whole files and prints <code>path:line:col: severity rule: message</code>. It exits 1 when any finding reaches{" "}
          <code>--fail-on</code> (high, medium, low or never).
        </p>
        <pre>{"redline rules                    # list every rule\nredline rules --format json      # the same as /rules.json\nredline rules --format markdown"}</pre>

      </Panel>

      <Panel id="config" title="Config" span={6}>
        <p>
          The CLI reads <code>redline.config.json</code>. Keep it out of version control when it names private repos or words. Every field:
        </p>
        <pre>{CONFIG}</pre>
        <table>
          <tbody>
            <tr><td><code>repo</code>, <code>github</code></td><td>The local checkout and its GitHub name, for <code>prs</code> groups.</td></tr>
            <tr><td><code>groups[].prs</code></td><td>Pull request numbers, read with <code>gh</code>. Closed ones are skipped.</td></tr>
            <tr><td><code>groups[].ranges</code></td><td>Any two git refs, diffed as <code>base...head</code>.</td></tr>
            <tr><td><code>groups[].folders</code></td><td>Two folders on disk, compared like a commit.</td></tr>
            <tr><td><code>rules.disable</code>, <code>rules.only</code></td><td>Turn rules off, or run only some.</td></tr>
            <tr><td><code>rules.severity</code></td><td>Change a rule&apos;s severity.</td></tr>
            <tr><td><code>rules.options</code></td><td>Thresholds: <code>long-function.max_lines</code> (60), <code>deep-nesting.max_depth</code> (4), <code>many-params.max_params</code> (5), <code>long-file.max_lines</code> (600), <code>duplicate-block.min_lines</code> (6).</td></tr>
          </tbody>
        </table>

      </Panel>

      <Panel id="own-rules" title="Your own rules" span={12}>
        <ul>
          <li><strong>Word lists</strong> flag names that must never ship, such as client or project names. Matching ignores case unless you set <code>case_sensitive</code>.</li>
          <li><strong>Patterns</strong> are regexes with an explanation. <code>where</code> picks what the regex sees: <code>code</code> (strings and comments blanked), <code>comment</code>, <code>string</code>, <code>text</code> (comments and strings) or <code>any</code>.</li>
          <li><strong>Plugins</strong> are Python files with a <code>RULES</code> list, for checks that need structure. The API never loads plugins.</li>
        </ul>
        <pre>{PLUGIN}</pre>

      </Panel>

      <Panel id="api" title="API" span={12}>
        <p>
          <code>POST {SITE}/api/analyze</code> with JSON. It is open, keeps nothing, allows any origin, and accepts up to 20 changes and 3 MB of diff
          per change.
        </p>
        <pre>{`{
  "changes": [{
    "diff": "diff --git a/src/x.ts b/src/x.ts ...",          // required
    "title": "Add retries",                                    // optional
    "files": { "src/x.ts": { "new": "whole new file", "old": "whole old file" } },  // optional
    "base": "main", "head": "feature", "url": "https://github.com/o/r/pull/1", "number": 1, "key": "head sha"
  }],
  "rules": { "disable": ["em-dash"], "severity": { "todo-marker": "high" }, "options": {} }
}`}</pre>
        <p>The response is what the viewer loads:</p>
        <pre>{RESPONSE}</pre>
        <p>For example, from a branch:</p>
        <pre>{REQUEST}</pre>
        <p>Errors come back as <code>{`{"error": "..."}`}</code> with status 400 or 413.</p>

      </Panel>

      <Panel id="agents" title="Agents" span={4}>
        <ul>
          <li><Link href="/llms.txt">/llms.txt</Link> describes redline and links every rule, for models that read the web. <Link href="/llms-full.txt">/llms-full.txt</Link> is the same with every rule written out in full.</li>
          <li><Link href="/rules.json">/rules.json</Link> is every rule as data: id, severity, languages, why, fix, flagged and clean examples, sources.</li>
          <li>Each <Link href="/rules">rule page</Link> is a stable link an agent can cite when it explains a finding.</li>
          <li>The <a href="#api">API</a> and <code>redline check</code> give agents a review step they can run after every edit.</li>
          <li>The agent prompt export turns findings into a task, under the templates above.</li>
          <li>Coding agents working on redline itself start at <a href={`${REPO}/blob/main/AGENTS.md`}>AGENTS.md</a>.</li>
        </ul>

      </Panel>

      <Panel id="privacy" title="Privacy" span={4} red>
        <p>
          Pull request links are read by your browser, straight from GitHub. The diff and files go to <code>/api/analyze</code>, which analyzes them in
          memory, returns the findings and stores nothing. The review is kept in this browser&apos;s IndexedDB so a reload keeps it. A GitHub token stays in
          this tab&apos;s session storage and is sent only to api.github.com. For code that must not leave your machine, use the CLI.
        </p>

      </Panel>

      <Panel id="self-host" title="Fork and self-host" span={4}>
        <ul>
          <li><a href={`${REPO}/fork`}>Fork the repository</a> or <a href={`${REPO}/archive/refs/heads/main.zip`}>download it</a>. Everything is MIT, the fonts are OFL and the icons are MIT.</li>
          <li>The web app is Next.js with a Python function. Import the repository into Vercel and it deploys as is: <code>vercel.json</code> wires <code>api/analyze.py</code> to the engine.</li>
          <li>Locally, run <code>pnpm api</code> for the Python API and <code>pnpm dev</code> for the app.</li>
          <li>For no server at all, use the CLI: <code>redline build</code> writes a folder you can host anywhere or open from disk.</li>
        </ul>

      </Panel>

      <Panel id="speed" title="How it stays fast" span={6}>
        <ul>
          <li>Every page except the review is static: the rule pages and these docs are built once.</li>
          <li>The review screen is plain JavaScript, about 50 KB, with no framework. It renders folded files and draws the rail from a cached layer, so scrolling only moves a box.</li>
          <li>Rules run in one pass per file with masked views of code, strings and comments, so a 50-file pull request analyzes in well under a second.</li>
          <li>Fonts are subset to Latin and code symbols, about 80 KB each.</li>
        </ul>

      </Panel>

      <Panel id="contribute" title="Add a rule" span={6}>
        <p>
          A built-in rule is a <code>Rule</code> in <code>src/redline/rules/</code>. It carries its title, the inline message, why, fix, a flagged and a better
          example, and its own test cases. <code>pytest</code> runs every case. A new rule also needs a row with sources in{" "}
          <a href={`${REPO}/blob/main/docs/research.md`}>docs/research.md</a>. Then run <code>python scripts/sync_research.py</code>,{" "}
          <code>redline rules --format markdown &gt; docs/rules.md</code> and <code>python scripts/sync_web.py</code>, which also feed these pages.
        </p>
      </Panel>
    </main>
  );
}
