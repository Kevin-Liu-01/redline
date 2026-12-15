<p align="center">
  <a href="https://redline.kevinliu.studio">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/card-home-dark.png">
      <img src="docs/card-home.png" alt="redline, the superpowered diff viewer: a changed file with three antipatterns flagged in red, and a note on the empty catch" width="100%">
    </picture>
  </a>
</p>

<p align="center">
  <a href="https://redline.kevinliu.studio">Website</a> ·
  <a href="https://redline.kevinliu.studio/review?demo">Live demo</a> ·
  <a href="https://github.com/Kevin-Liu-01/redline/releases/latest/download/Redline.dmg">Mac app</a> ·
  <a href="https://redline.kevinliu.studio/rules">Rules</a> ·
  <a href="https://redline.kevinliu.studio/docs">Docs</a> ·
  <a href="https://redline.kevinliu.studio/llms.txt">llms.txt</a>
</p>

# redline

redline is a superpowered diff viewer that lints for bad AI antipatterns. It shows your change as whole files, then reads it the way a senior engineer would, spotting on sight the query inside a loop, the catch that swallows the error, the test that mocks the code it tests and the `as any` an agent left behind. That judgment is written down as 155 rules, and every flag says what is wrong, why it matters and what to write instead.

The rules cover the classic code smells and what people complain about in AI-written code: swallowed errors, `as any`, comments that narrate the edit, placeholder code, tests that mock the thing they test, sequential awaits, N+1 loops, whole-row reads, string-built SQL, and the marks of generated UI. Every rule cites its sources in [docs/research.md](docs/research.md).

## Principles

- **A diff viewer first.** Whole files, not hunks, with the change marked in place, so you read code the way it will run.
- **Knows the antipatterns.** Each rule is one a senior engineer would call out in review, with the reasoning they would give and the sources behind it.
- **Says why, not just what.** What is wrong, why it matters, what to write instead. You learn the pattern, not just the fix.
- **Reads only your change.** redline flags what the change adds. What was already in the file waits in its own list.
- **Never changes its mind.** Rules are code with tests, not a model's guess. The same diff gets the same review.
- **Quiet on purpose.** A noisy rule gets ignored, so a rule that flags good code gets fixed or cut.
- **Hands off.** redline posts and commits nothing. You read the review, export it, or hand it to your agent.

![The redline review screen: whole files with flagged lines and comments under them, findings on the right](docs/screenshot.png)

Three ways to run it, one engine behind all of them:

- **In the browser** at [redline.kevinliu.studio](https://redline.kevinliu.studio): paste or drag a GitHub pull request link, drop a `.diff` or `.patch`, or paste a diff. The review stays in your browser.
- **From the command line**: `redline check` prints findings and fails a build at the severity you pick; `redline build` writes the review as a static site that opens from disk with no server, account or network.
- **Over HTTP**: `POST /api/analyze` with a diff returns findings as JSON and stores nothing.

## What it catches

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/card-rules-dark.png">
    <img src="docs/card-rules.png" alt="155 antipatterns across 11 categories" width="720">
  </picture>
</p>

| Category | Rules | For example |
| --- | --: | --- |
| AI tells | 19 | Placeholder instead of code, Stubbed implementation |
| Error handling | 19 | Rejection swallowed, Empty catch |
| Type safety | 12 | Double cast, `is` with a literal |
| Tests and CI | 16 | Focused test, Assertion that can't fail |
| Performance | 12 | Reads whole rows, Reads one key out of a JSON column |
| Security | 22 | Invisible character, Secret in source |
| Design | 19 | New dependency, Environment read deep in code |
| Async | 5 | async callback in forEach, async Promise executor |
| React | 5 | Index as React key, New object as context value |
| UI smells | 11 | Template purple, Decorative gradient |
| Hygiene | 8 | Merge conflict marker |

Each rule has its own page at [/rules](https://redline.kevinliu.studio/rules) with the flagged and better example, and [docs/rules.md](docs/rules.md) lists them all.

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

## Mac app

The Mac app is the same viewer in a window, with no config file. Add a repository and it lists the uncommitted work, the checked-out branch and other local branches ahead of `main`, and updates the open review as you save. Pull requests waiting on your review and your own open ones come from `gh`. Double-click a line, or use the button on a file's header, to open it in Cursor, VS Code, Zed or Xcode.

```bash
mac/build.sh
open mac/build/Redline.app
open -a "$PWD/mac/build/Redline.app" ~/code/my-app   # add a repository from a terminal
```

It needs macOS 14, Python 3.11 or newer, and for pull requests the GitHub CLI signed in (`gh auth login`).

The site's download button points at `Redline.dmg` on the latest GitHub release; `mac/build.sh --dmg` builds it for Apple silicon and Intel. Open it and drag redline to Applications. The app is signed ad hoc, not notarized, so the first launch of a downloaded copy needs System Settings › Privacy & Security › Open Anyway.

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

`POST https://redline.kevinliu.studio/api/analyze` with `{"changes": [{"diff": "..."}]}` returns findings as JSON and stores nothing:

```bash
curl -s https://redline.kevinliu.studio/api/analyze \
  -H 'content-type: application/json' \
  -d "$(jq -n --arg diff "$(git diff main...HEAD)" '{changes: [{diff: $diff}]}')"
```

For agents and the models behind them:

- [/llms.txt](https://redline.kevinliu.studio/llms.txt) is the short index and [/llms-full.txt](https://redline.kevinliu.studio/llms-full.txt) has the API, the export templates and every rule written out.
- [/rules.json](https://redline.kevinliu.studio/rules.json) is every rule as data.
- In the viewer, **Export** writes the visible findings as an agent prompt, Markdown, or a GitHub review payload.
- Agents working on this repository start at [AGENTS.md](AGENTS.md).

See the [API docs](https://redline.kevinliu.studio/docs#api).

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

The fonts are subset from Katagami with `scripts/subset_fonts.py`, which also cuts the faces a reader can pick in the viewer's Display menu (`--extra`). The list of faces lives in `src/redline/site/fonts/fonts.json` (and cut for the social cards with `scripts/og_fonts.py`). Redline Display, the face the titles and the wordmark are set in, is drawn by `scripts/display_font.py`. The interface icons are built from Phosphor with `scripts/build_icons.py`; the comic category icons are drawn by `scripts/comic_icons.py`. All outputs are committed.

## Credits

- Katagami Sans and Katagami Mono, SIL Open Font License 1.1. See [src/redline/site/fonts/OFL.txt](src/redline/site/fonts/OFL.txt).
- Inter, Geist, Geist Mono, IBM Plex Mono and Paper Mono, the faces in the viewer's Display menu, SIL Open Font License 1.1. Each license is in [src/redline/site/fonts/licenses](src/redline/site/fonts/licenses).
- Phosphor Icons, MIT License, Copyright (c) 2020 Phosphor Icons.
- [@pierre/diffs](https://www.npmjs.com/package/@pierre/diffs), Apache License 2.0, renders the diffs on the home page.
- The research behind the rules is credited row by row in [docs/research.md](docs/research.md).

## License

MIT. See [LICENSE](LICENSE).
