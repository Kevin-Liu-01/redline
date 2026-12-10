# AGENTS.md

Notes for coding agents working on redline. People should start at [README.md](README.md).

## What lives where

| Path | What it is |
| --- | --- |
| `src/redline/` | The Python engine and CLI: diff parsing (`diff.py`), the lexer that blanks strings and comments (`lexer.py`), the rule runner (`engine.py`), the static site builder (`build.py`), the CLI (`cli.py`) and the web API handler (`web.py`). No runtime dependencies. |
| `src/redline/rules/` | Every built-in rule. A rule is a `Rule` with its own title, message, why, fix, flagged and better example, and test cases. |
| `src/redline/site/` | The review viewer: plain JS (`app.js`), CSS (`app.css`), `index.html` and the icon sprite (`icons.svg`). The CLI's static build and the web app's `/review` both run this same file. |
| `app/`, `components/`, `lib/` | The Next.js site: home, `/rules`, `/docs`, the `/review` mount, `llms.txt`, `llms-full.txt`, `rules.json`, social cards. |
| `api/analyze.py` | The Vercel Python function behind `POST /api/analyze`. |
| `app/_data/`, `public/demo/` | Data generated from the engine by `scripts/sync_web.py`. Never edit by hand. |
| `docs/research.md`, `docs/rules.md` | The sources behind each rule, and the generated rule list. |
| `scripts/` | Generators: `sync_web.py` (site data), `sync_research.py`, `comic_icons.py` (the category icons in the sprite), `og_fonts.py` (fonts for social cards), `subset_fonts.py`, `build_icons.py`. |

## Commands

```bash
pip install -e '.[dev]'      # engine and CLI
pytest                       # every rule's cases, the engine, the build, and that web data is current
pnpm install && pnpm dev     # the site on :3000
pnpm api                     # the Python API locally, for the site's /api/analyze
pnpm typecheck
```

## Rules of the house

- After changing a rule, run `python scripts/sync_web.py`, `python scripts/sync_research.py` and `redline rules --format markdown > docs/rules.md`. `pytest` fails when the web data is stale.
- A new rule needs test cases that hit and cases that stay clean, a row in `docs/research.md` with sources, and a message that says what is wrong in plain words. Keep false positives rare: a noisy rule gets ignored.
- The viewer (`src/redline/site/app.js`) is dependency-free browser JS. It must work from `file://` with no server, and in embed mode (`?embed`) it never touches localStorage, focus or the parent's scroll.
- The icon sprite's comic icons are generated. Edit `scripts/comic_icons.py` and rerun it rather than editing `icons.svg` by hand.
- Copy is short and plain. No marketing words, em dashes, emoji, or comments that narrate a change; redline flags all of these, so its own code should pass its own rules.
- Nothing private enters the repo: no customer or employer code, names, pull request numbers or branches. Private configs live in `redline.local/` and `*.local.json`, which are gitignored.
- Replace things outright. When a component or pattern changes, update every caller and delete the old one.

## Agent surfaces

- `/llms.txt` and `/llms-full.txt` come from `lib/agent-docs.ts`; `/rules.json` from `app/rules.json/route.ts`.
- Page metadata and JSON-LD come from `lib/meta.ts`. Social cards are `opengraph-image.tsx` files drawn with `lib/og.tsx`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
