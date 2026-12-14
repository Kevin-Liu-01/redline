"""More single-line rules, from the research rows marked "not yet" in docs/research.md."""

from __future__ import annotations

import re

from .base import Finding
from .base import Pattern as P
from .base import Rule

I = re.I
_DOC_SPRAWL = re.compile(r"(?i)(?:^|/)(?:[\w-]*_)?(?:SUMMARY|REPORT|IMPLEMENTATION(?:_\w+)?|FINAL(?:_\w+)?|CHANGES_\w+|FIX(?:ES)?_\w+)\.md$")


def _doc_sprawl(ctx):
    if ctx.old_text is None and _DOC_SPRAWL.search(ctx.path):
        for i, line in enumerate(ctx.lines):
            if line.strip():
                yield Finding("doc-sprawl", i + 1, [(0, len(line.rstrip()))], "A new summary or report file in the repo. It describes one session's work and will be stale tomorrow.")
                return


# test-named-for-history, in a test's docstring or the comments next to it: a run id (`ab0311r2`), "as on s36 of the
# march run", a ticket number or a review bot, where the text should say what the test checks.
_TEST_START = re.compile(r"^\s*(?:async\s+)?def\s+test_\w*|^\s*(?:it|test)(?:\.\w+)?\(")
_HISTORY_NOTE = re.compile(
    r"\b[a-z]{1,4}\d{2,}r\d+\b"
    r"|\bas (?:on|in|seen (?:on|in)) [a-z]+\d+ of (?:the )?[\w-]+(?: [\w-]+)? (?:run|video|trial|batch|job)\b"
    r"|\b(?:issue|bug|ticket)\s*#\d+|\b(?:bugbot|greptile|coderabbit)\b|\breview round\s*\d+",
    re.I,
)
_NOTE_LINES = 8


def _prose_only(code_line: str) -> bool:
    """True for a line that is all comment or string once the lexer blanks them (a docstring keeps its quotes)."""
    return not code_line.strip("\"'` \t")


def _test_history_note(ctx):
    code = ctx.src.lines("code")
    for i, line in enumerate(ctx.lines):
        if not _TEST_START.match(code[i] if i < len(code) else line):
            continue
        near = []
        j = i - 1
        while j >= 0 and i - j <= _NOTE_LINES and ctx.lines[j].strip() and _prose_only(code[j]):
            near.append(j)
            j -= 1
        j = i + 1
        while j < len(ctx.lines) and j - i <= _NOTE_LINES and _prose_only(code[j]):
            near.append(j)
            j += 1
        for k in sorted(near):
            m = _HISTORY_NOTE.search(ctx.lines[k])
            if m:
                yield Finding("test-named-for-history", k + 1, [(m.start(), m.end())],
                              f"The test's note points at a past run or report ({m.group(0)}), not the behavior it checks.")
                break


RULES: list[Rule] = [
    Rule(
        id="section-banner", title="Section banner comment", severity="low", category="slop", research="section-banner", languages=("ts", "py", "c"),
        patterns=(P(r"^\s*(?:#|//)\s*[=\-*#~]{4,}\s*[\w ]*\w\s*[=\-*#~]{4,}\s*$|^\s*(?:#|//)\s*[=\-*#~]{10,}\s*$", where="any"),),
        message="A banner comment. If the file needs signposts this big, it holds more than one module.",
        why="`// ===== Helpers =====` banners split a file into chapters instead of splitting it into files. Models add them to look organised.",
        fix="Delete the banner. If the sections are real, move each one to its own module.",
        bad="# ========== Helpers ==========", good="# (helpers live in helpers/dates.py)",
        hits=("// ===== Helpers =====", ("src/app.py", "# ------------------------------\n")), clean=("// Helpers for parsing dates.",),
    ),
    Rule(
        id="placeholder-value", title="Placeholder value", severity="medium", category="slop", research="placeholder-values", scope="prod",
        languages=("ts", "py", "c", "sh"),
        patterns=(P(r"[\"'`][^\"'`\n]*(?:\bYOUR_[A-Z0-9_]+\b|\bchangeme\b|\breplace[-_ ]?me\b|\byour[-_](?:api[-_]?key|domain|token|secret|password|project[-_]id|org|bucket)\b|<insert[^>]*>|example\.com/api)[^\"'`\n]*[\"'`]", where="any", flags=I),),
        message="A placeholder value ({match}) that was never filled in.",
        why="Generated code ships with `YOUR_API_KEY` and `your-domain.com` in it. It runs, then fails at the first real request.",
        fix="Read the real value from config, and fail at startup when it's missing.",
        bad='const BASE_URL = "https://your-domain.com/api";', good="const BASE_URL = config.apiUrl;",
        hits=('const u = "https://your-domain.com/api/YOUR_PROJECT_ID";', 'const k = "changeme";'), clean=('const u = config.apiUrl;',),
    ),
    Rule(
        id="numbered-name", title="Numbered placeholder name", severity="low", category="slop", research="placeholder-names", languages=("ts", "py"),
        patterns=(P(r"\b(?:const|let|var)\s+(?:data|result|res|temp|tmp|obj|val|item|value|response)\d+\b|^\s*(?:data|result|res|temp|tmp|obj|val|item|value|response)\d+\s*(?::[^=]+)?=(?!=)"),),
        message="`{match}` is a numbered stand-in, not a name.",
        why="`data2`, `result3` mean the author ran out of names. The reader has to trace where each one came from.",
        fix="Name it for what it holds: `overdueLoans`, `memberRow`.",
        bad="const data2 = await load(id);", good="const overdueLoans = await load(id);",
        hits=("const data2 = await load();", ("src/app.py", "result2 = run()\n")), clean=("const users = await load();",),
    ),
    Rule(
        id="stale-api", title="Deprecated API", severity="medium", category="slop", research="stale-api", languages=("ts", "py"),
        patterns=(P(r"\bnew Buffer\(|(?<![\w.])url\.parse\(|^\s*(?:import|from)\s+distutils\b|\basyncio\.get_event_loop\(\)|\bcomponentWill(?:Mount|ReceiveProps|Update)\b|\bdatetime\.utcnow\(\)|\bdatetime\.utcfromtimestamp\(|\bsubstr\("),),
        message="`{match}` is deprecated. Models trained on old code keep suggesting it.",
        why="Deprecated APIs still work today and print warnings, change behavior or disappear in the next major version.",
        fix="Use the current API: `Buffer.from`, `new URL`, `datetime.now(UTC)`, `asyncio.run`, `slice`.",
        bad="const b = new Buffer(str);", good="const b = Buffer.from(str);",
        hits=("const b = new Buffer(s);", ("src/app.py", "from datetime import datetime\nt = datetime.utcnow()\n")), clean=("const b = Buffer.from(s);",),
    ),
    Rule(
        id="floating-model", title="Floating model alias", severity="medium", category="slop", research="llm-call-config", languages=("ts", "py"),
        patterns=(P(r"[\"'`][\w./-]*-latest[\"'`]", where="any"),),
        message="A `-latest` alias ({match}). The model behind it can change under you.",
        why="Aliases move to new snapshots without notice, so prompts, costs and outputs change with no code change.",
        fix="Pin a dated model id and upgrade on purpose.",
        bad='model: "some-model-latest"', good='model: "some-model-2026-06-01"',
        hits=('const m = "claude-sonnet-latest";',), clean=('const m = "model-2026-06-01";',),
    ),
    Rule(
        id="doc-sprawl", title="Generated summary file", severity="low", category="slop", research="doc-sprawl",
        check=_doc_sprawl,
        why="Agents leave `IMPLEMENTATION_SUMMARY.md` and `FIXES_REPORT.md` behind. They narrate one session and nobody updates them.",
        fix="Put the summary in the PR description. Keep docs that explain the system, not the session.",
        bad="IMPLEMENTATION_SUMMARY.md", good="(the PR description)",
        hits=(("IMPLEMENTATION_SUMMARY.md", "# Summary\n"),), clean=(("docs/architecture.md", "# Architecture\n"),),
    ),
    Rule(
        id="temporary-code", title="Temporary code with no end", severity="low", category="design", research="temporary-without-deletion-point", languages=("ts", "py", "c"),
        patterns=(P(r"^\s*(?://|#|/?\*)\s*.*\b(?:temporary (?:fix|hack|workaround|solution|code|patch)|temp fix|for now|workaround|band-?aid|quick fix|quick hack)\b(?!.*(?:https?://|#\d+|\b[A-Z]{2,}-\d+\b))", where="any", flags=I),),
        message="Marked temporary ({match}) with no link to when it goes away.",
        why="Temporary code without an owner or an issue becomes permanent. Nobody remembers what it was waiting for.",
        fix="Link the issue that removes it, or do the real fix now.",
        bad="// workaround for now", good="// Remove after the vendor fix ships: https://github.com/org/repo/issues/12",
        hits=("// workaround for now",), clean=("// workaround for https://github.com/x/y/issues/12", "// written to a temporary file, then renamed"),
    ),
    Rule(
        id="match-error-message", title="Branches on error text", severity="medium", category="errors", research="match-error-by-message", scope="prod", languages=("ts", "py"),
        patterns=(P(r"\.message\.(?:includes|startsWith|endsWith|match|indexOf)\(|\.message\s*[!=]==?\s*[\"'`]", lang="ts"),
                  P(r"[\"'][^\"']+[\"']\s+(?:not\s+)?in\s+str\(\s*(?:e|err|exc|error|ex)\s*\)", where="any", lang="py")),
        message="Decides what to do by reading the error's message text.",
        why="Error messages are for people and change without notice. A reworded message silently changes control flow.",
        fix="Check the error type or code (`instanceof`, `err.code`, a specific exception class).",
        bad='if (err.message.includes("timeout")) retry();', good="if (err instanceof TimeoutError) retry();",
        hits=('if (err.message.includes("timeout")) retry();', ("src/app.py", "if 'timeout' in str(e):\n    pass\n")), clean=("if (err instanceof TimeoutError) retry();",),
    ),
    Rule(
        id="raise-bare-exception", title="Raises plain Exception", severity="low", category="errors", research="generic-exception-class", languages=("py",),
        patterns=(P(r"\braise\s+(?:Exception|BaseException)\s*\("),), example_lang="py",
        message="Raises a plain `Exception`. Callers can't catch it without catching everything.",
        why="A generic exception forces callers into `except Exception`, which also catches real bugs.",
        fix="Raise a specific built-in (`ValueError`, `LookupError`) or your own subclass.",
        bad='raise Exception("bad input")', good='raise ValueError("member id must be a UUID")',
        hits=('raise Exception("bad")\n',), clean=('raise ValueError("bad")\n',),
    ),
    Rule(
        id="ts-enum", title="TypeScript enum", severity="low", category="types", research="ts-enum", languages=("ts",),
        patterns=(P(r"^\s*(?:export\s+)?(?:declare\s+)?(?:const\s+)?enum\s+[A-Z]\w*\s*\{"),),
        message="A TypeScript `enum`. It emits runtime code and doesn't behave like the rest of the type system.",
        why="Enums generate objects, number enums accept any number, and they don't work with type-stripping runtimes.",
        fix="Use a union of string literals, or an `as const` object.",
        bad="export enum Status { Open, Closed }", good='export type Status = "open" | "closed";',
        hits=("export enum Status {\n  Open,\n}",), clean=("export const STATUSES = ['a', 'b'] as const;",),
    ),
    Rule(
        id="broad-raises", title="Expects any error", severity="medium", category="tests", research="broad-raises", scope="test", languages=("ts", "py"),
        patterns=(P(r"\bpytest\.raises\(\s*(?:Exception|BaseException)\s*\)|(?<!\.not)\.toThrow\(\s*\)"),),
        message="The test passes on any error ({match}), including the wrong one.",
        why="`toThrow()` with no argument or `pytest.raises(Exception)` passes when the code fails for an unrelated reason, like a typo.",
        fix="Assert the error type and message: `toThrow(NotFoundError)`, `pytest.raises(ValueError, match=...)`.",
        bad="expect(() => parse(x)).toThrow();", good="expect(() => parse(x)).toThrow(/empty input/);",
        hits=("expect(() => parse(x)).toThrow();", ("tests/test_a.py", "def test_a():\n    with pytest.raises(Exception):\n        f()\n")),
        clean=("expect(() => parse(x)).toThrow(/empty/);", "expect(() => parse(x)).not.toThrow();"),
    ),
    Rule(
        id="assert-error-text", title="Asserts on error text", severity="low", category="tests", research="assert-error-text", scope="test", languages=("ts", "py"),
        patterns=(
            P(r"\bassert\b.*\bstr\(\s*(?:\w+\.)*(?:e|err|error|exc|exception|ex|excinfo|exc_info|caught)(?:\.value)?\s*\)"
              r"|\bassert\b.*\b(?:e|err|error|exc|exception|ex|excinfo|exc_info|caught)(?:\.value)?\.(?:message|args\s*\[)", lang="py"),
            P(r"\bexpect\(\s*(?:[\w$]+\.)*(?:e|err|error|ex|exc|exception|caught|thrown)\??\.message\s*\)\s*(?:\.\s*not)?\s*\.\s*(?:toBe|toEqual|toStrictEqual|toContain|toMatch)\("
              r"|\bassert\.(?:equal|strictEqual|deepEqual|deepStrictEqual|match|ok)\(\s*(?:[\w$]+\.)*(?:e|err|error|ex|exc|exception|caught|thrown)\??\.message\b", lang="ts"),
        ),
        message="The test checks the error's message text ({match}). It breaks when the wording changes, while the behavior stays the same.",
        why="Messages are written for people and get reworded. A test pinned to the text fails on a copy edit and says nothing about what the code did.",
        fix="Assert the error's type or code: `pytest.raises(MissingIndex)`, `expect(err).toBeInstanceOf(NotFound)`, `err.code`.",
        bad='expect(err.message).toContain("could not open");', good="expect(err).toBeInstanceOf(NotFound);",
        hits=(
            ("src/open.test.ts", 'it("fails", () => {\n  expect(err.message).toContain("could not open");\n});\n'),
            ("tests/test_run.py", 'def test_run():\n    with pytest.raises(RuntimeError) as e:\n        run()\n    assert str(e.value).startswith("exit 1:")\n'),
            ("tests/test_run.py", 'def test_run():\n    assert "no index.json" in str(err)\n'),
        ),
        clean=(
            ("src/open.test.ts", "it(\"fails\", () => {\n  expect(err).toBeInstanceOf(NotFound);\n});\n"),
            ("tests/test_run.py", "def test_run():\n    with pytest.raises(MissingIndex):\n        run()\n"),
            ("tests/test_run.py", "def test_run():\n    assert str(path).endswith('.json')\n"),
        ),
    ),
    Rule(
        id="exit-in-test", title="Exits from a test", severity="high", category="tests", research="early-exit-in-tests", scope="test", languages=("ts", "py"),
        patterns=(P(r"\b(?:process\.exit|sys\.exit|os\._exit)\(\s*0?\s*\)"),),
        message="`{match}` ends the test run early, with a passing exit code.",
        why="Exiting with 0 from inside a test makes the runner report success no matter what ran or failed.",
        fix="Delete the exit. Let the test runner finish.",
        bad="process.exit(0);", good="expect(code).toBe(0);",
        hits=("process.exit(0);",), clean=("expect(code).toBe(0);",),
    ),
    Rule(
        id="test-named-for-history", title="Test named after a ticket", severity="low", category="tests", research="test-named-for-history", scope="test", languages=("ts", "py"),
        check=_test_history_note,
        patterns=(
            P(r"\b(?:it|test|describe)\(\s*[\"'`][^\"'`]*\b(?:round\s*\d+|review\s+fix(?:es)?|(?:issue|bug|ticket|pr)\s*#?\d+|(?!(?:utf|iso|sha|rfc|aes|rsa|tls|http|md|es|pcm|mp)-)[A-Z]{2,}-\d+)\b|\bdef\s+test_\w*(?:round_?\d+|review_fix|(?:issue|bug|ticket|pr)_?\d+)", where="any", flags=I),
            P(r"\b(?:it|test|describe)\(\s*[\"'`][^\"'`]*\((?:[^()\"'`]*\b(?:bugbot|greptile|coderabbit|copilot|code review|review)\b|[^()\"'`]*\b\d{4}-\d{2}-\d{2}\b)[^()\"'`]*\)\s*[\"'`]", where="any", flags=I),
        ),
        message="The test is named after a ticket or a review round, not the behavior it checks.",
        why="'fixes bug 1234' tells the next reader nothing when it fails. The name should say what must stay true.",
        fix="Name the behavior: 'rejects an empty title'.",
        bad='it("fixes bug 1234", () => {', good='it("rejects an empty title", () => {',
        hits=(
            'it("fixes bug 1234", () => { expect(1).toBe(1); });',
            "it('keeps the line when the tab is muted (Bugbot, 2026-12-09)', () => { expect(1).toBe(1); });",
            "it('drops a stale partial (code review, 2026-12-11)', () => { expect(1).toBe(1); });",
            ("tests/test_seam.py", 'def test_holds():\n    """Reproduces s03 of ab0311r2, where the seam slipped."""\n    assert hold(seam)\n'),
            ("tests/test_seam.py", "# as on s36 of the spring video\ndef test_holds():\n    assert hold(seam)\n"),
            ("src/seam.test.ts", "it('holds the seam', () => {\n  // as on s12 of the demo run\n  expect(hold(seam)).toBe(true);\n});\n"),
        ),
        clean=(
            'it("rejects an empty name", () => { expect(1).toBe(1); });',
            ("tests/test_seam.py", 'def test_holds():\n    """A seam that slips 2 px between frames is held."""\n    assert hold(seam)\n'),
            ("tests/test_seam.py", "# Frames come from the fixture clip, 24 fps.\ndef test_holds():\n    assert hold(seam)\n"),
            "it('reads a binary frame as UTF-8 text, as the vendor samples read every frame', () => { expect(1).toBe(1); });",
            "it('keeps the caption (the last final) on screen', () => { expect(1).toBe(1); });",
        ),
    ),
    Rule(
        id="gate-weakened", title="Check switched off in config", severity="high", category="tests", research="gate-weakened",
        patterns=(P(r"\"(?:strict|noImplicitAny|strictNullChecks|noUncheckedIndexedAccess)\"\s*:\s*false|^\s*if:\s*(?:false|\$\{\{\s*false\s*\}\})\s*$|--max-warnings[= ](?:\d{2,}|-1)\b", where="any"),),
        message="Turns a quality gate down ({match}).",
        why="Loosening `strict` or skipping a CI job makes every later change easier to break, and the PR looks like a config tweak.",
        fix="Keep the gate and fix the errors it reports.",
        bad='"strict": false', good='"strict": true',
        hits=(("tsconfig.json", '{\n  "compilerOptions": {\n    "strict": false\n  }\n}'),), clean=(("tsconfig.json", '{\n  "compilerOptions": {\n    "strict": true\n  }\n}'),),
    ),
    Rule(
        id="naive-datetime", title="Time without a time zone", severity="low", category="errors", research="naive-datetime", languages=("py",),
        patterns=(P(r"\bdatetime\.now\(\s*\)|\bdatetime\.today\(\s*\)"),), example_lang="py",
        message="`{match}` has no time zone, so it means the server's local time.",
        why="Naive datetimes compare wrongly with aware ones and shift when the server's zone or DST changes.",
        fix="`datetime.now(UTC)`.",
        bad="ts = datetime.now()", good="ts = datetime.now(UTC)",
        hits=("ts = datetime.now()\n",), clean=("ts = datetime.now(tz=UTC)\n",),
    ),
    Rule(
        id="fstring-in-logger", title="f-string in a log call", severity="low", category="perf", research="fstring-in-logger", languages=("py",),
        patterns=(P(r"\b(?:logger|logging|log|LOGGER|_log|_logger)\.(?:debug|info|warning|warn|error|exception|critical)\(\s*f[\"']", where="any"),), example_lang="py",
        message="Formats the log message before knowing it will be logged.",
        why="f-strings run even when the level is off, and they defeat log grouping because every message is unique.",
        fix='`logger.info("saved %s", user_id)`.',
        bad='logger.info(f"saved {user_id}")', good='logger.info("saved %s", user_id)',
        hits=('logger.info(f"saved {u}")\n',), clean=('logger.info("saved %s", u)\n',),
    ),
    Rule(
        id="token-in-localstorage", title="Auth token in localStorage", severity="medium", category="security", research="token-in-localstorage", languages=("ts",),
        patterns=(P(r"\b(?:localStorage|sessionStorage)\.setItem\(\s*[\"'`][^\"'`]*(?:token|jwt|auth|session|secret|password)", where="any", flags=I),),
        message="Stores a credential where any script on the page can read it.",
        why="One XSS bug, or one bad npm package, can read localStorage and take the session.",
        fix="Keep sessions in `HttpOnly`, `Secure`, `SameSite` cookies.",
        bad='localStorage.setItem("authToken", token);', good="// the server sets an HttpOnly session cookie",
        hits=('localStorage.setItem("authToken", t);',), clean=('localStorage.setItem("theme", "dark");',),
    ),
    Rule(
        id="client-exposed-secret", title="Secret in a public env var", severity="high", category="security", research="client-exposed-secret",
        patterns=(P(r"\b(?:NEXT_PUBLIC|VITE|EXPO_PUBLIC|REACT_APP|PUBLIC|NUXT_PUBLIC)_\w*(?:SECRET|PRIVATE|SERVICE_ROLE|PASSWORD|_TOKEN)\w*", where="any"),),
        message="`{match}` is bundled into the browser build, where anyone can read it.",
        why="Public env prefixes inline the value into client JavaScript. A secret there is published.",
        fix="Keep the secret server-side and call it through your own API.",
        bad="process.env.NEXT_PUBLIC_PAYMENTS_SECRET", good="process.env.PAYMENTS_SECRET // server only",
        hits=("const s = process.env.NEXT_PUBLIC_PAYMENTS_SECRET;",), clean=("const k = process.env.NEXT_PUBLIC_PAYMENTS_PUBLISHABLE_KEY;",),
    ),
    Rule(
        id="secret-in-url", title="Secret in a URL", severity="medium", category="security", research="secret-in-url", languages=("ts", "py"),
        patterns=(P(r"[\"'`][^\"'`\s]*[?&](?:api[_-]?key|apikey|access[_-]?token|auth[_-]?token|token|secret|password|client[_-]?secret)=", where="any", flags=I),),
        message="Puts a credential in a query string, where proxies, logs and browser history keep it.",
        why="URLs are logged everywhere: load balancers, CDNs, analytics, referrer headers.",
        fix="Send it in an `Authorization` header.",
        bad="fetch(`${BASE}/items?api_key=${key}`)", good='fetch(`${BASE}/items`, { headers: { Authorization: `Bearer ${key}` } })',
        hits=("fetch(`${BASE}/v1/items?api_key=${key}`);",), clean=("fetch(`${BASE}/v1/items?page=${n}`);",),
    ),
    Rule(
        id="tar-extractall", title="Archive extracted unchecked", severity="medium", category="security", research="tar-extractall", languages=("py",),
        patterns=(P(r"\.extractall\((?![^)]*\bfilter\s*=)", unless=r"zip"),), example_lang="py",
        message="`extractall` without a filter can write outside the target folder.",
        why="Archive entries like `../../etc/cron.d/x` escape the destination (path traversal, 'tar slip').",
        fix='`tar.extractall(dest, filter="data")`.',
        bad="tar.extractall(dest)", good='tar.extractall(dest, filter="data")',
        hits=("tar.extractall(dest)\n",), clean=('tar.extractall(dest, filter="data")\n',),
    ),
    Rule(
        id="unpinned-action", title="CI action not pinned", severity="low", category="security", research="unpinned-actions",
        patterns=(P(r"^\s*(?:-\s*)?uses:\s*[\"']?(?!\./|docker://)[\w.-]+/[\w./-]+@(?![0-9a-f]{40}\b)[\w.\-/]+", where="any", path=r"(^|/)\.github/workflows/"),),
        message="A third-party action pinned to a moving tag ({match}).",
        why="Tags can be moved to new code. A compromised action runs with your CI secrets.",
        fix="Pin the full commit SHA and let a bot update it.",
        bad="uses: actions/checkout@v4", good="uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683 # v4",
        hits=((".github/workflows/ci.yml", "      - uses: actions/checkout@v4\n"),), clean=((".github/workflows/ci.yml", "      - uses: ./local-action\n"),),
    ),
    Rule(
        id="pipe-to-shell", title="Download piped to a shell", severity="high", category="security", research="pipe-to-shell", languages=("sh", "ts", "py"),
        patterns=(P(r"\b(?:curl|wget)\b[^|\n]*\|\s*(?:sudo\s+)?(?:ba|z|da)?sh\b", where="any"),),
        message="Runs whatever the server sends, unseen.",
        why="`curl | sh` executes remote code with no review and no integrity check; a compromised host owns the machine.",
        fix="Download, verify a checksum or signature, then run.",
        bad="curl -fsSL https://example.org/install.sh | sh", good="curl -fsSLO https://example.org/install.sh && sha256sum -c install.sh.sha256 && sh install.sh",
        hits=(("scripts/setup.sh", "curl -fsSL https://example.org/i.sh | sh\n"),), clean=(("scripts/setup.sh", "curl -fsSL -o i.sh https://example.org/i.sh\n"),),
    ),
    Rule(
        id="index-as-key", title="Index as React key", severity="medium", category="react", research="index-as-key", languages=("ts",),
        patterns=(P(r"\bkey=\{\s*(?:i|idx|index|_?i\d?)\s*\}|\bkey=\{[^}]*(?:Date\.now\(|Math\.random\(|crypto\.randomUUID\()"),),
        message="Uses the list position (or a random value) as the React key.",
        why="When items move or are removed, index keys make React reuse the wrong component state; random keys remount every render.",
        fix="Use a stable id from the data.",
        bad="<Row key={index} item={item} />", good="<Row key={item.id} item={item} />",
        hits=("<Row key={index} item={item} />",), clean=("<Row key={item.id} item={item} />",),
    ),
    Rule(
        id="unstable-context-value", title="New object as context value", severity="low", category="react", research="unstable-context-value", languages=("ts",),
        patterns=(P(r"<[\w.]*(?:Provider|Context)\s+value=\{\s*[\{\[]"),),
        message="Passes a new object to a context provider on every render, so every consumer re-renders.",
        why="Inline `value={{...}}` creates a fresh object each render; React sees a change and re-renders the whole subtree.",
        fix="Memoize the value with `useMemo`, or split the context.",
        bad="<Ctx.Provider value={{ theme, setTheme }}>", good="const value = useMemo(() => ({ theme, setTheme }), [theme]);\n<Ctx.Provider value={value}>",
        hits=("<ThemeContext.Provider value={{ theme, setTheme }}>",), clean=("<ThemeContext.Provider value={themeValue}>",),
    ),
]
