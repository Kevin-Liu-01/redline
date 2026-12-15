# Research

Each row in this file is one anti-pattern: a complaint people make about AI-written code, or a classic code smell that still matters in review. We read practitioner write-ups on AI slop, issue trackers, arXiv preprints, lint rule indexes (Ruff, ESLint, typescript-eslint), OWASP and CWE pages, and the classic smell catalogs from Martin Fowler and John Ousterhout. We also read the owner's own review skills, code bar and notes, cited below as `skill: <name>`, `owner's code bar` and `owner's notes`. Every redline rule has a `research` field, and its value is the `slug` of one row here. The `rules` cell lists the rule ids that cite the row; "not yet" means a static check could catch it and nobody has written one, and "judgment only" means it needs a human or a model to read the code.

## AI tells

| slug | anti-pattern | why it hurts | rules | sources |
|---|---|---|---|---|
| `restating-comment` | Comments and docstrings that repeat the next line, the function name or the structure ("Step 1", "This function handles") | The reader learns nothing, and the comment drifts out of date when the code changes. | `filler-comment` `step-comment` `restating-comment` `obvious-docstring` | [Taxonomy: narrating comments](https://kenrinzero.github.io/ai-code-audit-taxonomy/taxonomy/patterns/narrating-comments/), [Deslopping AI code](https://www.anaconda.com/blog/deslopping-ai-code), [Stop reviewing AI code, start deleting it](https://dev.to/krisnamic/stop-reviewing-ai-code-start-deleting-it-o40) |
| `changelog-comment` | Comments that narrate the edit or its history ("Added retry", "now uses X", "previously") | They are true for one commit and wrong after the next, and git already holds the history. | `changelog-comment` | [Your AI code bias makes you a worse reviewer](https://revelry.co/insights/artificial-intelligence/your-ai-code-bias-makes-you-a-worse-reviewer/), [Signs of AI code](https://dev.to/funsize_engineer/signs-of-ai-code-48jd), `skill: code-review` |
| `assistant-voice` | Chat voice and hedging in comments ("let me", "feel free", "this should work") | It is leftover model talk that says nothing about the code. | `assistant-voice` | [KarpeSlop](https://github.com/CodeDeficient/KarpeSlop), [15 AI coding tools scored with a linter](https://dev.to/yuvrajangadsingh/i-scored-15-ai-coding-tools-with-a-linter-the-gap-between-them-is-8x-3lp9), `skill: humanizer` |
| `hype-words` | Marketing words in comments, docs and names (`robust`, `seamless`, `comprehensive`, `leverage`) | Adjectives make claims nobody can check and mark text nobody edited. | `hype-words` | [Your AI code bias makes you a worse reviewer](https://revelry.co/insights/artificial-intelligence/your-ai-code-bias-makes-you-a-worse-reviewer/), [KarpeSlop](https://github.com/CodeDeficient/KarpeSlop), `skill: humanizer` |
| `em-dash` | Em and en dashes (U+2014, U+2013) in comments and strings | Readers take them as a sign of unedited generated text, and they break plain-ASCII grep and terminals. | `em-dash` | [Em dashes and spotting AI writing](https://www.plagiarismtoday.com/2025/06/26/em-dashes-hyphens-and-spotting-ai-writing/), [ChatGPT and the em dash](https://www.rollingstone.com/culture/culture-features/chatgpt-hypen-em-dash-ai-writing-1235314945/), `skill: humanizer` |
| `emoji` | Emoji in comments, logs and error strings | They do not grep, some terminals show them as boxes, and readers take them as a model tell. | `emoji` | [AI slop in developer posts (arXiv)](https://arxiv.org/html/2603.27249v1), [Your AI code bias makes you a worse reviewer](https://revelry.co/insights/artificial-intelligence/your-ai-code-bias-makes-you-a-worse-reviewer/), `skill: humanizer` |
| `versioned-name` | Versioned or boastful names (`saveV2`, `parseNew`, `EnhancedClient`) | The name records how the code was edited instead of what it does, and it implies a second copy. | `versioned-name` | [KarpeSlop](https://github.com/CodeDeficient/KarpeSlop), `skill: code-review`, `owner's notes` |
| `placeholder-code` | Stubs and elided code (`// ... existing code ...`, `raise NotImplementedError`, "implementation here") | Code that looks finished and does nothing passes review and fails in use. | `placeholder-code` `stub-body` | [KarpeSlop](https://github.com/CodeDeficient/KarpeSlop), [Signs of AI code](https://dev.to/funsize_engineer/signs-of-ai-code-48jd), [14 patterns AI code generators get wrong](https://dev.to/radpdx/14-patterns-ai-code-generators-get-wrong-and-how-to-catch-them-45l9) |
| `section-banner` | Banner comments (`# ===== Helpers =====`) in short files | They add length and no information. | `section-banner` | [Taxonomy: narrating comments](https://kenrinzero.github.io/ai-code-audit-taxonomy/taxonomy/patterns/narrating-comments/) |
| `comment-ratio` | More comment lines than code lines in a change | Heavy commenting buries the logic and is a strong sign of unedited model output. | not yet | [9 smells in AI-generated code](https://dev.to/akaranjkar08/735-of-ai-generated-code-has-these-9-smells-taxonomy-and-detection-guide-2026-5dno), [vibecop detectors](https://bhvbhushan.github.io/vibecop/detectors/overview/) |
| `long-comment-block` | Comment blocks over about six lines | A long block usually means the code needs a clearer boundary, not more prose. | not yet | `skill: code-review` |
| `placeholder-names` | Numbered or vague names (`data2`, `result2`, `tmp1`, `do_stuff`) | The name hides what the value is. | `numbered-name` | [Detecting AI slop in codebases](https://dev.to/rohan_san_54b7ab7e50faa83/how-i-built-a-tool-that-detects-ai-slop-in-codebases-and-what-patterns-i-found-gmc), `skill: code-review` |
| `verbose-names` | Identifiers that read like sentences | Very long names slow scanning, and studies measure a drift toward them in model code. | not yet | [Human or AI: 7 signs](https://dev.to/dev_tips/was-this-python-written-by-a-human-or-an-ai-7-signs-to-spot-llm-generated-code-3370), [Naming in LLM code (arXiv)](https://arxiv.org/html/2506.12014v2) |
| `placeholder-values` | Placeholder config values (`YOUR_API_KEY`, `changeme`, `your-domain.com`) | They break at runtime or leak into production config. | `placeholder-value` | [vibecop detectors](https://bhvbhushan.github.io/vibecop/detectors/overview/), [KarpeSlop](https://github.com/CodeDeficient/KarpeSlop) |
| `stale-api` | Deprecated APIs from older training data (`new Buffer()`, `url.parse`, `distutils`, `asyncio.get_event_loop()`) | They warn, behave differently or are already gone in current runtimes. | `stale-api` | [5 code smells only AI creates](https://dev.to/bzprchny/5-code-smells-only-ai-creates-and-how-to-detect-them-1e3l), [The coding personalities of leading LLMs](https://www.sonarsource.com/sem/the-coding-personalities-of-leading-llms/claude/) |
| `hallucinated-import` | Imports of packages that do not exist | They fail at runtime, and attackers register the invented names. | not yet | [Code smell 300: package hallucination](https://dev.to/mcsee/code-smell-300-package-hallucination-1kai), [AI code suggestions and the supply chain](https://www.theregister.com/2025/04/12/ai_code_suggestions_sabotage_supply_chain/), [5 code smells only AI creates](https://dev.to/bzprchny/5-code-smells-only-ai-creates-and-how-to-detect-them-1e3l) |
| `llm-call-config` | Floating model aliases (`-latest`) and model calls with no timeout or token cap | Behavior changes silently, and calls can hang or overspend. | `floating-model` | [vibecop detectors](https://bhvbhushan.github.io/vibecop/detectors/overview/) |
| `unparsed-model-reply` | Model output read with a bare `JSON.parse` or `json.loads` and no schema | The first malformed reply reaches deep code instead of failing at the call. | not yet | [9 smells in AI-generated code](https://dev.to/akaranjkar08/735-of-ai-generated-code-has-these-9-smells-taxonomy-and-detection-guide-2026-5dno), `skill: code-review` |
| `doc-sprawl` | Generated `SUMMARY.md`, `REPORT.md` and `FINAL_*.md` files | The files go stale at once and mislead the next reader or agent. | `doc-sprawl` | [AI-driven documentation sprawl](https://www.thoughtworks.com/radar/techniques/ai-driven-documentation-sprawl), [Why does the agent keep creating summary files](https://forum.cursor.com/t/why-does-claude-in-cursor-keep-creating-markdown-work-summary-files/150420) |
| `fake-attribution` | Unmeasured numbers and invented sources in comments ("3x faster") | A claim nobody measured misleads every later reader. | not yet | [15 AI coding tools scored with a linter](https://dev.to/yuvrajangadsingh/i-scored-15-ai-coding-tools-with-a-linter-the-gap-between-them-is-8x-3lp9) |
| `oversized-diff` | Very large changes in one review | Nobody reads a 2,000-line diff closely, so bugs pass. | not yet | [AI slop in developer posts (arXiv)](https://arxiv.org/html/2603.27249v1), [Ask HN: AI-splattered code](https://hn.svelte.dev/item/45278819) |
| `over-delivery` | Far more code than the task needed | Every extra line is code to read, test and keep. | judgment only | [X post by om_patel5](https://x.com/om_patel5/status/2065600433985323322), [X post by mattpocockuk](https://x.com/mattpocockuk/status/2094500508224409852), `owner's notes` |
| `drive-by-refactor` | Reformatting or renaming code the task did not touch | Noise hunks hide the real change. | judgment only | [Signs of AI code](https://dev.to/funsize_engineer/signs-of-ai-code-48jd) |
| `convention-drift` | New code that ignores the file's naming, layout and helpers | Code that looks foreign splits the codebase into styles. | judgment only | [AI code audit taxonomy](https://kenrinzero.github.io/ai-code-audit-taxonomy/), [Deslopping AI code](https://www.anaconda.com/blog/deslopping-ai-code), [Ask HN: AI-splattered code](https://hn.svelte.dev/item/45278819) |

## Error handling

| slug | anti-pattern | why it hurts | rules | sources |
|---|---|---|---|---|
| `swallowed-error` | Empty catch, `except: pass`, `.catch(() => {})`, and catch blocks that only log | The failure disappears from the person who could fix it. | `promise-catch-noop` `empty-catch` `log-and-continue` `error-discarded` | [Ruff: try-except-pass](https://docs.astral.sh/ruff/rules/try-except-pass), [Taxonomy: swallowed exceptions](https://kenrinzero.github.io/ai-code-audit-taxonomy/taxonomy/patterns/swallowed-exceptions/), `skill: code-review` |
| `broad-except` | Bare `except:`, `except Exception`, and a re-raise that drops the cause | It catches bugs you did not expect along with the error you did, and loses the original traceback. | `bare-except` `broad-except` `raise-without-from` | [Ruff: blind-except](https://docs.astral.sh/ruff/rules/blind-except), [Ruff: bare-except](https://docs.astral.sh/ruff/rules/bare-except), `skill: code-review` |
| `defensive-code` | Fallbacks and guards that hide missing data (`?? []`, `.get(k, "")`, `hasattr` probes, catch that returns empty, long `?.` chains) | A timeout looks like an empty result, and broken assumptions travel downstream. | `defensive-chaining` `silent-default` `hasattr-probe` `catch-returns-empty` | [Issue: agent adds unsafe fallbacks](https://claudeissues.com/issue/31890-bug-error-handling-ignores-claude-md-directives-adds-unsafe-fallbacks-instead-of), [Fallbacks are evil](https://dev.to/tertiumnon/fallbacks-are-evil-5bh2), [X post by karpathy](https://x.com/karpathy/status/1976077806443569355) |
| `generic-error-message` | Error text with no content ("Something went wrong", "failed") | Whoever reads the log cannot tell what failed or with which input. | `generic-error-message` | `owner's notes`, `skill: no-sus-code-doctor` |
| `throw-literal` | Throwing a string or plain object | There is no stack trace, and `instanceof Error` checks fail. | `throw-literal` | [Google TypeScript style guide](https://google.github.io/styleguide/tsguide.html) |
| `assert-in-prod` | `assert` used for runtime validation in Python | Python drops asserts under `-O`, so the check disappears. | `assert-for-validation` | [AI code audit taxonomy](https://kenrinzero.github.io/ai-code-audit-taxonomy/), [Ruff rules](https://docs.astral.sh/ruff/rules/) |
| `exit-in-library` | `process.exit` or `sys.exit` in library code | It skips cleanup, loses buffered logs and makes the code hard to reuse or test. | `exit-in-library` | no outside source yet |
| `missing-timeout` | Network calls with no timeout or abort signal | One slow upstream can hang a worker forever. | `missing-timeout` `fetch-without-timeout` | [Ruff rules](https://docs.astral.sh/ruff/rules/), [AI code audit taxonomy](https://kenrinzero.github.io/ai-code-audit-taxonomy/), `skill: code-review` |
| `mutable-default` | Mutable default arguments in Python | The default is built once and shared by every call. | `mutable-default` | [Ruff: mutable-argument-default](https://docs.astral.sh/ruff/rules/mutable-argument-default), [Taxonomy: mutable default arguments](https://kenrinzero.github.io/ai-code-audit-taxonomy/taxonomy/patterns/mutable-default-arguments/) |
| `fake-success` | Returning success after a caught failure | Callers believe work happened that did not. | judgment only | [What makes AI-generated code slop](https://dev.to/d3lm/what-makes-ai-generated-code-slop-40on), [14 patterns AI code generators get wrong](https://dev.to/radpdx/14-patterns-ai-code-generators-get-wrong-and-how-to-catch-them-45l9) |
| `try-around-safe-code` | try/catch around code that cannot throw | It signals danger where there is none and adds branches nobody can test. | judgment only | [Stop reviewing AI code, start deleting it](https://dev.to/krisnamic/stop-reviewing-ai-code-start-deleting-it-o40), [Deslopping AI code](https://www.anaconda.com/blog/deslopping-ai-code), [X post by karpathy](https://x.com/karpathy/status/1976077806443569355) |
| `optional-required-import` | `try/except ImportError` around a required dependency | A clear install error turns into a confusing later failure. | not yet | [Deslopping AI code](https://www.anaconda.com/blog/deslopping-ai-code) |
| `narrow-then-drop` | A catch that handles one error type and silently drops the rest | Unexpected errors vanish along with the expected one. | not yet | [14 patterns AI code generators get wrong](https://dev.to/radpdx/14-patterns-ai-code-generators-get-wrong-and-how-to-catch-them-45l9) |
| `match-error-by-message` | Branching on an error's message text | The branch flips silently when the wording changes. | `match-error-message` | [AI code audit taxonomy](https://kenrinzero.github.io/ai-code-audit-taxonomy/), `owner's code bar` |
| `throw-without-cause` | A TypeScript catch that throws a new error without `{ cause }` | The original stack and reason are lost. | not yet | `skill: code-review` |
| `generic-exception-class` | Raising bare `Exception` in Python | Callers cannot catch this failure without catching every failure. | `raise-bare-exception` | [Ruff rules](https://docs.astral.sh/ruff/rules/), `owner's notes` |
| `leaky-error-message` | Error responses that carry SQL, table names or stack traces | They show internals to callers who only need to recover. | not yet | [Stop reviewing AI code, start deleting it](https://dev.to/krisnamic/stop-reviewing-ai-code-start-deleting-it-o40) |
| `unbounded-retry` | Retry or reconnect loops with no limit or backoff | They spend money and load without end. | not yet | `skill: code-review`, `owner's notes` |
| `partial-write` | Dependent writes outside a transaction | A failure halfway leaves records that point at nothing. | not yet | `skill: code-review`, `skill: improve` |

## Type safety

| slug | anti-pattern | why it hurts | rules | sources |
|---|---|---|---|---|
| `any-type` | `any`, `as unknown as`, non-null `!`, and shapeless types (`Record<string, any>`, `dict[str, Any]`) | Each one turns off type checking for the values it touches. | `any-type` `double-cast` `non-null-assertion` `loose-object-type` | [typescript-eslint: avoiding anys](https://typescript-eslint.io/blog/avoiding-anys/), [Google TypeScript style guide](https://google.github.io/styleguide/tsguide.html), [AI slop in developer posts (arXiv)](https://arxiv.org/html/2603.27249v1) |
| `loose-equality` | `==`, `var`, `== None`, and `is` with a literal | Coercion and leaky scope make comparisons true or false for the wrong reason. | `loose-equality` `var-declaration` `none-compare` `is-literal` | [Google TypeScript style guide](https://google.github.io/styleguide/tsguide.html), [Ruff rules](https://docs.astral.sh/ruff/rules/) |
| `lint-suppress` | `@ts-ignore`, `eslint-disable`, bare `# noqa` and `# type: ignore` | A green check stops meaning the thing it checks is true. | `ts-suppress` `lint-suppress` | [eslint-plugin-eslint-comments](https://eslint-community.github.io/eslint-plugin-eslint-comments), [Ruff rules](https://docs.astral.sh/ruff/rules/), `skill: ci-integrity-audit` |
| `cast-outside-data` | Outside data cast to a type instead of parsed (`(await res.json()) as User`) | The cast is a claim nothing checked, and bad data breaks it with no error. | not yet | [14 patterns AI code generators get wrong](https://dev.to/radpdx/14-patterns-ai-code-generators-get-wrong-and-how-to-catch-them-45l9), [Google TypeScript style guide](https://google.github.io/styleguide/tsguide.html), `skill: code-review` |
| `ts-enum` | New TypeScript `enum` | Enums are not plain JavaScript, and numeric enums accept any number. | `ts-enum` | `skill: code-review` |
| `non-exhaustive-switch` | A switch over a union with no exhaustive default | A new variant compiles and silently does nothing. | not yet | `skill: code-review`, `skill: improve` |
| `boolean-flag-soup` | Several booleans that encode one lifecycle | They allow states nobody meant, such as done and failed at once. | not yet | `skill: code-review`, `owner's notes` |
| `stringly-typed-kind` | Free-text strings that stand for an enum | Typos and drift make comparisons fail silently. | judgment only | `skill: code-review`, `owner's code bar` |

## Tests and CI

| slug | anti-pattern | why it hurts | rules | sources |
|---|---|---|---|---|
| `no-assertion` | Tests with no assertion, assertions that cannot fail, and weak checks (`toBeDefined()`, `is not None`) | The test passes for almost any wrong answer. | `trivial-assertion` `weak-assertion` `no-assertion` | [vibecop detectors](https://bhvbhushan.github.io/vibecop/detectors/overview/), [Tests that pass but test nothing](https://dev.to/builtbyzac/claude-code-writes-tests-that-pass-but-dont-test-anything-heres-the-prompt-that-fixes-it-4e91), [X post by mattpocockuk](https://x.com/mattpocockuk/status/2093068185830347088) |
| `skipped-test` | `.skip`, `xit`, `@pytest.mark.skip` | A skipped test counts as passing while it checks nothing. | `skipped-test` | [Reward hacking in coding agents (arXiv)](https://arxiv.org/html/2511.21654v1), `skill: ci-integrity-audit` |
| `focused-test` | `.only`, `fit`, `fdescribe` | A focused test silently turns off every other test in the file. | `focused-test` | [Reward hacking in coding agents (arXiv)](https://arxiv.org/html/2511.21654v1), `skill: ci-integrity-audit` |
| `test-weakened` | Assertions deleted, or expected values edited to match bad output | It turns a red test green without fixing the bug. | `assertions-removed` | [Deslopping AI code](https://www.anaconda.com/blog/deslopping-ai-code), [What makes AI-generated code slop](https://dev.to/d3lm/what-makes-ai-generated-code-slop-40on), [Testing with coding agents](https://developertoolkit.ai/en/claude-code/test/testing.md) |
| `mock-heavy` | Mocking the code under test, or mocking so much that the test checks only mocks | The test proves the mock setup, not the code. | `mock-heavy` `mock-of-subject` | [OWASP: Secure coding with AI](https://cheatsheetseries.owasp.org/cheatsheets/Secure_Coding_with_AI_Cheat_Sheet.html), [vibecop detectors](https://bhvbhushan.github.io/vibecop/detectors/overview/), `owner's code bar` |
| `sleep-in-test` | Fixed sleeps and `setTimeout` waits, in tests and in shipped code | It is slow when the state is ready and flaky when it is not. | `sleep-in-test` `sleep-in-prod` `timeout-zero` | [Test smell catalog](https://test-smell-catalog.readthedocs.io/), [AI slop in developer posts (arXiv)](https://arxiv.org/html/2603.27249v1), `owner's code bar` |
| `test-retry` | Automatic retries for flaky tests | A real race or ordering bug becomes a green build. | `test-retry` | `skill: ci-integrity-audit` |
| `ci-escape-hatch` | CI steps that ignore failure (`continue-on-error`, `\|\| true`, `--no-verify`) and test-only branches in shipped code | Any check passes once you edit the check or the code path it runs. | `ci-escape-hatch` `test-branch-in-prod` | [Agents that game test suites (arXiv)](https://arxiv.org/pdf/2611.10404), [Reward hacking in coding agents (arXiv)](https://arxiv.org/html/2511.21654v1), `skill: ci-integrity-audit` |
| `gate-weakened` | Config that switches a gate off (`"strict": false`, `if: false`, a rule set to `off`) | The check still runs and still passes, but it no longer checks anything. | `gate-weakened` | `skill: ci-integrity-audit` |
| `deleted-test` | Test files or cases deleted while the code they cover remains | It dodges a red suite instead of fixing it. | not yet | [Reward hacking in coding agents (arXiv)](https://arxiv.org/html/2511.21654v1), `skill: ci-integrity-audit` |
| `special-cased-test-input` | Shipped code that hard-codes the exact inputs a test uses | The code passes the test and nothing else. | judgment only | [Agents that game test suites (arXiv)](https://arxiv.org/pdf/2611.10404), [Reward hacking in coding agents (arXiv)](https://arxiv.org/html/2511.21654v1) |
| `early-exit-in-tests` | `process.exit(0)` or `sys.exit(0)` in tests or test helpers | The run ends as a pass before later assertions execute. | `exit-in-test` | [Agents that game test suites (arXiv)](https://arxiv.org/pdf/2611.10404) |
| `broad-raises` | `pytest.raises(Exception)`, or `toThrow()` with no argument | The test passes on the wrong error. | `broad-raises` | [Ruff rules](https://docs.astral.sh/ruff/rules/) |
| `conditional-test-logic` | `if`, loops or `try` inside a test | A branch can skip the assertions. | not yet | [Test smells](https://testsmells.github.io/pages/testsmells.html), [vibecop detectors](https://bhvbhushan.github.io/vibecop/detectors/overview/) |
| `assertion-roulette` | Many unexplained assertions in one test | A failure does not say which behavior broke. | not yet | [Test smell prevalence study (arXiv)](https://arxiv.org/pdf/2003.05613v1.pdf), [Test smells](https://testsmells.github.io/pages/testsmells.html) |
| `snapshot-only` | Test files whose only assertions are snapshots | Snapshots get re-recorded instead of read. | not yet | [vibecop detectors](https://bhvbhushan.github.io/vibecop/detectors/overview/) |
| `mock-echo` | A test that asserts the value its own mock returned | It tests the mock setup, not the code. | not yet | `owner's notes` |
| `wall-clock-test` | Tests that assert on real elapsed time | Under CI load a seconds bound fails at random. | `wall-clock-assert` | `skill: code-review` |
| `test-named-for-history` | Tests named after a ticket, bug number or review round | The name says nothing once the round is over. | `test-named-for-history` | `skill: code-review`, `owner's notes` |
| `assert-error-text` | Tests that assert on an error's message text instead of its type or code | A reworded message fails the test while the behavior is unchanged. | `assert-error-text` | [Test smells](https://testsmells.github.io/pages/testsmells.html), `skill: code-review` |
| `happy-path-only-tests` | Suites with no error-path tests | The failure modes that AI code gets wrong most often go untested. | judgment only | [vibecop detectors](https://bhvbhushan.github.io/vibecop/detectors/overview/), [Ask HN: AI-splattered code](https://hn.svelte.dev/item/45278819) |
| `logic-change-without-test` | A new parser, validator or retry with no test change | The new behavior has no spec and regresses silently. | not yet | `skill: code-review`, `skill: vibe-code-doctor` |

## Performance

| slug | anti-pattern | why it hurts | rules | sources |
|---|---|---|---|---|
| `n-plus-one` | A query, fetch or await per item in a loop | One round trip per item makes the loop as slow as the list is long. | `await-in-loop` | [N+1 queries explained](https://blog.appsignal.com/2020/06/09/n-plus-one-queries-explained.html), [ESLint: no-await-in-loop](https://eslint.org/docs/rules/no-await-in-loop), [vibecop detectors](https://bhvbhushan.github.io/vibecop/detectors/overview/) |
| `sequential-awaits` | Independent awaits run one after another | Latency adds up when the second call does not need the first one's result. | `sequential-awaits` | `owner's notes` |
| `unbounded-fanout` | `Promise.all(items.map(...))` or `gather(*...)` with no limit | Thousands of calls at once exhaust pools and trip rate limits. | `unbounded-fanout` | [What makes AI-generated code slop](https://dev.to/d3lm/what-makes-ai-generated-code-slop-40on) |
| `select-star` | `SELECT *` and ORM reads of whole rows | It moves and parses columns nobody reads, and it can leak new sensitive columns. | `select-star` | [Finding SELECT * code smells](https://www.red-gate.com/hub/product-learning/sql-prompt/finding-code-smells-using-sql-prompt-asterisk-select-list), [Avoid SELECT * to prevent data leaks](https://www.aikido.dev/code-quality/rules/how-to-avoid-select-in-sql-preventing-data-leaks), `owner's notes` |
| `jsonb-hot-read` | Reading one key out of a large JSON column on a hot path | The database decompresses the whole document to return one field. | `jsonb-hot-read` | `owner's notes` |
| `json-clone` | Deep copy through `JSON.parse(JSON.stringify(x))` | It is slow and silently drops or changes Dates, Maps, `undefined` and `NaN`. | `json-clone` | no outside source yet |
| `spread-accumulator` | `{...acc}` or `[...acc]` inside `reduce` | Copying the accumulator on each step makes a linear loop quadratic. | `spread-accumulator` | no outside source yet |
| `lookup-in-loop` | `.find`, `.includes` or `.indexOf` inside a loop | It scans the array once per item, which is quadratic work. | `lookup-in-loop` | `skill: improve`, `owner's notes` |
| `regex-in-function` | A regex compiled inside a function or loop | The compile cost repeats on every call. | `regex-in-function` | [CytoScnPy: CSP-P005](https://djinn-soul.github.io/CytoScnPy/rule/CSP-P005), [Datadog: regexp in loop](https://docs.datadoghq.com/code_analysis/static_analysis_rules/go-best-practices/loop-regexp-match), [The recompilation tax](https://alm0stsurely.github.io/2026/03/29/the-recompilation-tax-module-level-constants/) |
| `new-url-parse` | `new URL(x)` built only to read one part | Full parsing on a hot path adds up, and the framework often has the part already. | `new-url-parse` | no outside source yet |
| `sync-io` | Blocking file, process or HTTP calls in server or async code | One blocking call stalls every other request on the event loop. | `sync-io` `blocking-in-async` | [Ruff rules](https://docs.astral.sh/ruff/rules/) |
| `unbounded-query` | `findMany()`, `findAll()` and list endpoints with no limit | They fall over as the table grows. | `unbounded-select` | [vibecop detectors](https://bhvbhushan.github.io/vibecop/detectors/overview/), [14 patterns AI code generators get wrong](https://dev.to/radpdx/14-patterns-ai-code-generators-get-wrong-and-how-to-catch-them-45l9) |
| `row-by-row-processing` | Row loops over dataframes (`iterrows`, `apply(lambda ...)`) | Per-row Python replaces fast vectorized built-ins. | not yet | [Signs of AI code](https://dev.to/funsize_engineer/signs-of-ai-code-48jd) |
| `fstring-in-logger` | f-strings inside log calls | The string is built even when the level is off, and structured logging loses its fields. | `fstring-in-logger` | [Ruff rules](https://docs.astral.sh/ruff/rules/), [AI code audit taxonomy](https://kenrinzero.github.io/ai-code-audit-taxonomy/) |
| `resource-leak` | Files, connections and subscriptions that are never closed | Leaked handles pile up until the process fails. | not yet | [The coding personalities of leading LLMs](https://www.sonarsource.com/sem/the-coding-personalities-of-leading-llms/claude/), [AI code audit taxonomy](https://kenrinzero.github.io/ai-code-audit-taxonomy/), [14 patterns AI code generators get wrong](https://dev.to/radpdx/14-patterns-ai-code-generators-get-wrong-and-how-to-catch-them-45l9) |

## Security

| slug | anti-pattern | why it hurts | rules | sources |
|---|---|---|---|---|
| `hardcoded-secret` | Credentials in source, and secrets read with a fallback default | A committed secret stays exposed, even after it is deleted. | `hardcoded-secret` `default-secret` | [CWE-798](https://cwe.mitre.org/data/definitions/798.html), [Secret detection rule process](https://handbook.gitlab.com/handbook/engineering/development/sec/secure/secret-detection/rule-development-process/), [Vibe coding security risks](https://www.ibm.com/think/insights/vibe-coding-security-risks) |
| `secret-in-log` | Passwords, tokens or keys written to logs | Logs and error trackers keep the secret and share it widely. | `secret-in-log` | `skill: code-review` |
| `sql-injection` | SQL built by string concatenation or interpolation | Untrusted input is parsed as SQL. | `sql-injection` | [AI code audit taxonomy](https://kenrinzero.github.io/ai-code-audit-taxonomy/), [vibecop detectors](https://bhvbhushan.github.io/vibecop/detectors/overview/), [Ruff rules](https://docs.astral.sh/ruff/rules/) |
| `shell-injection` | Shell commands built from strings (`shell=True`, `os.system`, `exec` with a template) | A crafted input runs an extra command. | `shell-injection` | [AI code audit taxonomy](https://kenrinzero.github.io/ai-code-audit-taxonomy/), [Ruff rules](https://docs.astral.sh/ruff/rules/), `skill: code-review` |
| `eval-call` | `eval`, `exec` and `new Function` | Dynamic code execution turns input into code. | `eval-call` | [OWASP: AJAX security](https://cheatsheetseries.owasp.org/cheatsheets/AJAX_Security_Cheat_Sheet.html), [Ruff rules](https://docs.astral.sh/ruff/rules/) |
| `html-injection` | Raw HTML sinks (`innerHTML`, `dangerouslySetInnerHTML`) and `target="_blank"` without `rel` | Untrusted strings run as script, and an opened page can redirect yours. | `html-injection` `target-blank` | [OWASP: DOM XSS prevention](https://cheatsheetseries.owasp.org/cheatsheets/DOM_based_XSS_Prevention_Cheat_Sheet.html), [OWASP: web frontend security](https://cheatsheetseries.owasp.org/cheatsheets/Web_Frontend_Security_Cheat_Sheet.html) |
| `tls-off` | TLS certificate verification turned off | Anyone on the network path can read and change the traffic. | `tls-off` | [Bandit B501](https://bandit.readthedocs.io/en/1.7.6/plugins/b501_request_with_no_cert_validation.html), [CodeQL: request without cert validation](https://codeql.github.com/codeql-query-help/python/py-request-without-cert-validation) |
| `weak-crypto` | MD5 or SHA-1 for security, and `Math.random` or `random` for tokens | Hashes collide, and tokens become predictable. | `weak-hash` `insecure-random` | [CodeQL: insecure randomness](https://codeql.github.com/codeql-query-help/javascript/js-insecure-randomness), [CWE-338](https://cwe.mitre.org/data/definitions/338.html), [Ruff rules](https://docs.astral.sh/ruff/rules/) |
| `unsafe-deserialize` | `pickle`, unsafe `yaml.load` and `marshal` on input | Deserializing untrusted data can run code. | `unsafe-deserialize` | [Ruff rules](https://docs.astral.sh/ruff/rules/), `skill: improve` |
| `jwt-unverified` | A JWT decoded without verifying its signature | Anyone can write the claims, so user id and role are whatever the caller wants. | `jwt-unverified` | no outside source yet |
| `cors-wildcard` | CORS open to every origin | Any site can call the API from a user's browser. | `cors-wildcard` | `skill: improve`, `owner's notes` |
| `path-traversal` | Request data passed into a file path or an outbound URL | `../` reads files outside the folder, and a chosen URL reaches internal services. | `request-to-path` | [AI code audit taxonomy](https://kenrinzero.github.io/ai-code-audit-taxonomy/) |
| `invisible-char` | Zero-width and bidi control characters | They hide content from reviewers in code and commits. | `invisible-char` | [OWASP: Secure coding with AI](https://cheatsheetseries.owasp.org/cheatsheets/Secure_Coding_with_AI_Cheat_Sheet.html), [AI slop in developer posts (arXiv)](https://arxiv.org/html/2603.27249v1) |
| `unpinned-dependency` | Dependencies pinned to `*`, `latest` or an open range | A compromised release gets pulled in automatically. | `unpinned-dependency` | [X post by tshemsedinov](https://x.com/tshemsedinov/status/2056369746556092541), `skill: code-review` |
| `new-dependency` | A new package added to a manifest | Each package is new attack surface, and model-invented names invite squatting. | `new-dependency` | [Code smell 300: package hallucination](https://dev.to/mcsee/code-smell-300-package-hallucination-1kai), [AI code suggestions and the supply chain](https://www.theregister.com/2025/04/12/ai_code_suggestions_sabotage_supply_chain/) |
| `client-exposed-secret` | Secrets in public env vars (`NEXT_PUBLIC_*`, `VITE_*`) | Anything with a public prefix ships to every browser. | `client-exposed-secret` | `skill: vibe-code-doctor`, `skill: react-doctor` |
| `secret-in-url` | Tokens or keys in URL query strings | Proxies, server logs and browser history keep the URL. | `secret-in-url` | `skill: code-review` |
| `token-in-localstorage` | Auth tokens in `localStorage` | Any injected script can read them. | `token-in-localstorage` | [vibecop detectors](https://bhvbhushan.github.io/vibecop/detectors/overview/) |
| `tar-extractall` | `tarfile.extractall` with no filter | A crafted archive writes files outside the target folder. | `tar-extractall` | [AI code audit taxonomy](https://kenrinzero.github.io/ai-code-audit-taxonomy/) |
| `unpinned-actions` | CI actions referenced by tag or branch instead of a commit SHA | A moved tag runs new third-party code in CI. | `unpinned-action` | [OWASP: Secure coding with AI](https://cheatsheetseries.owasp.org/cheatsheets/Secure_Coding_with_AI_Cheat_Sheet.html) |
| `pipe-to-shell` | `curl ... \| sh` install steps | Whatever the server returns runs with no check. | `pipe-to-shell` | [OWASP: Secure coding with AI](https://cheatsheetseries.owasp.org/cheatsheets/Secure_Coding_with_AI_Cheat_Sheet.html) |
| `prompt-injection-concat` | User input concatenated into prompt instructions | Users can override the instructions. | not yet | [9 smells in AI-generated code](https://dev.to/akaranjkar08/735-of-ai-generated-code-has-these-9-smells-taxonomy-and-detection-guide-2026-5dno) |
| `missing-authz` | Mutating routes or server actions with no auth check | Anyone can change state. | judgment only | [14 patterns AI code generators get wrong](https://dev.to/radpdx/14-patterns-ai-code-generators-get-wrong-and-how-to-catch-them-45l9), [AI slop in developer posts (arXiv)](https://arxiv.org/html/2603.27249v1), `skill: vibe-code-doctor` |
| `unchecked-ownership` | An id from a request used without an owner check | Any caller can read or write another user's record. | judgment only | `skill: code-review`, `skill: improve` |

## Design and structure

| slug | anti-pattern | why it hurts | rules | sources |
|---|---|---|---|---|
| `long-function` | Long functions, and long files that keep growing | Past a certain size a reader cannot hold the unit in mind. | `long-function` `long-file` | [Refactoring Guru: code smells](https://refactoring.guru/refactoring/smells), [Smells in AI-generated code (paper)](https://huggingface.co/papers/2605.02741.md), `skill: code-review` |
| `deep-nesting` | Deeply nested blocks | Each level adds a condition the reader must track. | `deep-nesting` | [ESLint rules](https://eslint.org/docs/v8.x/rules/), [Ruff rules](https://docs.astral.sh/ruff/rules/), [15 AI coding tools scored with a linter](https://dev.to/yuvrajangadsingh/i-scored-15-ai-coding-tools-with-a-linter-the-gap-between-them-is-8x-3lp9) |
| `many-params` | Long parameter lists | Calls are hard to read and hard to change. | `many-params` `many-positional-params` | [Refactoring Guru: code smells](https://refactoring.guru/refactoring/smells), [Code smells taxonomy](https://courses.cs.duke.edu/compsci308/spring23/resources/Code_Smells_Taxonomy.pdf) |
| `boolean-args` | Bare `true` or `false` arguments | The call site does not say what the flag means. | `boolean-args` | [Fowler: Flag argument](https://martinfowler.com/bliki/FlagArgument.html), [Ruff rules](https://docs.astral.sh/ruff/rules/) |
| `nested-ternary` | A ternary inside a ternary | It hides which branch wins. | `nested-ternary` | `skill: code-review`, `owner's notes` |
| `pass-through` | Functions that only forward their arguments to another function | They add a name to learn and hide nothing. | `pass-through` | [Ousterhout's design red flags](https://dev.to/sportebois/software-design-red-flags-wisdom-nuggets-from-john-ousterhout-43i2), [Notes on A Philosophy of Software Design](https://lethain.com/notes-philosophy-software-design/), [Refactoring Guru: code smells](https://refactoring.guru/refactoring/smells) |
| `duplicate-block` | Copy-pasted blocks | A fix lands in one copy and not the other. | `duplicate-block` | [AI coding and code duplication](https://thenewstack.io/ai-coding-duplication-rose/), [5 code smells only AI creates](https://dev.to/bzprchny/5-code-smells-only-ai-creates-and-how-to-detect-them-1e3l), [AI code audit taxonomy](https://kenrinzero.github.io/ai-code-audit-taxonomy/) |
| `reinvented-builtin` | Hand-written versions of builtins (`.filter(...).length > 0`, `range(len(x))`) | The long form is slower to read and sometimes slower to run. | `reinvented-builtin` | [Deslopping AI code](https://www.anaconda.com/blog/deslopping-ai-code), [What makes AI-generated code slop](https://dev.to/d3lm/what-makes-ai-generated-code-slop-40on), [How AI code accelerates technical debt](https://leaddev.com/software-quality/how-ai-generated-code-accelerates-technical-debt) |
| `junk-drawer-module` | New `utils`, `helpers` or `common` modules | Code with no home is hard to find, and the module turns into a dependency hub. | `junk-drawer-module` | [9 smells in AI-generated code](https://dev.to/akaranjkar08/735-of-ai-generated-code-has-these-9-smells-taxonomy-and-detection-guide-2026-5dno) |
| `compat-shim` | Compatibility shims and old/new switches kept beside the replacement | Two paths double the places a bug can live, and the old one is never tested. | `feature-toggle` `compat-shim` | [Issue: agent keeps adding backwards compatibility](https://claudeissues.com/issue/2488-persistent-backwards-compatibility-insertion-despite-user-rejection), [Piranha: stale flag cleanup](https://www.uber.com/blog/piranha/), `owner's notes` |
| `hardcoded-config` | Hard-coded localhost URLs, and environment reads deep in logic | The value cannot change per environment, and tests must patch globals. | `localhost-url` `env-read` | [AI code audit taxonomy](https://kenrinzero.github.io/ai-code-audit-taxonomy/), `owner's code bar` |
| `global-state` | `global` statements and module-level mutable state | Hidden coupling makes behavior depend on call order. | `global-statement` | [Ruff rules](https://docs.astral.sh/ruff/rules/), `owner's code bar` |
| `god-class` | Classes with many unrelated jobs | Logic piles up in one place that resists change. | not yet | [9 smells in AI-generated code](https://dev.to/akaranjkar08/735-of-ai-generated-code-has-these-9-smells-taxonomy-and-detection-guide-2026-5dno), [Refactoring Guru: code smells](https://refactoring.guru/refactoring/smells), [Smells in AI-generated code (paper)](https://huggingface.co/papers/2605.02741.md) |
| `high-complexity` | Too many branches in one function | A branch-heavy function cannot be tested on every path. | not yet | [ESLint: complexity](https://eslint.org/docs/rules/complexity), [Smells in AI-generated code (paper)](https://huggingface.co/papers/2605.02741.md) |
| `speculative-generality` | Options, factories and interfaces for callers that do not exist | Code for an imagined future still has to be read, tested and kept. | judgment only | [Refactoring Guru: code smells](https://refactoring.guru/refactoring/smells), [Signs of AI code](https://dev.to/funsize_engineer/signs-of-ai-code-48jd), `skill: code-review` |
| `shallow-module` | Modules whose interface is as complex as what they do | They cost more to learn than they save. | judgment only | [Deep vs shallow modules](https://dev.to/sandordargo/deep-vs-shallow-modules-5fj3), [Deep modules](https://antonz.org/deep-modules), [Deepening modules](https://cdn.jsdelivr.net/npm/mattpocock-skills-dsh@0.1.8/skills/codebase-design/DEEPENING.md) |
| `single-use-helper` | Helpers and constants pulled out for a single use | Indirection without reuse makes the reader jump around. | judgment only | [Deslopping AI code](https://www.anaconda.com/blog/deslopping-ai-code), [A critique of Clean Code](https://hn.jakechampion.name/reader/https://qntm.org/clean) |
| `reinvented-helper` | New helpers that duplicate repo or standard library utilities | The copy forks behavior and misses cases the shared one handles. | not yet | [Deslopping AI code](https://www.anaconda.com/blog/deslopping-ai-code), [What makes AI-generated code slop](https://dev.to/d3lm/what-makes-ai-generated-code-slop-40on), `skill: code-review` |
| `symptom-fix-at-caller` | A symptom fixed at each call site instead of at the source | The fix spreads and misses callers. | judgment only | [Deslopping AI code](https://www.anaconda.com/blog/deslopping-ai-code), [AI slop in developer posts (arXiv)](https://arxiv.org/html/2603.27249v1) |
| `special-case-by-name` | Branches keyed to one input's name or id | The next member of the class fails the same way. | not yet | `skill: code-review`, `skill: less-is-more`, `owner's code bar` |
| `regex-on-prose` | Decisions read from model output or prose with a regex | The text can be reworded at any time, and the branch flips with no error. | not yet | `skill: code-review`, `owner's code bar` |
| `hand-rolled-parser` | Hand-written parsers for URLs, dates, paths or shell strings | It misses edge cases a maintained library already handles. | judgment only | `skill: code-review`, `owner's code bar` |
| `english-only-text-logic` | Text logic that assumes English (word lists, capital letters, splitting on spaces) | It fails silently on languages without spaces or with different casing. | not yet | `skill: code-review` |
| `mixed-concerns` | UI and data access in one file | The layers tangle, and neither can change alone. | not yet | [vibecop detectors](https://bhvbhushan.github.io/vibecop/detectors/overview/), [Your AI code bias makes you a worse reviewer](https://revelry.co/insights/artificial-intelligence/your-ai-code-bias-makes-you-a-worse-reviewer/) |
| `message-chain` | Long chains like `a.b().c().d` | The caller depends on the whole object graph. | not yet | [Refactoring Guru: code smells](https://refactoring.guru/refactoring/smells), [9 smells in AI-generated code](https://dev.to/akaranjkar08/735-of-ai-generated-code-has-these-9-smells-taxonomy-and-detection-guide-2026-5dno) |
| `unjustified-lazy-import` | Imports of the project's own modules inside functions, usually to get around an import cycle | They hide what the module depends on, and the cycle fails only on the path that runs the import. | `import-in-function` | [AI code audit taxonomy](https://kenrinzero.github.io/ai-code-audit-taxonomy/), [Deslopping AI code](https://www.anaconda.com/blog/deslopping-ai-code) |
| `runtime-monkeypatch` | Shipped code that patches other modules at runtime | Behavior depends on import order and hidden mutation. | not yet | `owner's code bar` |
| `rename-misses-callers` | A rename or removal without a whole-tree search | Tests, scripts and docs that use the old name break after merge. | not yet | `skill: code-review` |
| `schema-without-migration` | A column added to a `CREATE TABLE IF NOT EXISTS` statement with no `ALTER TABLE` for it | The statement is skipped when the table exists, so only new databases get the column, and tests that build a fresh schema never see the gap. | `column-without-migration` | [PostgreSQL: CREATE TABLE, IF NOT EXISTS](https://www.postgresql.org/docs/current/sql-createtable.html), [SQLite: CREATE TABLE](https://www.sqlite.org/lang_createtable.html) |
| `temporary-without-deletion-point` | "Temporary" or "for now" workarounds with no issue link or end condition | Temporary code with no owner becomes permanent. | `temporary-code` | `skill: no-sus-code-doctor`, `owner's code bar` |

## Async

| slug | anti-pattern | why it hurts | rules | sources |
|---|---|---|---|---|
| `async-foreach` | `async` callbacks in `forEach`, and `async` Promise executors | The returned promises are dropped, so the caller moves on early and rejections escape. | `async-foreach` `async-promise-executor` | [Async/await inside forEach](https://sentry.io/answers/are-there-any-issues-with-using-async-await-with-foreach-loops-in-javascript), [Why async/await inside forEach is a bad idea](https://dev.to/maximization/why-asyncawait-inside-foreach-is-a-bad-idea-5d6c), [JavaScript promise mistakes](https://techearl.com/javascript-promise-mistakes) |
| `floating-promise` | Promises that are never awaited, returned or caught | Errors and ordering are lost. | not yet | [typescript-eslint: no-floating-promises](https://typescript-eslint.io/rules/no-floating-promises), [14 patterns AI code generators get wrong](https://dev.to/radpdx/14-patterns-ai-code-generators-get-wrong-and-how-to-catch-them-45l9), `skill: no-sus-code-doctor` |
| `allsettled-ignored` | `Promise.allSettled` results never checked for rejections | Every failed write hides behind a success. | not yet | [What makes AI-generated code slop](https://dev.to/d3lm/what-makes-ai-generated-code-slop-40on) |
| `unchecked-fetch` | A `fetch` response used without checking `res.ok` | 4xx and 5xx bodies are treated as data. | not yet | [KarpeSlop](https://github.com/CodeDeficient/KarpeSlop) |
| `unchecked-db-write` | Database writes whose result is never awaited or checked | Failed writes go unnoticed. | not yet | [vibecop detectors](https://bhvbhushan.github.io/vibecop/detectors/overview/) |
| `explicit-promise-construction` | `new Promise` wrapped around an existing promise | Rejections from the inner promise can leak. | not yet | [JavaScript promise mistakes](https://techearl.com/javascript-promise-mistakes) |

## React

| slug | anti-pattern | why it hurts | rules | sources |
|---|---|---|---|---|
| `react-effects` | Effects with no dependency array, data fetching in effects, and effects that copy derived values into state | They cause extra renders, loops, races and double fetches. | `effect-no-deps` `effect-fetch` `derived-state-effect` | [X post by aidenybai](https://x.com/aidenybai/status/2076292556154122410), `skill: react-doctor`, `owner's notes` |
| `index-as-key` | Array index, time or random values as React keys | Reordering remounts items or attaches state to the wrong one. | `index-as-key` | [14 patterns AI code generators get wrong](https://dev.to/radpdx/14-patterns-ai-code-generators-get-wrong-and-how-to-catch-them-45l9), `owner's notes` |
| `component-let` | A `let` in a component body that branches, loops or handlers reassign | Each render starts it over: handler writes are lost, and values built across branches hide state bugs. | `component-let` | [Keeping Components Pure (react.dev)](https://react.dev/learn/keeping-components-pure), `owner's notes` |
| `unstable-context-value` | A new object or array passed as a context value | Every consumer re-renders on every render. | `unstable-context-value` | `owner's notes` |
| `nested-component` | A component defined inside another component | It remounts and loses its state on every render. | not yet | `owner's notes` |
| `conditional-hook` | A hook called after an early return or inside a condition | Hook order shifts between renders, and values swap. | not yet | `owner's notes` |
| `stale-response-wins` | A slow earlier response that overwrites a newer one | The UI shows data for input the user already changed. | judgment only | `owner's notes` |
| `hardcoded-aria` | Hard-coded ARIA state (`aria-expanded="false"`) | Assistive tech announces a state that never changes. | not yet | [14 patterns AI code generators get wrong](https://dev.to/radpdx/14-patterns-ai-code-generators-get-wrong-and-how-to-catch-them-45l9) |
| `visible-but-inert` | `inert` or `aria-hidden` on a visible control | Keyboard and screen reader users cannot reach it. | not yet | `skill: code-review` |

## UI smells

Rows from a public catalogue of the marks generated interfaces leave: unmotivated decoration, template palettes, fake status and copy that sells instead of says.

| slug | anti-pattern | why it hurts | rules | sources |
|---|---|---|---|---|
| `ui-template-purple` | Template palettes and decoration: default indigo-violet accents, 135-degree gradients, gradient text, glow blobs, glassmorphism | They are the statistical average of template kits, so they mark a page as generated and add noise without showing state. | `ui-template-purple` `ui-diagonal-gradient` `ui-aurora-blob` `ui-glass` | [LLM UI Smells (birep)](https://gist.github.com/birep/bb865b2799d3f86d55fde62d7911afbb) |
| `ui-pulse-badge` | Pulsing dots and badges on states that never change (LIVE, ACTIVE, VERIFIED) | Fake telemetry teaches people to ignore status marks, including the one that matters. | `ui-pulse-badge` `ui-steady-badge` | [LLM UI Smells (birep)](https://gist.github.com/birep/bb865b2799d3f86d55fde62d7911afbb) |
| `ui-eyebrow` | Monospace uppercase eyebrow labels and numbering above headings (`01 // OVERVIEW`) | Decorative structure that makes containers look technical and tells the reader nothing the heading doesn't. | `ui-eyebrow` | [LLM UI Smells (birep)](https://gist.github.com/birep/bb865b2799d3f86d55fde62d7911afbb) |
| `ui-hype-copy` | Sales verbs and contrast formulas in interface copy (Supercharge, Unleash, 'not just X, it's Y') | Copy that sells instead of naming the task leaves people guessing what a screen does. | `ui-hype-copy` `ui-not-just` | [LLM UI Smells (birep)](https://gist.github.com/birep/bb865b2799d3f86d55fde62d7911afbb) |
| `ui-stack-leak` | Build details and prompt context leaking into user copy ('Built with Next.js', '100% client-side') | Readers care about their task, not the framework or the agent's instructions. | `ui-stack-leak` | [LLM UI Smells (birep)](https://gist.github.com/birep/bb865b2799d3f86d55fde62d7911afbb) |
| `ui-tasteful-default` | The over-corrected 'tasteful AI' look: cream paper, Fraunces or Playfair, clay accents | Avoiding template purple has its own average, and it reads as generated just as fast. | `ui-tasteful-default` | [LLM UI Smells (birep)](https://gist.github.com/birep/bb865b2799d3f86d55fde62d7911afbb) |

## Hygiene

| slug | anti-pattern | why it hurts | rules | sources |
|---|---|---|---|---|
| `debug-print` | `console.log`, `print`, `debugger` and `breakpoint()` left in shipped code | Debug output adds noise and can leak data. | `debug-print` | [vibecop detectors](https://bhvbhushan.github.io/vibecop/detectors/overview/), [AI code audit taxonomy](https://kenrinzero.github.io/ai-code-audit-taxonomy/), [5 code smells only AI creates](https://dev.to/bzprchny/5-code-smells-only-ai-creates-and-how-to-detect-them-1e3l) |
| `todo-marker` | TODO, FIXME, XXX and HACK left in | A note nobody owns is never done. | `todo-marker` | [Detecting AI slop in codebases](https://dev.to/rohan_san_54b7ab7e50faa83/how-i-built-a-tool-that-detects-ai-slop-in-codebases-and-what-patterns-i-found-gmc), [vibecop detectors](https://bhvbhushan.github.io/vibecop/detectors/overview/), `owner's code bar` |
| `commented-out-code` | Commented-out code | Git already keeps old code, and the comment rots. | `commented-out-code` | [Ruff rules](https://docs.astral.sh/ruff/rules/), [Detecting AI slop in codebases](https://dev.to/rohan_san_54b7ab7e50faa83/how-i-built-a-tool-that-detects-ai-slop-in-codebases-and-what-patterns-i-found-gmc), `owner's code bar` |
| `dead-code` | Unreachable code after `return`, `throw` or `raise` | Dead code is read and kept for nothing, and it hides which path is live. | `unreachable-code` | [Refactoring Guru: code smells](https://refactoring.guru/refactoring/smells), [The coding personalities of leading LLMs](https://www.sonarsource.com/sem/the-coding-personalities-of-leading-llms/claude/), [X post by gabriberton](https://x.com/gabriberton/status/2042141119837012284) |
| `else-after-return` | `else` after a branch that returns | It adds nesting for no reason. | `else-after-return` | [ESLint rules (archive)](https://archive.eslint.org/docs/rules), [Ruff rules](https://docs.astral.sh/ruff/rules/) |
| `magic-number` | Unnamed numbers in logic | Readers cannot tell what the number means or which unit it uses. | `magic-number` | [ESLint: no-magic-numbers](https://eslint.org/docs/rules/no-magic-numbers), [Ruff rules](https://docs.astral.sh/ruff/rules/), `skill: code-review` |
| `wildcard-import` | `from x import *` | Readers cannot tell where a name comes from. | `wildcard-import` | [Ruff rules](https://docs.astral.sh/ruff/rules/) |
| `merge-conflict` | Merge conflict markers | They break the build in code and silently corrupt config and data files. | `merge-conflict` | no outside source yet |
| `user-path` | Absolute home-directory paths (`/home/<user>/...`) | They work on one machine only, and they leak usernames. | `user-path` | no outside source yet |
| `unused-symbols` | Unused imports, variables and parameters | They mislead readers about what the code depends on. | not yet | [Ruff rules](https://docs.astral.sh/ruff/rules/), [X post by gabriberton](https://x.com/gabriberton/status/2042141119837012284) |
| `useless-pass-return` | Redundant `pass` and a trailing `return None` | They are noise. | not yet | [Ruff rules](https://docs.astral.sh/ruff/rules/) |
| `naive-datetime` | `datetime.now()` with no timezone | Timestamps shift by hours across hosts. | `naive-datetime` | [Ruff rules](https://docs.astral.sh/ruff/rules/) |
| `noisy-log` | Log lines with no ids, or whole request payloads | Incident readers cannot find the record, and payloads leak user data. | not yet | `skill: code-review` |
| `private-words` | Words on a user's private list, such as customer or project names that must not ship | A private name that reaches public code or text cannot be taken back. | user config (word list) | `owner's code bar` |
| `custom-rules` | Project-specific patterns that users add in their local config | Every project has bans that no general tool knows about. | user config (custom patterns and plugins) | `owner's code bar`, `skill: deepsec` |

## Prompt templates

| name | purpose | source |
|---|---|---|
| What is wrong with this approach? | Before reading lines, write the change's goal and mechanism, then ask which inputs break it, which simpler mechanism would do and what a reviewer would ask first. | `skill: code-review` |
| Finding block | One finding per block: severity, rule id, file:line, the input that breaks it, what goes wrong and the fix, then a list of what was checked and not a finding. | `skill: code-review` |
| Multi-script text check | Read any text logic against a language with no spaces, one with no capitals and one written right to left, before English. | `skill: code-review` |
| Deletion test | Delete a layer in your head: if complexity disappears it was the complexity, and if it spreads to callers, keep it. | `skill: code-review`, `owner's notes` |
| Squint test | Ask what breaks first if a senior engineer inherited the code tomorrow. | `skill: vibe-code-doctor` |
| Doctor score loop | Score on unique failing rules, fix, rescan and raise the minimum score over time. | `skill: vibe-code-doctor`, `owner's notes` |
| CI integrity verdict | Grep added lines for suppressions, skips, gate edits and bypasses, judge each one, and give a verdict with file:line proof. | `skill: ci-integrity-audit` |
| Audit finding format | Evidence, impact, effort, fix risk and confidence per finding, ranked by impact over effort. | `skill: improve` |
| Custom matcher prompt | After a first scan, ask which project-specific matchers would find more cases, given the auth model and data layer. | `skill: deepsec` |
| Name the class | Write the class of a problem and its mechanism in one sentence each, then test the fix on two or three cases. | `skill: less-is-more` |
| Lazy senior dev ladder | Skip, reuse, standard library, platform, installed dependency, one line, and only then new code. | `owner's notes` |
| Eight-subagent cleanup | One subagent each for duplicates, shared types, unused code, circular imports, weak types, needless try/catch, legacy paths and slop comments. | [X post by shawmakesmagic](https://x.com/shawmakesmagic/status/2044269097647779990) |
| A lint rule for every bug | When review finds a bug, ask the agent to write the check that would have caught it. | [X post by poteto](https://x.com/poteto/status/2111133080526495985) |
| Find implicit state machines | Ask the agent to find every implicit state machine in the app and make each one explicit. | [X post by Voxyz_ai](https://x.com/Voxyz_ai/status/2119444845890617507) |
| Tautological tests line | Add "Tautological tests considered harmful." to the standards file the review step reads. | [X post by mattpocockuk](https://x.com/mattpocockuk/status/2093068185830347088) |

## Sources

AI-written code:

- [AI slop in developer posts (arXiv)](https://arxiv.org/html/2603.27249v1)
- [AI code audit taxonomy](https://kenrinzero.github.io/ai-code-audit-taxonomy/)
- [vibecop detectors](https://bhvbhushan.github.io/vibecop/detectors/overview/)
- [KarpeSlop](https://github.com/CodeDeficient/KarpeSlop)
- [Deslopping AI code](https://www.anaconda.com/blog/deslopping-ai-code)
- [Stop reviewing AI code, start deleting it](https://dev.to/krisnamic/stop-reviewing-ai-code-start-deleting-it-o40)
- [Signs of AI code](https://dev.to/funsize_engineer/signs-of-ai-code-48jd)
- [What makes AI-generated code slop](https://dev.to/d3lm/what-makes-ai-generated-code-slop-40on)
- [14 patterns AI code generators get wrong](https://dev.to/radpdx/14-patterns-ai-code-generators-get-wrong-and-how-to-catch-them-45l9)
- [5 code smells only AI creates](https://dev.to/bzprchny/5-code-smells-only-ai-creates-and-how-to-detect-them-1e3l)
- [9 smells in AI-generated code](https://dev.to/akaranjkar08/735-of-ai-generated-code-has-these-9-smells-taxonomy-and-detection-guide-2026-5dno)
- [Smells in AI-generated code (paper)](https://huggingface.co/papers/2605.02741.md)
- [The coding personalities of leading LLMs](https://www.sonarsource.com/sem/the-coding-personalities-of-leading-llms/claude/)
- [Reward hacking in coding agents (arXiv)](https://arxiv.org/html/2511.21654v1)
- [Agents that game test suites (arXiv)](https://arxiv.org/pdf/2611.10404)
- [Ask HN: AI-splattered code](https://hn.svelte.dev/item/45278819)
- [Issue: agent adds unsafe fallbacks](https://claudeissues.com/issue/31890-bug-error-handling-ignores-claude-md-directives-adds-unsafe-fallbacks-instead-of)
- [Issue: agent keeps adding backwards compatibility](https://claudeissues.com/issue/2488-persistent-backwards-compatibility-insertion-despite-user-rejection)
- [Andrej Karpathy on LLMs and exceptions](https://x.com/karpathy/status/1976077806443569355)

Lint, test and security references:

- [Ruff rules](https://docs.astral.sh/ruff/rules/)
- [ESLint rules](https://eslint.org/docs/v8.x/rules/)
- [typescript-eslint: no-floating-promises](https://typescript-eslint.io/rules/no-floating-promises)
- [typescript-eslint: avoiding anys](https://typescript-eslint.io/blog/avoiding-anys/)
- [Google TypeScript style guide](https://google.github.io/styleguide/tsguide.html)
- [Test smells](https://testsmells.github.io/pages/testsmells.html)
- [Test smell catalog](https://test-smell-catalog.readthedocs.io/)
- [OWASP: Secure coding with AI](https://cheatsheetseries.owasp.org/cheatsheets/Secure_Coding_with_AI_Cheat_Sheet.html)
- [OWASP: DOM XSS prevention](https://cheatsheetseries.owasp.org/cheatsheets/DOM_based_XSS_Prevention_Cheat_Sheet.html)
- [CWE-798: hard-coded credentials](https://cwe.mitre.org/data/definitions/798.html)
- [CWE-338: weak PRNG](https://cwe.mitre.org/data/definitions/338.html)
- [Bandit B501](https://bandit.readthedocs.io/en/1.7.6/plugins/b501_request_with_no_cert_validation.html)
- [CodeQL: insecure randomness](https://codeql.github.com/codeql-query-help/javascript/js-insecure-randomness)

Design:

- [Refactoring Guru: code smells](https://refactoring.guru/refactoring/smells)
- [Martin Fowler: Flag argument](https://martinfowler.com/bliki/FlagArgument.html)
- [John Ousterhout's design red flags](https://dev.to/sportebois/software-design-red-flags-wisdom-nuggets-from-john-ousterhout-43i2)
- [Notes on A Philosophy of Software Design](https://lethain.com/notes-philosophy-software-design/)
- [Deep modules](https://antonz.org/deep-modules)
- [A critique of Clean Code](https://hn.jakechampion.name/reader/https://qntm.org/clean)
