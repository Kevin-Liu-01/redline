# redline

redline reviews a diff the way a careful reviewer would. It shows each changed file in full with the old lines folded in place, marks the exact characters a rule flagged, and writes each flag as a comment that says what is wrong, why it matters and what to do instead.

![redline on the synthetic demo](docs/screenshot.png)

It ships 148 rules drawn from what people complain about in AI-written code and from the classic code smells: swallowed errors, `as any`, comments that narrate the edit, placeholder code, tests that mock the thing they test, sequential awaits, N+1 loops, whole-row reads, string-built SQL, and the marks of generated UI, from template purple to fake status badges. Every rule cites the row of [docs/research.md](docs/research.md) it comes from, and [docs/rules.md](docs/rules.md) lists them all.

**Try it at https://redline.kevinliu.studio**: paste or drag a GitHub pull request link, drop a `.diff` or `.patch` file, or paste a diff. Every rule has its own page at [/rules](https://redline.kevinliu.studio/rules), and the [docs](https://redline.kevinliu.studio/docs) cover the web app, CLI, API and agent surfaces.

The CLI writes the same review as a static site. Open it from disk or serve the folder. It needs no server, no account and no network.

## Install

redline needs Python 3.11 or later and git. It has no Python dependencies.

```bash
pip install git+https://github.com/Kevin-Liu-01/redline
```

From a checkout:

```bash
pip install -e '.[dev]'
```

## Try the demo

The demo is five changes to a made-up book-lending service, written to trip as many rules as possible.

```bash
redline build --config examples/demo/demo.config.json
```

```bash
open out/demo/index.html
```

## Review your own changes

Write a `redline.config.json` next to the repo you review. It is gitignored here because it names private repos and word lists; [redline.config.example.json](redline.config.example.json) shows every field.

```json
{
  "repo": "../my-app",
  "github": "my-org/my-app",
  "groups": [
    { "name": "Auth stack", "prs": [412, 413, 415] },
    { "name": "Local work", "ranges": [{ "title": "Search rewrite", "base": "main", "head": "search-v2" }] }
  ]
}
```

```bash
redline build
```

A group is a list of pull requests (read with `gh`), git ranges, or pairs of folders. Each change is diffed as `base...head`, so a PR in a stack shows only its own commits.

## Reading the site

- **Changes** lists each group with its flag count and a reviewed check. Opening a change shows its files, with a bar for how dense the flags are in each.
- **Whole** shows every file in full. Added lines are tinted, removed lines sit in place as collapsed `was` rows, and long unchanged stretches fold away. **Split** and **Diff** show the classic views.
- **The rail** on the right edge maps the whole change: green for added lines, red for flags. Click or drag it to scroll.
- **Comments** sit under the line they flag. The light bulb opens the why, the fix and a flagged-versus-better example. Hide a rule from the comment, or dismiss one finding with a reason.
- **Findings** lists everything for the change with filters by severity and rule. **Existing** also shows flags on lines the change did not touch.
- **Rules** shows each rule across every change, with every hit.
- **Export** turns the visible findings into an agent prompt, Markdown, or a GitHub pull request review payload. The agent prompt can open with one of several review templates: fix the findings, add a check for each, sweep one defect class, an adversarial Staff+ audit, a first-principles challenge, reducing architectural entropy, property tests, implicit state machines, a hot-path performance pass, or end-to-end proof. redline never posts anything.

Keys: `j`/`k` next and previous finding, `n`/`p` next and previous change, `v` view, `c` comments, `f` findings, `o` existing flags, `x` reviewed, `d` dismiss, `e` export, `r` rules, `t` theme, `?` all keys.

Reviewed marks, dismissals and filters are kept in the browser's local storage, per viewer.

## Checking files from the command line

```bash
redline check src/**/*.ts --fail-on high
```

`check` treats every line as new and prints `path:line:col: severity rule: message`. It exits 1 when a finding reaches the `--fail-on` severity.

```bash
redline rules
```

## Adding rules

A config can add rules three ways, all kept out of the repo:

- **Word lists** flag names that must never ship, such as customer or project names: `"words": [{ "id": "client-name", "words": ["Globex"] }]`.
- **Patterns** are regexes with an explanation: `"rules": { "custom": [{ "id": "no-lodash", "pattern": "from \"lodash\"", "where": "any", "why": "…", "fix": "…" }] }`. `where` picks what the pattern sees: `code` (strings and comments blanked), `comment`, `string`, `text` or `any`.
- **Plugins** are Python files with a `RULES` list of `redline.rules.Rule`, for checks that need structure: `"rules": { "plugins": ["team_rules.py"] }`.

`rules.disable`, `rules.severity` and `rules.options` (for example `{"long-function": {"max_lines": 80}}`) tune the built-in rules.

A built-in rule is a `Rule` in `src/redline/rules/`. It carries its own title, message, why, fix, example pair and test cases, and `pytest` runs every case. A new rule also needs a row in `docs/research.md` with sources; run `python scripts/sync_research.py` and `redline rules --format markdown > docs/rules.md` after adding one.

## API and agents

`POST https://redline.kevinliu.studio/api/analyze` with `{"changes": [{"diff": "..."}]}` returns findings as JSON and stores nothing. [/llms.txt](https://redline.kevinliu.studio/llms.txt) and [/rules.json](https://redline.kevinliu.studio/rules.json) describe every rule for agents. See the [API docs](https://redline.kevinliu.studio/docs#api).

## Development

```bash
pip install -e '.[dev]'
```

```bash
pytest
```

The web app is Next.js 16.5 at the repository root, with the Python engine behind `api/analyze.py` (a Vercel Python function). Run both locally:

```bash
pnpm install
```

```bash
pnpm api
```

```bash
pnpm dev
```

After changing rules, run `python scripts/sync_web.py`; tests fail when the web data is stale.

The fonts are subset from Katagami with `scripts/subset_fonts.py` and the icons are built from Phosphor with `scripts/build_icons.py`. Both outputs are committed.

## Credits

- Katagami Sans and Katagami Mono, SIL Open Font License 1.1. See [src/redline/site/fonts/OFL.txt](src/redline/site/fonts/OFL.txt).
- Phosphor Icons, MIT License, Copyright (c) 2020 Phosphor Icons.
- The research behind the rules is credited row by row in [docs/research.md](docs/research.md).

## License

MIT. See [LICENSE](LICENSE).
