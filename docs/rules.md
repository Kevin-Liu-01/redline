# Rules

redline ships 155 rules. Each one explains itself inline; this page lists them all.

## AI tells

| id | rule | severity | languages | why |
|---|---|---|---|---|
| `placeholder-code` | Placeholder instead of code | high | any | Models elide code with `// ... existing code ...` or `# implementation here`. When that lands in a commit, the real code is gone or was never written. |
| `stub-body` | Stubbed implementation | high | ts, py (prod code) | A function that only throws `not implemented` passes type checks and review, then fails in production on the first call. |
| `assistant-voice` | Chat voice in a comment | medium | any | Comments addressed to the person who asked for the change ('I've added', 'feel free to') are pasted from an assistant's answer. They say nothing about the code. |
| `changelog-comment` | Change-log comment | medium | any | Comments like `// Added retry` or `// now uses the new client` describe the diff, not the code. They are true for one commit and misleading forever after. |
| `floating-model` | Floating model alias | medium | ts, py | Aliases move to new snapshots without notice, so prompts, costs and outputs change with no code change. |
| `placeholder-value` | Placeholder value | medium | ts, py, c, sh (prod code) | Generated code ships with `YOUR_API_KEY` and `your-domain.com` in it. It runs, then fails at the first real request. |
| `stale-api` | Deprecated API | medium | ts, py | Deprecated APIs still work today and print warnings, change behavior or disappear in the next major version. |
| `versioned-name` | Versioned or boastful name | medium | ts, py, c | `parseV2`, `fetchDataNew`, `enhancedSearch` mean a second copy was added beside the first instead of replacing it. Names should say what a thing does. |
| `doc-sprawl` | Generated summary file | low | any | Agents leave `IMPLEMENTATION_SUMMARY.md` and `FIXES_REPORT.md` behind. They narrate one session and nobody updates them. |
| `em-dash` | Em or en dash | low | any | Readers now take the em dash as a sign nobody edited the text. In logs and UI strings it also breaks grep and plain-ASCII terminals. |
| `emoji` | Emoji in code | low | ts, py, c, sh | Emoji in logs, comments and error messages are a common AI tell. They don't grep, some terminals render them as boxes, and they add no meaning a word wouldn't. |
| `filler-comment` | Filler comment | low | any | 'This function is responsible for…' and section labels like `// Imports` restate the structure a reader can already see. Models add them by reflex. |
| `hype-words` | Marketing words | low | any | Words like robust, seamless and comprehensive are filler that models lean on. They make docs longer and say nothing checkable. |
| `numbered-name` | Numbered placeholder name | low | ts, py | `data2`, `result3` mean the author ran out of names. The reader has to trace where each one came from. |
| `obvious-docstring` | Docstring restates the name | low | py | 'Get the user.' on `get_user` tells nothing new. Docstrings earn their place with units, edge cases and failure modes. |
| `restating-comment` | Comment repeats the code | low | ts, py, c | `// increment counter` above `counter++` doubles the reading and goes stale when the code changes. It's the most common AI comment. |
| `section-banner` | Section banner comment | low | ts, py, c | `// ===== Helpers =====` banners split a file into chapters instead of splitting it into files. Models add them to look organised. |
| `step-comment` | Numbered step comments | low | any | `// Step 1:`, `// Step 2:` scaffolding is a tutorial habit. It goes stale when a step is added and hides the one comment that matters. |
| `todo-marker` | TODO left in | low | any | TODOs are where reviews hide unfinished work. They rarely get done and nobody owns them. |

## Error handling

| id | rule | severity | languages | why |
|---|---|---|---|---|
| `bare-except` | Bare except | high | py | `except:` catches everything, including Ctrl-C and `sys.exit`, so the program can't even be stopped cleanly. |
| `empty-catch` | Empty catch | high | ts, py | An empty catch makes every failure look like success. The bug surfaces later and far away, with no trace of the cause. |
| `mutable-default` | Mutable default argument | high | py | Python evaluates defaults once. A list or dict default is shared by every call, so state leaks between calls. |
| `promise-catch-noop` | Rejection swallowed | high | ts | An empty `.catch` turns every failure into silent success. The bug shows up later, far from the cause, with no log. |
| `broad-except` | except Exception | medium | py | Catching `Exception` treats a typo, a None and a network error the same way. Bugs get handled as if they were expected failures. |
| `catch-returns-empty` | Error turned into an empty value | medium | ts, py | Returning `null` or `[]` from a catch makes 'it failed' look like 'there was nothing'. The UI shows an empty list instead of an error. |
| `log-and-continue` | Logs the error and carries on | medium | ts, py | Logging an error and continuing means the caller thinks it worked. The log line is the only witness, and nobody reads it in time. |
| `match-error-message` | Branches on error text | medium | ts, py (prod code) | Error messages are for people and change without notice. A reworded message silently changes control flow. |
| `missing-timeout` | Network call without a timeout | medium | py | Without a timeout one stuck upstream holds a worker until the process dies. At scale that becomes an outage. |
| `throw-literal` | Throws a non-Error | medium | ts | Throwing a string or object loses the stack trace and breaks `instanceof Error` checks in handlers. |
| `assert-for-validation` | assert used for validation | low | py (prod code) | Asserts are for invariants in tests and debugging. Under `python -O` they are removed, so input validation built on them disappears. |
| `error-discarded` | Error caught and ignored | low | ts | A catch that never reads the error handles every failure the same way, including the ones you didn't expect. |
| `exit-in-library` | Exits the process | low | ts, py (prod code) | Exiting deep in a call stack skips cleanup, loses buffered logs and makes the code impossible to reuse or test. |
| `fetch-without-timeout` | fetch without a timeout | low | ts (prod code) | `fetch` has no default timeout. A hung upstream holds the request, the connection and the user until something else gives up. |
| `generic-error-message` | Generic error message | low | ts, py | 'Something went wrong' tells the on-call engineer nothing. Good messages name the operation and the input that failed. |
| `naive-datetime` | Time without a time zone | low | py | Naive datetimes compare wrongly with aware ones and shift when the server's zone or DST changes. |
| `raise-bare-exception` | Raises plain Exception | low | py | A generic exception forces callers into `except Exception`, which also catches real bugs. |
| `raise-without-from` | Re-raise loses the cause | low | py | Raising a new exception inside `except` without `from` buries the original error in 'During handling…' noise. |
| `silent-default` | Fallback hides missing data | low | ts, py (prod code) | Defaulting to `[]`, `{}` or `''` makes a missing field look like an empty one. The bug surfaces later as wrong output, not as an error. |

## Type safety

| id | rule | severity | languages | why |
|---|---|---|---|---|
| `double-cast` | Double cast | high | ts | A double cast is a lie to the type checker. It hides a real mismatch that will show up as a runtime bug. |
| `is-literal` | `is` with a literal | high | py | `x is 1` or `x is 'a'` depends on interpreter caching. It can be true in tests and false in production. |
| `any-type` | `any` type | medium | ts | `any` spreads: everything it touches stops being checked. A wrong field name or shape compiles fine and fails at runtime. |
| `lint-suppress` | Lint or type check switched off | medium | any | Each suppression is a finding someone decided not to fix. They pile up, and the linter stops meaning anything. |
| `loose-object-type` | Shapeless object type | medium | ts, py | Bags of `Record<string, unknown>` or `dict[str, Any]` move type errors from compile time to runtime and hide the real shape from readers. |
| `ts-suppress` | Type error suppressed | medium | ts | Suppressed type errors are bugs the compiler already found. `@ts-ignore` also keeps hiding new errors on that line after the original is fixed. |
| `defensive-chaining` | Optional chaining everywhere | low | ts | Chains like `a?.b?.c?.d` silence errors on data you should know the shape of. A missing field becomes `undefined` downstream instead of an error here. |
| `loose-equality` | Loose equality | low | ts | Loose equality follows coercion rules few people remember. It hides type bugs. |
| `non-null-assertion` | Non-null assertion | low | ts | Non-null assertions skip the check the type system asked for. They are often added to quiet an error, not because the value is proven present. |
| `none-compare` | Compares to None with == | low | py | `==` can be overridden by a class and gives surprising answers. `is None` is exact and idiomatic. |
| `ts-enum` | TypeScript enum | low | ts | Enums generate objects, number enums accept any number, and they don't work with type-stripping runtimes. |
| `var-declaration` | `var` | low | ts | `var` leaks out of blocks and can be used before it's assigned, which causes subtle loop and closure bugs. |

## Tests and CI

| id | rule | severity | languages | why |
|---|---|---|---|---|
| `ci-escape-hatch` | CI failure ignored | high | any | CI is only worth having if red means red. `|| true`, `continue-on-error` and `--no-verify` make failures look like success. |
| `exit-in-test` | Exits from a test | high | ts, py (test code) | Exiting with 0 from inside a test makes the runner report success no matter what ran or failed. |
| `focused-test` | Focused test | high | ts (test code) | A committed `.only` turns a whole suite green by not running it. |
| `gate-weakened` | Check switched off in config | high | any | Loosening `strict` or skipping a CI job makes every later change easier to break, and the PR looks like a config tweak. |
| `mock-of-subject` | Mocks the code under test | high | ts, py (test code) | When a test mocks the module it's named after, it tests the mock. It will pass while the real code is broken. |
| `test-branch-in-prod` | Test-only branch in shipped code | high | ts, py (prod code) | Branches on 'am I in a test?' mean the tests exercise a path production never takes. |
| `trivial-assertion` | Assertion that can't fail | high | ts, py (test code) | `expect(true).toBe(true)` makes a test look green and covered while checking nothing. Models write these to make a failing test pass. |
| `assertions-removed` | Assertions removed | medium | any (test code) | Deleting assertions is the quickest way to make a red test green. Sometimes right, often the bug fix that wasn't. |
| `broad-raises` | Expects any error | medium | ts, py (test code) | `toThrow()` with no argument or `pytest.raises(Exception)` passes when the code fails for an unrelated reason, like a typo. |
| `no-assertion` | Test without an assertion | medium | ts, py (test code) | A test with no assertion only checks that nothing throws. It stays green when the code returns the wrong answer. |
| `skipped-test` | Skipped test | medium | ts, py (test code) | Skipped tests are deleted tests that still look like coverage. They're how a red suite gets turned green without a fix. |
| `sleep-in-test` | Fixed sleep in a test | medium | ts, py (test code) | Sleeps make tests slow and flaky at once: they guess how long something takes instead of waiting for it. |
| `test-retry` | Retries a flaky test | medium | any | Auto-retries turn real races and order bugs into green builds. The flake is still there, now invisible. |
| `wall-clock-assert` | Asserts on wall time | medium | ts, py (test code) | Real time depends on the machine and its load. A test that passes in 2 s on a laptop fails on a busy runner, and the failure says nothing about the code. |
| `assert-error-text` | Asserts on error text | low | ts, py (test code) | Messages are written for people and get reworded. A test pinned to the text fails on a copy edit and says nothing about what the code did. |
| `mock-heavy` | Mock | low | ts, py (test code) | Every mock is a place where the test checks your assumption about the other code instead of the code itself. Heavy mocking is how suites pass while production breaks. |
| `test-named-for-history` | Test named after a ticket | low | ts, py (test code) | 'fixes bug 1234' tells the next reader nothing when it fails. The name should say what must stay true. |
| `weak-assertion` | Weak assertion | low | ts, py (test code) | 'It returned something' passes for wrong answers too. These assertions inflate coverage without catching regressions. |

## Performance

| id | rule | severity | languages | why |
|---|---|---|---|---|
| `await-in-loop` | Await inside a loop (N+1) | medium | ts, py | One round trip per item makes the loop as slow as the list is long. With a database call inside, it's the classic N+1 query. |
| `json-clone` | Deep copy through JSON | medium | ts, py | The JSON round-trip is a slow, lossy deep copy that silently changes types. |
| `select-star` | Reads whole rows | medium | any | Whole-row reads move columns nobody uses, defeat covering indexes, and pull large JSON or text columns off disk on every call. They get slower as the table grows. |
| `sequential-awaits` | Awaits that could run together | medium | ts, py | Each await waits for the one before. When the second call doesn't need the first one's result, the latency adds up for nothing. |
| `spread-accumulator` | Quadratic reduce | medium | ts | `{...acc, [k]: v}` inside reduce rebuilds the whole object each iteration. Fine for 10 items, a stall for 10,000. |
| `unbounded-select` | List query with no limit | medium | ts, py, c, sql | A list read with no LIMIT returns every row that matches. It is fast in development and slows down, or runs out of memory, as the table grows. |
| `fstring-in-logger` | f-string in a log call | low | py | f-strings run even when the level is off, and they defeat log grouping because every message is unique. |
| `jsonb-hot-read` | Filters on a key in a JSON column | low | ts, py, c, sql | A large jsonb value is stored out of line. A WHERE, JOIN, ORDER BY or GROUP BY on one of its keys, or a key read from a whole table, decompresses the whole document of every row, and no plain index helps. |
| `lookup-in-loop` | Array scan inside a loop | low | ts | `.find` or `.includes` inside a loop scans the array once per item: O(n²). Unnoticeable at 50 items, a freeze at 50,000. |
| `new-url-parse` | Parses a URL to read one part | low | ts | `new URL()` allocates, parses and validates the whole string. On a hot path, repeated parsing adds up, and often the framework already gives you the parsed piece. |
| `regex-in-function` | Regex built on every call | low | ts, py | Compiling a regex costs far more than running it. Inside a function or loop, that cost repeats on every call. |
| `sync-io` | Blocking file or process call | low | ts (prod code) | Sync I/O in a server stops all concurrent work until the disk or child process returns. |
| `unbounded-fanout` | Unbounded parallel calls | low | ts, py | Unbounded fan-out exhausts connection pools, trips rate limits and can take down the service it calls. |

## Security

| id | rule | severity | languages | why |
|---|---|---|---|---|
| `client-exposed-secret` | Secret in a public env var | high | any | Public env prefixes inline the value into client JavaScript. A secret there is published. |
| `default-secret` | Secret with a fallback value | high | ts, py | If the variable is unset in production, the app quietly runs with a secret that's in the repo. |
| `eval-call` | eval | high | ts, py | If any part of the string comes from input, this is remote code execution. Even when it doesn't, it defeats static analysis and CSP. |
| `hardcoded-secret` | Secret in source | high | any | Anything committed is copied to every clone, fork and CI log, and stays in history after you delete it. |
| `invisible-char` | Invisible character | high | any | Zero-width and bidi control characters can make code read differently from how it runs (the Trojan Source attack) and break string comparisons. |
| `jwt-unverified` | Token decoded without verifying | high | ts, py | Anyone can write a JWT. Without signature verification, the claims (user id, role) are whatever the caller wants. |
| `pipe-to-shell` | Download piped to a shell | high | sh, ts, py | `curl | sh` executes remote code with no review and no integrity check; a compromised host owns the machine. |
| `secret-in-log` | Secret written to a log | high | ts, py | Credentials in logs end up in log search, vendor dashboards and support tickets, with weaker access control than the secret store. |
| `shell-injection` | Shell command from strings | high | ts, py | A filename with `;` or `$()` in it becomes a second command. Shell parsing is the bug. |
| `sql-injection` | SQL built from strings | high | ts, py | String-built SQL is the textbook injection bug. Escaping by hand misses cases; parameters don't. |
| `tls-off` | TLS verification off | high | any | Disabled TLS verification is usually added to get past a dev certificate error and then ships. |
| `unsafe-deserialize` | Unsafe deserialization | high | py | Pickle and full YAML loaders construct arbitrary objects. Loading untrusted bytes with them is code execution. |
| `cors-wildcard` | CORS open to every origin | medium | any | A wildcard origin lets any page in a user's browser read these responses. With credentials it's an account takeover path. |
| `html-injection` | Raw HTML | medium | ts, py, text | Raw HTML bypasses the framework's escaping. One unescaped field is enough to run script in your users' sessions. |
| `insecure-random` | Math.random for a secret | medium | ts, py | `Math.random` and `random` are seeded PRNGs; an attacker who sees a few outputs can predict the next. |
| `request-to-path` | Request data in a file path or URL | medium | ts, py | `../` in a path reads files outside the folder; a user-chosen URL lets them make your server call internal services (SSRF). |
| `secret-in-url` | Secret in a URL | medium | ts, py | URLs are logged everywhere: load balancers, CDNs, analytics, referrer headers. |
| `tar-extractall` | Archive extracted unchecked | medium | py | Archive entries like `../../etc/cron.d/x` escape the destination (path traversal, 'tar slip'). |
| `token-in-localstorage` | Auth token in localStorage | medium | ts | One XSS bug, or one bad npm package, can read localStorage and take the session. |
| `target-blank` | target=_blank without rel | low | ts, text | Older browsers give the opened page a handle to yours (`window.opener`) that can redirect it. |
| `unpinned-action` | CI action not pinned | low | any | Tags can be moved to new code. A compromised action runs with your CI secrets. |
| `weak-hash` | Weak hash | low | ts, py | MD5 and SHA-1 have practical collisions. Fine for cache keys, wrong for passwords, signatures or integrity checks. |

## Design

| id | rule | severity | languages | why |
|---|---|---|---|---|
| `column-without-migration` | Column added with no migration | high | sql, py, ts, c (prod code) | `CREATE TABLE IF NOT EXISTS` is skipped when the table exists, so a column added there reaches only new databases. Every database created before the change keeps the old shape and queries on the column fail, while tests that build a fresh schema stay green. |
| `compat-shim` | Compatibility shim | medium | any | Compatibility layers and legacy aliases mean every reader has to learn both paths, and the old one never gets deleted. |
| `deep-nesting` | Deep nesting | medium | ts, py | Every nested `if` or loop is another condition to keep in mind. Past three or four, readers lose track of which case they're in. |
| `duplicate-block` | Duplicated block | medium | ts, py, c (prod code) | Copy-pasted code drifts: a fix lands in one copy and not the other. Models duplicate rather than find the existing helper. |
| `feature-toggle` | Old/new switch | medium | ts, py | A toggle that keeps the old path alive doubles the states to test, and the old path rots because nobody runs it. |
| `long-function` | Long function | medium | ts, py | Long functions mix several jobs. They're hard to name, test and change without breaking a part you didn't read. |
| `many-positional-params` | Eight or more positional parameters | medium | py | With eight positional slots, a call reads as a row of bare values. Swap two of the same type and the code still runs, with the wrong numbers. |
| `pass-through` | Pass-through wrapper | medium | ts, py | A function that only forwards its arguments adds a name to learn and a hop to follow, and hides nothing. Ousterhout calls this a shallow module. |
| `unreachable-code` | Unreachable code | medium | ts, py | Code after a `return` never runs. It misleads readers and usually means a merge or edit went wrong. |
| `boolean-args` | Boolean arguments | low | ts, py | `render(user, true, false)` hides intent and makes swapping two flags a silent bug. |
| `else-after-return` | else after return | low | ts, py | When the `if` branch returns, the `else` only adds indentation. Early returns keep the main path flat. |
| `env-read` | Environment read deep in code | low | ts, py (prod code) | Scattered `process.env` reads make behavior depend on hidden globals, fail late on a typo, and can't be checked at startup. |
| `global-statement` | global | low | py | Hidden global state makes functions order-dependent and tests interfere with each other. |
| `hasattr-probe` | Probes for a shape | low | py | Feature-probing your own objects means the types don't say what they hold. It usually covers two incompatible versions of a thing. |
| `import-in-function` | Import inside a function | low | py (prod code) | A project module imported inside a function hides a dependency from the top of the file, and it usually means two modules import each other. The cycle is still there; it now fails only on the path that runs the import. |
| `junk-drawer-module` | utils / helpers module | low | ts, py | `utils.ts` grows forever because anything can go there. Names by topic (`dates.ts`, `money.py`) keep code findable and cohesive. |
| `long-file` | Long file grew | low | ts, py, c | Very long files usually hold several modules. Every addition makes the split harder. |
| `many-params` | Too many parameters | low | ts, py | Long positional parameter lists are easy to call in the wrong order and hard to extend. |
| `nested-ternary` | Nested ternary | low | ts, py | Nested conditionals in one expression hide the branches and are easy to get wrong when edited. |
| `new-dependency` | New dependency | low | any | Every dependency is code you ship, audit and upgrade forever. Models add packages for things the standard library already does. |
| `reinvented-builtin` | Long way round a builtin | low | ts, py | `.filter(...).length > 0` builds a whole array to answer yes/no; `range(len(x))` indexes by hand. The builtin is shorter and says what you mean. |
| `temporary-code` | Temporary code with no end | low | ts, py, c | Temporary code without an owner or an issue becomes permanent. Nobody remembers what it was waiting for. |

## Async

| id | rule | severity | languages | why |
|---|---|---|---|---|
| `async-foreach` | async callback in forEach | high | ts | `arr.forEach(async ...)` fires every callback and returns immediately. Rejections become unhandled and ordering is lost. |
| `async-promise-executor` | async Promise executor | high | ts | Errors thrown inside an async executor are lost; the outer promise hangs forever. |
| `blocking-in-async` | Blocking call in async code | medium | py | A blocking call inside `async def` freezes the event loop: every other request waits for this one. |
| `sleep-in-prod` | Fixed wait in shipped code | medium | ts, py (prod code) | Sleeps guess at timing. They are too short under load and pure latency the rest of the time, and they hide races instead of fixing them. |
| `timeout-zero` | setTimeout(…, 0) timing hack | low | ts (prod code) | Zero-delay timeouts paper over a race: they work until something else also defers. |

## React

| id | rule | severity | languages | why |
|---|---|---|---|---|
| `component-let` | Reassigned let in a component | medium | ts | A component runs top to bottom on every render, so a `let` there starts over each time. Values built by reassigning it in branches are hard to follow, and writes from handlers are lost on the next render. |
| `effect-fetch` | Data fetching in useEffect | medium | ts | Fetching in an effect races when props change quickly, double-fetches in Strict Mode and has no cache. |
| `effect-no-deps` | useEffect without dependencies | medium | ts | An effect with no dependency array runs after every render. It's a common source of loops and wasted work. |
| `index-as-key` | Index as React key | medium | ts | When items move or are removed, index keys make React reuse the wrong component state; random keys remount every render. |
| `derived-state-effect` | Effect that copies into state | low | ts | Setting state from an effect to mirror props or other state costs an extra render and drifts out of sync. |
| `unstable-context-value` | New object as context value | low | ts | Inline `value={{...}}` creates a fresh object each render; React sees a change and re-renders the whole subtree. |

## UI smells

| id | rule | severity | languages | why |
|---|---|---|---|---|
| `ui-hype-copy` | Sales verbs in the interface | medium | ts, c, text | 'Supercharge your workflow' tells a person nothing about what the button does. Models write it when they don't know what a screen is for. |
| `ui-pulse-badge` | Pulsing status that never changes | medium | ts, c, text | A pulsing dot or badge on a steady state (LIVE, ACTIVE, ONLINE) is fake telemetry. People stop trusting status marks that always move. |
| `ui-aurora-blob` | Glow blob | low | ts, c, text | Big blurred blobs behind content are decoration with no meaning. They also cost paint time on every frame they are visible. |
| `ui-diagonal-gradient` | Decorative gradient | low | ts, c, text | 135-degree gradients and gradient text are template defaults. They add visual noise and lower contrast without showing any state. |
| `ui-eyebrow` | Mono eyebrow label | low | ts, c, text | Mono eyebrows and numbered labels (`01 // OVERVIEW`) make containers look technical without telling the reader anything. |
| `ui-glass` | Glassmorphism | low | ts, c, text | Glass panels lower text contrast, depend on whatever happens to be behind them, and cost GPU time. They are a style, not a signal. |
| `ui-not-just` | It's not just X, it's Y | low | ts, text | This contrast pattern is one of the most recognizable tells of generated marketing copy, and it says nothing a reader can check. |
| `ui-stack-leak` | Build details in user copy | low | ts, c, text | The prompt or the stack leaks into the page: readers care about their task, not the framework or where the code was typed. |
| `ui-steady-badge` | Badge for a normal state | low | ts, c, text | Badges should mark exceptions. A permanent ACTIVE or VERIFIED pill teaches people to ignore badges, including the one that matters. |
| `ui-tasteful-default` | The tasteful-AI look | low | ts, c, text | Avoiding template purple has its own average: oatmeal backgrounds, Fraunces or Playfair, terracotta. It reads as generated just as fast. |
| `ui-template-purple` | Template purple | low | ts, c, text | Indigo and violet are the most over-represented accents in UI templates, so they read as 'generated' before anyone reads a word. |

## Hygiene

| id | rule | severity | languages | why |
|---|---|---|---|---|
| `merge-conflict` | Merge conflict marker | high | any | Conflict markers break the build in code and silently corrupt config, docs and data files. |
| `debug-print` | Debug output left in | medium | ts, py (prod code) | Debug prints leak data into logs, cost I/O on hot paths and bury real log lines. `debugger` and `breakpoint()` stop the process. |
| `unpinned-dependency` | Unpinned dependency | medium | any | `latest`, `*` and bare package names pull whatever is newest at install time, so a build can break with no change in the repo. |
| `user-path` | Machine-specific path | medium | any | Absolute home paths work on the author's laptop and nowhere else, and they leak usernames into the repo. |
| `wildcard-import` | Wildcard import | medium | py | Star imports hide where names come from, shadow builtins and break when the other module adds a name. |
| `commented-out-code` | Commented-out code | low | ts, py, c | Dead code in comments confuses readers about what runs and never gets updated with the code around it. |
| `localhost-url` | Hard-coded localhost | low | ts, py, c (prod code) | A localhost URL in production code works in development and fails everywhere else, usually silently. |
| `magic-number` | Unnamed number | low | ts, py, c (prod code) | `86400000` or `3500` means nothing at the call site. When it changes, someone has to find every copy. |

