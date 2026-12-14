"""Rules that match a pattern on one line, in code, comments or strings.

Each rule reads like a reviewer's comment: `message` is what shows inline, `why` and `fix` explain it,
and `bad`/`good` show the change. `hits` and `clean` are the rule's own tests.
"""

from __future__ import annotations

import math
import re
from collections import Counter

from .base import Pattern as P
from .base import FileContext, Finding, Rule, finding_at

I = re.I
SCRIPT_PATHS = r"(^|/)(scripts?|bin|tools|cli)/|(^|/)(cli|__main__|manage|setup|conftest)\.py$|(^|/)cli\.[cm]?[jt]sx?$|\.config\.[cm]?[jt]s$|(^|/)config/"

_JUNK = re.compile(r"(^|/)(utils?|helpers?|misc|common|stuff)\.(?:[cm]?[jt]sx?|py)$")


def _junk_drawer(ctx):
    """Flags a new grab-bag module once, on its first line of code."""
    if ctx.old_text is not None or not _JUNK.search(ctx.path):
        return
    for i, line in enumerate(ctx.lines):
        if line.strip():
            yield Finding("junk-drawer-module", i + 1, [(len(line) - len(line.lstrip()), len(line.rstrip()))],
                          "A new grab-bag module. Code here has no home, so nobody can find it.")
            return


_CHANGELOG_MESSAGE = "This comment narrates the edit ({match}). Git already records what changed; the comment will be wrong after the next edit."
_CHANGELOG_OPENER = re.compile(
    r"^(\s*(?://+|#+|--|/?\*+)\s*)((?:added|updated|changed|modified|fixed|removed|replaced|refactored|moved|renamed)\b|new:|(?:fix|change|update)\s+for\b)", re.I
)
_COMMENT_BODY = re.compile(r"^\s*(?://+|#+|--|/?\*+)\s*(.*?)\s*$")


def _continues_sentence(prev: str) -> bool:
    """True when the comment line above ends mid-sentence, so this line's first word is not a sentence start."""
    m = _COMMENT_BODY.match(prev)
    body = m.group(1) if m else ""
    return bool(body) and body[-1] not in ".:;!?" and not body.endswith("*/")


def _changelog_opener(ctx):
    """Flags a comment that opens with an edit verb (`// Added retry`). A lowercase verb at the start of a wrapped
    comment line continues the sentence above (`a limit that another write\n * changed meanwhile`) and stays clean."""
    lines = ctx.src.lines("comment")
    for i, line in enumerate(lines):
        m = _CHANGELOG_OPENER.match(line)
        if not m:
            continue
        word = m.group(2)
        if word[0].islower() and i > 0 and _continues_sentence(lines[i - 1]):
            continue
        start = m.start(2)
        matched = ctx.lines[i][start:m.end(2)] if i < len(ctx.lines) else word
        yield Finding("changelog-comment", i + 1, [(start, m.end(2))], _CHANGELOG_MESSAGE.replace("{match}", matched))


# A digest used as a name, not a check: a git blob id (`blob <size>\\0` header), a key over serialized data, a value
# assigned to an id or key, or a digest cut short. Any word of a secret on the line keeps the flag.
_HASH_AS_ID = (
    r"^(?!.*(?i:password|passwd|secret|token|sign|hmac|auth|salt|nonce|otp|credential|api_?key))"
    r".*(?:[\"'`]blob\s|JSON\.stringify\(|json\.dumps\("
    r"|(?:\b|_)(?:id|ids|key|keys|etag|fingerprint|dedupe?|cache_?key)\s*[:=]|[a-z](?:Id|Key|Etag|Fingerprint)\s*[:=]"
    r"|hexdigest\(\)\s*\[\s*:|digest\(\s*[\"']hex[\"']\s*\)\.slice\(\s*0\s*,)"
)


# A suppression that names the rule it turns off and gives its reason in the same comment, as in
# `noqa: BLE001 - the boundary reports it` or `eslint-disable-next-line no-console -- the CLI prints it`.
_SUPPRESS_WITH_REASON = (
    r"(?i)(?:noqa|eslint-disable(?:-next-line|-line)?|oxlint-disable(?:-next-line|-line)?|biome-ignore(?:-all)?|pylint:\s*disable|type:\s*ignore|pyright:\s*ignore)"
    r"\s*[:=]?\s*\[?[\w/@.,-]+\]?\s*(?:--|-|:|;|#)\s*[a-z][\w'`-]*\s+[\w'`-]+"
)


# versioned-name ------------------------------------------------------------------------------
_VERSIONED_MESSAGE = "`{match}` names a version, not a meaning. The old one is still around, or soon nobody will know which is which."
_SUFFIXED = re.compile(r"(?<![\w$])([a-z][\w$]*?)(New|_new|Old|_old|Final|_final)(?![\w$])")
_IDENTIFIER = re.compile(r"(?<![\w$])[A-Za-z_$][\w$]*")
# A verb or keyword before the suffix makes the suffix its object (`isNew`, `onFinal`), not a version.
_OPPOSITE = {"New": "Old", "Old": "New", "_new": "_old", "_old": "_new"}
_NOT_A_TWIN = {"is", "has", "was", "add", "create", "make", "show", "render", "open", "on", "handle", "set", "get", "use", "emit", "if", "in", "not", "and", "or"}


def _versioned_twin(ctx: FileContext):
    """`parseDataNew` beside `parseData`. New, Old and Final are also plain words (a speech-to-text final, the
    new speakers, nothing new), so the suffix counts as a version only when the unsuffixed name is in the file.
    A name whose opposite is also there (`readOld` and `readNew`) names the two sides of a change, not versions."""
    code = ctx.src.lines("code")
    names = set(_IDENTIFIER.findall(ctx.src.code)) - _NOT_A_TWIN
    for idx, line in enumerate(code):
        for m in _SUFFIXED.finditer(line):
            opposite = _OPPOSITE.get(m.group(2))
            if m.group(1) in names and not (opposite and m.group(1) + opposite in names):
                raw = ctx.lines[idx] if idx < len(ctx.lines) else line
                yield Finding("versioned-name", idx + 1, [(m.start(), m.end())], _VERSIONED_MESSAGE.replace("{match}", raw[m.start():m.end()]))


# test-retry ----------------------------------------------------------------------------------
_TEST_RUNNER_PATHS = (
    r"(^|/)(?:playwright|vitest|jest|cypress|karma|wdio)\.config\.[cm]?[jt]s$|(^|/)\.mocharc|(^|/)(?:pytest|tox)\.ini$|(^|/)setup\.cfg$"
    r"|(^|/)(?:__tests__|tests?|spec|e2e)/|\.(?:test|spec|e2e)\.[cm]?[jt]sx?$|(^|/)(?:conftest|test_[^/]*)\.py$"
)


_WEAK_HASH = re.compile(r"createHash\(\s*[\"'](?:md5|sha1)[\"']\s*\)|\bhashlib\.(?:md5|sha1)\(")
_SECRET_WORD = re.compile(r"password|passwd|secret|token|sign|hmac|auth|salt|nonce|otp|credential|api_?key", re.I)
# Fields that carry an MD5 by protocol: SQS's MD5OfMessageBody, the Content-MD5 header, an ETag.
_PROTOCOL_CHECKSUM = re.compile(r"MD5OfMessage|Content-?MD5|\betag\b", re.I)
_HASH_WINDOW = 2
_HASH_AS_ID_RX = re.compile(_HASH_AS_ID)


def _weak_hash(ctx: FileContext):
    """MD5 or SHA-1 where a security use is possible. A digest used as a name (`_HASH_AS_ID`), or a checksum a
    protocol asks for within two lines, is skipped; a secret word on the line keeps the flag."""
    if ctx.lang not in ("ts", "py"):
        return
    for idx, raw in enumerate(ctx.lines):
        m = _WEAK_HASH.search(raw)
        if not m or _HASH_AS_ID_RX.search(raw):
            continue
        near = "\n".join(ctx.lines[max(0, idx - _HASH_WINDOW): idx + _HASH_WINDOW + 1])
        if _PROTOCOL_CHECKSUM.search(near) and not _SECRET_WORD.search(raw):
            continue
        yield Finding("weak-hash", idx + 1, [(m.start(), m.end())], f"`{m.group(0).rstrip('(')}` is broken for security use.")


# html-injection: one plain literal with nothing pasted in (`insertAdjacentHTML('beforeend', '<li></li>')`) carries no input.
_HTML_LITERAL = r"""(?:"[^"]*"|'[^']*'|`[^`$]*`)"""
_FIXED_HTML = (
    rf"(?:\.(?:inner|outer)HTML\s*=\s*|\binsertAdjacentHTML\(\s*{_HTML_LITERAL}\s*,\s*|\bdocument\.write\(\s*)"
    rf"{_HTML_LITERAL}\s*\)?\s*;?\s*(?://.*)?$"
)


# hardcoded-secret ----------------------------------------------------------------------------
_SECRET_MESSAGE = "Looks like a real credential in source."
_NAMED_SECRET = re.compile(
    r"\b(?:password|passwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret)\b[\"']?\s*[:=]\s*[\"']([^\"'\s]{8,})[\"']", re.I
)
_SECRET_EXCUSE = re.compile(r"process\.env|os\.environ|getenv|example|changeme|placeholder|dummy|xxxx|<[^>]+>|\$\{|your[_-]", re.I)
# A test fixture's stand-in says so (`fake-client-secret`), or is too regular to be a real key (`access-abc123def456`).
_PLACEHOLDER = re.compile(r"fake|test|dummy|mock|stub|sample|placeholder", re.I)
_TOKEN_RUN = re.compile(r"[A-Za-z0-9+/=]{16,}")
_MIN_TOKEN_BITS = 3.3


def _looks_random(value: str) -> bool:
    """True when the value holds a 16+ character run of letters and digits with key-like entropy."""
    for run in _TOKEN_RUN.findall(value):
        if not (any(c.isdigit() for c in run) and any(c.isalpha() for c in run)):
            continue
        n = len(run)
        bits = -sum(k / n * math.log2(k / n) for k in Counter(run).values())
        if bits >= _MIN_TOKEN_BITS:
            return True
    return False


def _named_secret(ctx: FileContext):
    """A credential-named field set to a literal. In test files the value must also look like a real key: fixtures
    are full of `fake-client-secret` and `ticket-secret-for-tests`. Provider formats (`sk-`, `ghp_`) flag everywhere."""
    for idx, raw in enumerate(ctx.lines):
        if _SECRET_EXCUSE.search(raw):
            continue
        for m in _NAMED_SECRET.finditer(raw):
            value = m.group(1)
            if ctx.is_test and (_PLACEHOLDER.search(value) or not _looks_random(value)):
                continue
            yield Finding("hardcoded-secret", idx + 1, [(m.start(), m.end())], _SECRET_MESSAGE)
            break


# silent-default ------------------------------------------------------------------------------
_TS_FALLBACK = re.compile(r"\?\?\s*(?:\[\s*\]|\{\s*\}|\"\"|''|``)(?![\w.])")
_PY_FALLBACK = re.compile(r"\.get\([^()]*,\s*(?:\"\"|''|\[\s*\]|\{\s*\})\s*\)")
_ZOD_CATCH = re.compile(r"\.catch\(\s*(?!\(|async\b|function\b)[^()]*\)")
_ZOD_SCHEMA = re.compile(r"\bz\.\w+\(")
_TS_LEFT_NAME = re.compile(r"([\w$]+)\s*\??\s*$")
_MULTIMAP_READ = re.compile(r"\.get\([^()]*\)\s*$")
_ERROR_LINE = re.compile(r"\bthrow\b|\bnew\s+\w*Error\(|\b(?:logger|log|console)\.\w+\(")
_SILENT_MESSAGE = "Falls back to an empty value ({match}). If the data is missing by mistake, this hides it."


def _in_template_hole(raw: str, at: int) -> bool:
    """True when offset `at` sits inside a `${...}` of a template literal on this line."""
    hole = raw.rfind("${", 0, at)
    return hole >= 0 and raw.find("}", hole, at) < 0


def _optional_in_file(ctx: FileContext, name: str) -> bool:
    """True when this file declares `name` optional: `name?:` or `name: T | undefined`."""
    return re.search(rf"\b{re.escape(name)}\?\s*:|\b{re.escape(name)}\s*:[^;\n=]*\|\s*undefined\b", ctx.text) is not None


def _silent_default(ctx: FileContext):
    """An empty fallback where the data should be there. A fallback in an error message, a multimap read
    (`map.get(k) ?? []`), a field the file declares optional, and a counter's `.get(k, 0)` are expected."""
    code = ctx.src.lines("code")
    for idx, line in enumerate(code):
        raw = ctx.lines[idx] if idx < len(ctx.lines) else line
        if ctx.lang == "ts":
            for m in _TS_FALLBACK.finditer(line):
                left = line[: m.start()]
                name = _TS_LEFT_NAME.search(left)
                multimap = _MULTIMAP_READ.search(left) is not None and m.group(0).replace(" ", "").endswith("[]")
                if (_in_template_hole(raw, m.start()) or _ERROR_LINE.search(raw) or multimap
                        or (name and _optional_in_file(ctx, name.group(1)))):
                    continue
                yield Finding("silent-default", idx + 1, [(m.start(), m.end())], _SILENT_MESSAGE.replace("{match}", raw[m.start():m.end()]))
                break
            m = _ZOD_CATCH.search(line)
            if m and _ZOD_SCHEMA.search(line):
                yield Finding("silent-default", idx + 1, [(m.start(), m.end())],
                              f"`{raw[m.start():m.end()]}` replaces data that fails the schema with a default. Bad input passes as good.")
        elif ctx.lang == "py":
            m = _PY_FALLBACK.search(line)
            if m:
                yield Finding("silent-default", idx + 1, [(m.start(), m.end())], _SILENT_MESSAGE.replace("{match}", raw[m.start():m.end()]))


# debug-print ---------------------------------------------------------------------------------
_PY_PRINT = re.compile(r"^\s*print\(")
_TO_STDERR = re.compile(r"\bfile\s*=\s*sys\.stderr\b")
PY_COMMAND = re.compile(r"""^if\s+__name__\s*==\s*["']__main__["']\s*:|\bargparse\b|\bimport\s+(?:click|typer)\b""", re.M)


def _py_print(ctx: FileContext):
    """A `print` in a library module. A command module (a `__main__` block, argparse, click or typer) prints its
    output on purpose, and a print to stderr is a log line."""
    if ctx.lang != "py" or re.search(SCRIPT_PATHS, ctx.path) or PY_COMMAND.search(ctx.text):
        return
    for idx, line in enumerate(ctx.src.lines("code")):
        m = _PY_PRINT.match(line)
        if m and not _TO_STDERR.search(ctx.lines[idx]):
            start = len(line) - len(line.lstrip())
            yield Finding("debug-print", idx + 1, [(start, m.end() - 1)], "`print` left in shipped code.")


# jsonb-hot-read ------------------------------------------------------------------------------
_SQL_TOKEN = re.compile(
    r"\b(?P<kw>select|from|where|join|on|order\s+by|group\s+by|having|returning|set|values|limit|union|insert|update|delete)\b"
    r"|(?P<json>->>|#>>|\s->\s*'|\bjsonb_extract_path(?:_text)?\()",
    re.I,
)
_SQL_FILTER = {"where", "on", "order by", "group by", "having"}
_STATEMENT_END = re.compile(r";|\bselect\b", re.I)
_ROW_BOUND = re.compile(r"\b(?:where|limit|fetch\s+first)\b", re.I)
_SPACES = re.compile(r"\s+")


def _reads_every_row(view: str, at: int) -> bool:
    """True when the statement from `at` to its end (`;` or the next SELECT) has no WHERE and no LIMIT."""
    end = _STATEMENT_END.search(view, at)
    rest = view[at : end.start() if end else len(view)]
    return _ROW_BOUND.search(rest) is None


def _jsonb_filter(ctx: FileContext):
    """A JSON key read inside WHERE, JOIN ON, ORDER BY, GROUP BY or HAVING, where each row's whole document is
    read to test the key, or in the SELECT list of a query with no WHERE or LIMIT, which reads every row's.
    A key read for the rows a filtered query returns is display, not a hot read."""
    view = ctx.src.view("code" if ctx.lang == "sql" else "string")
    clause = ""
    for m in _SQL_TOKEN.finditer(view):
        if m.group("kw"):
            clause = _SPACES.sub(" ", m.group("kw").lower())
        elif clause in _SQL_FILTER or (clause == "select" and _reads_every_row(view, m.end())):
            start = m.start("json") + (len(m.group("json")) - len(m.group("json").lstrip()))
            what = "Reads a key out of a JSON column for every row" if clause == "select" else "Filters or sorts on a key inside a JSON column"
            yield finding_at(ctx, "jsonb-hot-read", start, m.end("json"),
                             f"{what} ({m.group('json').strip()}). Postgres reads each row's whole document to get it.")


# unbounded-select ----------------------------------------------------------------------------
# A sorted list read (SELECT … FROM … ORDER BY) with no LIMIT, FETCH FIRST or keyset bound. A lookup by id, an
# aggregate with no GROUP BY, and a SELECT nested in another statement (a subquery, INSERT … SELECT, a view) return
# what their caller bounds.
_SELECT = re.compile(r"\bselect\b", re.I)
_SELECT_END = re.compile(r";|[\"'`]|\bselect\b|\bunion\b", re.I)
_LIST_SHAPE = re.compile(r"\bfrom\s+[\w.\"]+[\s\S]*\border\s+by\b", re.I)
_PAGE_BOUND = re.compile(
    r"\blimit\b|\bfetch\s+(?:first|next)\b|\btop\s*\(?\s*\d|\bwhere\b[\s\S]*[<>]=?\s*(?:\$\d+|\?|:\w+|%s|%\(\w+\)s|@\w+)"
    r"|\bwhere\b[\s\S]*\bid\s*(?:=|\bin\b)", re.I)
_AGGREGATE_ONLY = re.compile(r"^\s*(?:distinct\s+)?(?:count|sum|avg|min|max|bool_and|bool_or|every)\s*\(", re.I)
_GROUP_BY = re.compile(r"\bgroup\s+by\b", re.I)
_NESTED = re.compile(r"(?:\(|\bas|\bfor|\binsert\s+into\s+[\w.\"]+(?:\s*\([^)]*\))?)\s*$", re.I)


def _unbounded_select(ctx: FileContext):
    view = ctx.src.view("code" if ctx.lang == "sql" else "string")
    for m in _SELECT.finditer(view):
        if _NESTED.search(view[max(0, m.start() - 80) : m.start()]):
            continue
        end = _SELECT_END.search(view, m.end())
        stmt = view[m.end() : end.start() if end else len(view)]
        if not _LIST_SHAPE.search(stmt) or _PAGE_BOUND.search(stmt):
            continue
        if _AGGREGATE_ONLY.match(stmt) and not _GROUP_BY.search(stmt):
            continue
        yield finding_at(ctx, "unbounded-select", m.start(), m.end(),
                         "A sorted list query with no LIMIT or cursor. It returns every matching row, and that grows with the table.")


# new-dependency ------------------------------------------------------------------------------
_PKG_DEP = re.compile(r"^\s*\"(@?[\w.-]+(?:/[\w.-]+)?)\"\s*:\s*\"[\^~]?\d")
_PKG_KEY = re.compile(r"\"(@?[\w.-]+(?:/[\w.-]+)?)\"\s*:")
_PY_DEP = re.compile(r"^\s*\"([A-Za-z][A-Za-z0-9_.-]*)\s*(?:\[[^\]]*\])?\s*(?:[<>=~!]=|[<>])\s*\d")
_PY_DEP_NAME = re.compile(r"\"([A-Za-z][A-Za-z0-9_.-]*)\s*(?:\[[^\]]*\])?\s*(?:[<>=~!]=|[<>])")


def _new_dependency(ctx: FileContext):
    """A dependency the base did not have. A line that only changed around a dependency the base already
    listed, for a trailing comma or a version bump, adds nothing."""
    if re.search(r"(^|/)package\.json$", ctx.path):
        line_rx, key_rx = _PKG_DEP, _PKG_KEY
    elif re.search(r"(^|/)pyproject\.toml$", ctx.path):
        line_rx, key_rx = _PY_DEP, _PY_DEP_NAME
    else:
        return
    before = "\n".join([ctx.old_text or "", *ctx.deleted])
    known = {k.lower() for k in key_rx.findall(before)}
    for idx, line in enumerate(ctx.lines):
        m = line_rx.match(line)
        if not m or m.group(1) in ("version", "node", "npm", "pnpm") or m.group(1).lower() in known:
            continue
        yield Finding("new-dependency", idx + 1, [(m.start(1) - 1, m.end(1) + 1)],
                      f"Adds a dependency ({m.group(1)}). Check the platform or an existing package doesn't already do this.")


RULES: list[Rule] = [
    # AI tells ---------------------------------------------------------------------------------
    Rule(
        id="em-dash", title="Em or en dash", severity="low", category="slop", research="em-dash",
        patterns=(P(r"[\u2014\u2013]", where="text"),),
        message="An em or en dash ({match}) in a comment or string. It is the most-cited tell of machine-written text.",
        why="Readers now take the em dash as a sign nobody edited the text. In logs and UI strings it also breaks grep and plain-ASCII terminals.",
        fix="Use a comma, colon, parentheses or a plain hyphen, or split the sentence.",
        bad='throw new Error("Upload failed \u2014 try again");', good='throw new Error("Upload failed. Try again.");',
        hits=('const s = "fast \u2014 and cheap";', "// one \u2013 two"), clean=('const s = "fast - and cheap";', "const a = b - c;"),
    ),
    Rule(
        id="emoji", title="Emoji in code", severity="low", category="slop", research="emoji",
        languages=("ts", "py", "c", "sh"),
        patterns=(P(r"[\U0001F300-\U0001FAFF\u2705\u274C\u2728\u26A0\u2B50\u2714\u2716\u27A1\U0001F680]", where="any"),),
        message="Emoji ({match}) in source. Logs and comments read like a chat reply, not a program.",
        why="Emoji in logs, comments and error messages are a common AI tell. They don't grep, some terminals render them as boxes, and they add no meaning a word wouldn't.",
        fix="Say it in words: `ok`, `failed`, `warning`.",
        bad='console.info("\u2705 Upload complete!");', good='console.info("upload complete");',
        hits=('logger.info("\u2705 done")', "// \U0001F680 ship it"), clean=('logger.info("done")',),
    ),
    Rule(
        id="changelog-comment", title="Change-log comment", severity="medium", category="slop", research="changelog-comment",
        patterns=(
            P(r"\b(?:previously(?=,|\s+(?:this|it|we|used|was|were|called|returned|did)\b)"
              r"|no longer (?:uses?|used|needed|required|necessary|calls?|called|supported|imported|depends on|relies on)\b"
              r"|now uses\b|(?:was|were|has been|have been) (?:changed|updated|renamed|moved|replaced) (?:to|from|with)\b"
              r"|updated to use\b|instead of the old\b)", where="comment", flags=I),
            P(r"\(#\d{2,}\)|\bPR\s*#?\d{2,}\b", where="comment", skip_path=r"\.(?:s?css|less|svg)$"),
        ),
        check=_changelog_opener,
        message=_CHANGELOG_MESSAGE,
        why="Comments like `// Added retry` or `// now uses the new client` describe the diff, not the code. They are true for one commit and misleading forever after.",
        fix="Delete it, or rewrite it to say why the code is the way it is. Put the history in the commit message.",
        bad="// Updated to use the new retry helper\nawait withRetry(send);", good="// The upstream drops the first request after idle, so retry once.\nawait withRetry(send);",
        hits=(
            "// Added caching for speed\nconst c = new Map();", ("src/app.py", "# Fixed the bug with empty lists\nx = 1\n"), "// now uses the shared client",
            "// The parser no longer uses regex (moved to lexer.ts)", "// The timeout was changed to 30s", "/**\n * Loads the user.\n * Changed to read from the cache first.\n */",
            ("src/app.py", "# Previously, this called the API twice\n"),
            "// Keep the lock until the write lands (#6241).\nawait write();", "// See PR 6241 for the race.",
        ),
        clean=(
            "// Cache by id: lookups repeat within one request.\nconst c = new Map();", 'const label = "Added";',
            "/**\n * The write matches the whole config it read, so a limit that another write\n * changed meanwhile is read again.\n */",
            "// Reads its record until it no longer runs, then returns the last record.",
            "// A closing mark is stale once the call that wrote it can no longer run or answer.",
            ("src/q.sql", "-- A resumed pause has a later turn, so it no longer holds the job.\nSELECT 1;\n"),
            ("src/app.py", "# Keep rows that another worker\n# updated since the read.\nx = 1\n"),
            "// Returns the previously saved token.",
            ("src/a.css", "/* brand gray (#333) */\n.a { color: #333; }\n"),
        ),
    ),
    Rule(
        id="placeholder-code", title="Placeholder instead of code", severity="high", category="slop", research="placeholder-code",
        patterns=(
            P(r"\b(?:implementation (?:goes )?here|implement (?:this|me|later)|rest of (?:the )?(?:code|implementation|file|logic)|existing (?:code|logic|implementation)|(?:your|add) (?:code|logic) here|same as (?:above|before)|other (?:methods|cases) unchanged|unchanged code)\b", where="comment", flags=I),
            P(r"^\s*(?://|#)\s*(?:\.\.\.|\u2026)\s*(?:\w+\s*){0,3}(?:\.\.\.|\u2026)?\s*$", where="any"),
        ),
        message="A placeholder where code should be ({match}). Something was elided or never written.",
        why="Models elide code with `// ... existing code ...` or `# implementation here`. When that lands in a commit, the real code is gone or was never written.",
        fix="Write the code, or restore what was cut. If it is future work, open an issue and leave no stub.",
        bad="function save(user) {\n  // ... existing code ...\n}", good="function save(user) {\n  return db.users.insert(user);\n}",
        hits=("function a() {\n  // ... existing code ...\n}", ("src/app.py", "def f():\n    # implementation goes here\n    pass\n"), "// ..."),
        clean=("// Load the rest lazily.\nconst a = 1;", "const s = '...';"),
    ),
    Rule(
        id="stub-body", title="Stubbed implementation", severity="high", category="slop", research="placeholder-code", scope="prod",
        languages=("ts", "py"),
        patterns=(
            P(r"\braise\s+NotImplementedError\b", lang="py", unless=r"abstract"),
            P(r"\bthrow\s+new\s+Error\(\s*[\"'`](?:not implemented|todo|unimplemented|implement me)", where="any", flags=I),
            P(r"^\s*pass\s*#\s*(?:todo|implement|stub|placeholder)", where="any", flags=I, lang="py"),
        ),
        message="A stub ({match}) in shipped code. Callers will hit it at runtime.",
        why="A function that only throws `not implemented` passes type checks and review, then fails in production on the first call.",
        fix="Implement it or delete it and its callers. Abstract methods belong on an ABC or interface.",
        bad='export function refund(id: string) {\n  throw new Error("Not implemented");\n}', good="export function refund(id: string) {\n  return payments.refund(id);\n}",
        hits=('function a() { throw new Error("Not implemented yet"); }', ("src/app.py", "def f():\n    raise NotImplementedError\n")),
        clean=('function a() { throw new Error("Payment declined"); }',),
    ),
    Rule(
        id="todo-marker", title="TODO left in", severity="low", category="slop", research="todo-marker",
        patterns=(
            P(r"\b(?:TODO|FIXME|XXX|HACK)\b", where="comment"),
            P(r"\b(?:for\s+[A-Z][\w-]*\s+to\s+(?:confirm|decide|approve|check)|[A-Z][\w-]*'s\s+to\s+(?:confirm|decide|approve))\b", where="comment"),
        ),
        message="`{match}` left in the change. Do it now, file it, or delete it.",
        why="TODOs are where reviews hide unfinished work. They rarely get done and nobody owns them.",
        fix="Finish the work in this change, or open an issue and link it.",
        bad="// TODO: handle errors\nconst r = await send();", good="const r = await send(); // errors propagate to the caller",
        hits=("// TODO: fix later", ("src/app.py", "# FIXME broken\n"), "// proposed default, for Sam to confirm\nconst LIMIT = 4;", ("src/app.py", "# Sam's to confirm\nLIMIT = 4\n")),
        clean=('const todo = "TODO";', "// Todos load from the API.", "// Waits for the user to confirm the upload.\nawait confirmUpload();"),
    ),
    Rule(
        id="assistant-voice", title="Chat voice in a comment", severity="medium", category="slop", research="assistant-voice",
        patterns=(
            P(r"\b(?:I've|I have (?:added|updated|changed|made|fixed)|let me|let's|feel free|as requested|as you (?:asked|requested)|hope this helps|you can now|we can now|note that this)\b", where="comment", flags=I),
            P(r"(?<!\w )(?<!\w, )\b(?:here's|here is the)\b", where="comment", flags=I),
        ),
        message="This comment talks to the reader like a chat reply ({match}).",
        why="Comments addressed to the person who asked for the change ('I've added', 'feel free to') are pasted from an assistant's answer. They say nothing about the code.",
        fix="Delete it, or state the fact the next reader needs.",
        bad="// I've added a retry here so it works now", good="// Retry once: the upstream drops idle connections.",
        hits=("// I've added a retry here", ("src/app.py", "# Here's the updated parser\n"), "// Feel free to tweak this"),
        clean=("// Retry once: the upstream drops idle connections.", 'const msg = "let me in";', "// every key event dispatched here is the user's\nhandle(e);"),
    ),
    Rule(
        id="hype-words", title="Marketing words", severity="low", category="slop", research="hype-words",
        patterns=(P(r"\b(?:robust(?:ly)?|seamless(?:ly)?|comprehensive|leverag(?:e|es|ed|ing)|utiliz(?:e|es|ed|ing)|cutting-edge|state-of-the-art|blazing(?:ly)?[- ]fast|elegant(?:ly)?|powerful|world-class|best-in-class|delve|streamlined?|supercharge)\b", where="text", flags=I),),
        message="'{match}' in a comment or string. It describes how the author felt, not what the code does.",
        why="Words like robust, seamless and comprehensive are filler that models lean on. They make docs longer and say nothing checkable.",
        fix="Say the specific fact: 'retries 3 times', 'handles empty input', 'uses the index'.",
        bad="// Robust, comprehensive validation for user input", good="// Rejects empty names and emails without an @.",
        hits=("// A robust parser", 'const s = "Seamlessly sync your data";', ("src/app.py", "# leverage the cache\n")),
        clean=("// Parses ISO dates.", "const robustness = 1;"),
    ),
    Rule(
        id="versioned-name", title="Versioned or boastful name", severity="medium", category="slop", research="versioned-name",
        languages=("ts", "py", "c"),
        patterns=(
            P(r"\b(?:enhanced|improved|better|robust|smart|advanced|optimized)(?:[A-Z][a-z]\w*|_[a-z]\w*)"),
            P(r"\b[a-z][\w$]*?(?:V[2-9]|_v[2-9]|Improved|_improved|Enhanced|_enhanced)\b"),
        ),
        check=_versioned_twin,
        message=_VERSIONED_MESSAGE,
        why="`parseV2`, `fetchDataNew`, `enhancedSearch` mean a second copy was added beside the first instead of replacing it. Names should say what a thing does.",
        fix="Replace the old version, delete it, and give the survivor the plain name.",
        bad="export function fetchUserV2(id) { ... }", good="export function fetchUser(id) { ... }",
        hits=(
            "function parseData(x) {}\nfunction parseDataNew(x) {}", "const enhancedSearch = 1;", "export function fetchUserV2(id) {}",
            ("src/app.py", "def load(x):\n    return x\n\ndef load_final(x):\n    return x\n"), "const cfg = configOld ?? config;",
        ),
        clean=(
            "const newValue = 1;", "function isNew(x) {}", "const parse = 1;", "awsCopy(a, b);", "const s = n.toFixed(2);", "expect(newSoftLockups(a)).toBeNull();",
            "stt.onFinal((text) => show(text));", ("src/stt.test.ts", "const onFinal = vi.fn();"), "function emitFinal(words: Word[]) {}",
            "voice.onFinal = (t) => lines.push(t);", "function nameNew(speakers: Speaker[]) {}", "const nothingNew = seen.size === before;\nif (nothingNew) return;",
            ("src/app.py", "def load_final(x):\n    return x\n"), ("src/app.py", "def is_new(x):\n    return x is None\n"),
            "const side = (f) => read(f);\nconst readOld = (f) => read(f.old);\nconst readNew = (f) => read(f.path);",
        ),
    ),
    Rule(
        id="filler-comment", title="Filler comment", severity="low", category="slop", research="restating-comment",
        patterns=(
            P(r"\bthis (?:function|method|class|component|hook|helper|module|file|variable|constant) (?:is (?:responsible for|used (?:to|for))|handles|will|helps|serves)\b", where="comment", flags=I),
            P(r"^\s*(?://+|#+)\s*(?:imports?|constants|variables|helper functions|helpers|main function|initiali[sz]ation|initiali[sz]e|types|interfaces|exports|utility functions)\s*:?\s*$", where="any", flags=I),
        ),
        message="A comment that labels instead of explaining ({match}).",
        why="'This function is responsible for…' and section labels like `// Imports` restate the structure a reader can already see. Models add them by reflex.",
        fix="Delete it. Keep comments for the why: a constraint, a trade-off, a link.",
        bad="// Helper functions\n// This function is responsible for formatting dates\nfunction fmt(d) {}", good="function formatDate(d) {}",
        hits=("// Imports\nimport a from 'a';", "// This function is responsible for parsing\nfunction p() {}"),
        clean=("// Dates arrive in UTC; render them in the user's zone.\nfunction fmt() {}",),
    ),
    Rule(
        id="step-comment", title="Numbered step comments", severity="low", category="slop", research="restating-comment",
        patterns=(P(r"^\s*(?://+|#+)\s*step\s*\d+\s*[:.)\-]", where="any", flags=I),),
        message="A numbered step comment ({match}). The code already runs in order.",
        why="`// Step 1:`, `// Step 2:` scaffolding is a tutorial habit. It goes stale when a step is added and hides the one comment that matters.",
        fix="Delete the step labels. If the steps are real units, make them functions with names.",
        bad="// Step 1: load\nconst a = load();\n// Step 2: save\nsave(a);", good="save(load());",
        hits=("// Step 1: load the file\nconst a = 1;", "# step 2) parse"), clean=("// Steps are retried by the queue.",),
    ),
    Rule(
        id="commented-out-code", title="Commented-out code", severity="low", category="hygiene", research="commented-out-code",
        languages=("ts", "py", "c"),
        patterns=(
            P(r"^\s*//\s*(?:(?:const|let|var|import|export|return|await|if|for|while)\b.*[;{)]\s*$|[\w$.]+\(.*\);\s*$|\}\s*$)", where="any", lang="ts,c"),
            P(r"^\s*#\s*(?:def \w+\(|class \w+[:(]|import \w|from \w[\w.]* import |return\s+[\w.()\[\]'\"]+\s*$|print\(|\w+\s*=\s*\w[\w.]*\(.*\)\s*$|await \w)", where="any", lang="py"),
        ),
        message="Commented-out code. Version control keeps old code; this just rots.",
        why="Dead code in comments confuses readers about what runs and never gets updated with the code around it.",
        fix="Delete it. Git has it if you need it back.",
        bad="// const old = computeLegacy(x);\nconst v = compute(x);", good="const v = compute(x);",
        hits=("// const x = load();", "// doThing(a, b);", ("src/app.py", "# return compute(x)\nx = 1\n")),
        clean=("// Load lazily so startup stays fast.", ("src/app.py", "# return early when empty\nx = 1\n")),
    ),
    # Hygiene ----------------------------------------------------------------------------------
    Rule(
        id="debug-print", title="Debug output left in", severity="medium", category="hygiene", research="debug-print", scope="prod",
        languages=("ts", "py"),
        patterns=(
            P(r"\bconsole\.(?:log|debug|trace|dir|table)\(|\bdebugger\b", lang="ts", skip_path=SCRIPT_PATHS),
            P(r"\bbreakpoint\(\)|\bpdb\.set_trace\(|^\s*import pdb\b|^\s*ic\(", lang="py", skip_path=SCRIPT_PATHS),
        ),
        check=_py_print,
        message="`{match}` left in shipped code.",
        why="Debug prints leak data into logs, cost I/O on hot paths and bury real log lines. `debugger` and `breakpoint()` stop the process.",
        fix="Delete it, or use the project's logger at the right level.",
        bad='console.log("user", user);', good='logger.debug({ userId: user.id }, "loaded user");',
        hits=("console.log(user);", ("src/app.py", "print(x)\n"), "debugger;"),
        clean=(
            "logger.info(user.id);", ("scripts/run.py", "print(x)\n"),
            ("src/commands.py", "import argparse, json\ndef main():\n    print(json.dumps({'ok': True}), flush=True)\n"),
            ("src/app.py", "import sys\ndef warn(msg):\n    print(msg, file=sys.stderr)\n"),
        ),
    ),
    Rule(
        id="merge-conflict", title="Merge conflict marker", severity="high", category="hygiene", research="merge-conflict",
        patterns=(P(r"^(?:<{7}|={7}|>{7})(?: |$)", where="any"),),
        message="A merge conflict marker ({match}). The merge was never resolved.",
        why="Conflict markers break the build in code and silently corrupt config, docs and data files.",
        fix="Resolve the conflict and keep one side, or both on purpose.",
        bad="<<<<<<< HEAD\nconst a = 1;\n=======\nconst a = 2;\n>>>>>>> branch", good="const a = 2;",
        hits=("<<<<<<< HEAD\nconst a = 1;",), clean=("const a = '=======';",),
    ),
    Rule(
        id="invisible-char", title="Invisible character", severity="high", category="security", research="invisible-char",
        patterns=(P(r"[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u00AD]", where="any"),),
        message="An invisible or direction-changing character. What you see is not what compiles.",
        why="Zero-width and bidi control characters can make code read differently from how it runs (the Trojan Source attack) and break string comparisons.",
        fix="Delete it. If you need the character, write it as an escape like `\\u200b`.",
        bad='if (role === "admin\u200b") {}', good='if (role === "admin") {}',
        hits=('const a = "x\u200by";', "const b\u202e = 1;"), clean=('const a = "\\u200b";',),
    ),
    Rule(
        id="user-path", title="Machine-specific path", severity="medium", category="hygiene", research="user-path",
        patterns=(P(r"(?:/Users/[\w.-]+/|/home/[\w.-]+/|[A-Z]:\\\\Users\\\\)", where="any"),),
        message="A path from one person's machine ({match}). It breaks for everyone else.",
        why="Absolute home paths work on the author's laptop and nowhere else, and they leak usernames into the repo.",
        fix="Use a path relative to the repo, a config value, or `os.homedir()` / `Path.home()`.",
        bad='const data = "/Users/sam/project/data.json";', good='const data = path.join(root, "data.json");',
        hits=('const p = "/Users/sam/code/a.json";', 'p = "/home/dev/data"'), clean=('const p = path.join(root, "a.json");',),
    ),
    Rule(
        id="localhost-url", title="Hard-coded localhost", severity="low", category="hygiene", research="hardcoded-config", scope="prod",
        languages=("ts", "py", "c"),
        patterns=(P(r"https?://(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::\d+)?", where="string", skip_path=SCRIPT_PATHS),),
        message="A hard-coded local address ({match}) in shipped code.",
        why="A localhost URL in production code works in development and fails everywhere else, usually silently.",
        fix="Read the base URL from config once at startup.",
        bad='const api = "http://localhost:3000/api";', good="const api = config.apiUrl;",
        hits=('const api = "http://localhost:3000";',), clean=("const api = config.apiUrl;",),
    ),
    Rule(
        id="unpinned-dependency", title="Unpinned dependency", severity="medium", category="hygiene", research="unpinned-dependency",
        patterns=(
            P(r"\"[^\"]+\"\s*:\s*\"(?:\*|latest|x|>=?\s*\d[^\"]*)\"", where="any", path=r"(^|/)package\.json$"),
            P(r"^[A-Za-z0-9_.\[\]-]+\s*$", where="any", path=r"(^|/)requirements[^/]*\.txt$"),
        ),
        message="An unpinned version ({match}). Installs will differ from machine to machine.",
        why="`latest`, `*` and bare package names pull whatever is newest at install time, so a build can break with no change in the repo.",
        fix="Pin a version range (`^1.4.2`) and commit the lockfile.",
        bad='"left-pad": "latest"', good='"left-pad": "^1.3.0"',
        hits=(("package.json", '{\n  "dependencies": {\n    "a": "latest"\n  }\n}'), ("requirements.txt", "requests\n")),
        clean=(("package.json", '{\n  "dependencies": {\n    "a": "^1.2.0"\n  }\n}'), ("requirements.txt", "requests==2.32.0\n")),
    ),
    Rule(
        id="new-dependency", title="New dependency", severity="low", category="design", research="new-dependency",
        check=_new_dependency,
        message="Adds a dependency ({match}). Check the platform or an existing package doesn't already do this.",
        why="Every dependency is code you ship, audit and upgrade forever. Models add packages for things the standard library already does.",
        fix="Use the standard library or a package you already have, or say in the PR why this one earns its place.",
        bad='"is-odd": "^3.0.1"', good="const isOdd = (n) => n % 2 === 1;",
        hits=(("package.json", '{\n  "dependencies": {\n    "is-odd": "^3.0.1"\n  }\n}'), ("pyproject.toml", 'dependencies = [\n  "httpx>=0.27",\n]\n')),
        clean=(("package.json", '{\n  "version": "1.0.0"\n}'), ("pyproject.toml", 'addopts = [\n  "--basetemp=",\n  "--override-ini=x",\n]\n')),
    ),
    Rule(
        id="env-read", title="Environment read deep in code", severity="low", category="design", research="hardcoded-config", scope="prod",
        languages=("ts", "py"),
        patterns=(P(r"\bprocess\.env\b|\bimport\.meta\.env\b|\bos\.environ\b|\bos\.getenv\(", skip_path=SCRIPT_PATHS + r"|(^|/)(env|settings|config)[^/]*\.\w+$"),),
        message="Reads the environment here ({match}). Config read in many places is hard to test and easy to misspell.",
        why="Scattered `process.env` reads make behavior depend on hidden globals, fail late on a typo, and can't be checked at startup.",
        fix="Read and validate config once at startup, then pass the values in.",
        bad="const key = process.env.API_KEY;", good="const key = config.apiKey;",
        hits=("const k = process.env.KEY;", ("src/app.py", "import os\nk = os.environ['KEY']\n")), clean=(("src/config.ts", "const k = process.env.KEY;"),),
    ),
    Rule(
        id="feature-toggle", title="Old/new switch", severity="medium", category="design", research="compat-shim",
        languages=("ts", "py"),
        patterns=(P(r"(?:process\.env\.|os\.environ(?:\.get)?\(?\[?\s*[\"']|os\.getenv\(\s*[\"']|flags?\.|features?\.)(?:USE_|ENABLE_|DISABLE_|FEATURE_|FF_|LEGACY_|NEW_|EXPERIMENTAL_|use[A-Z]|enable[A-Z]|legacy[A-Z])\w*", where="any"),),
        message="A switch between two code paths ({match}). Both paths now have to work and be tested.",
        why="A toggle that keeps the old path alive doubles the states to test, and the old path rots because nobody runs it.",
        fix="Cut over: move every caller to the new path and delete the old one and the switch.",
        bad="if (process.env.USE_NEW_PARSER) { parseNew(x) } else { parse(x) }", good="parse(x)",
        hits=("if (process.env.USE_NEW_PARSER) {}", ("src/app.py", "if os.environ.get('ENABLE_V2'):\n    pass\n")),
        clean=("if (process.env.NODE_ENV) {}",),
    ),
    Rule(
        id="compat-shim", title="Compatibility shim", severity="medium", category="design", research="compat-shim",
        patterns=(
            P(r"\b(?:backwards?[- ]compat(?:ible|ibility)?|for (?:backward |legacy )?compat(?:ibility)?|legacy (?:path|code|mode|support|behaviou?r|api|format)|kept for compat\w*|deprecated,? (?:but|kept)|old callers)\b", where="text", flags=I),
            P(r"\b(?:legacy|Legacy|LEGACY)[A-Z_]\w*|\b\w+(?:Legacy|_legacy|Compat|_compat)\b", lang="ts,py,c"),
        ),
        message="Keeps an old path alive ({match}). Two ways to do one thing is the start of entropy.",
        why="Compatibility layers and legacy aliases mean every reader has to learn both paths, and the old one never gets deleted.",
        fix="Do a clean cutover: update every caller, delete the old code and the shim in the same change.",
        bad="// kept for backwards compatibility\nexport const getUserLegacy = getUser;", good="// (alias deleted; callers use getUser)",
        hits=("// kept for backwards compatibility", "export const loadLegacy = load;"), clean=("// Loads users by id.",),
    ),
    Rule(
        id="wildcard-import", title="Wildcard import", severity="medium", category="hygiene", research="wildcard-import",
        languages=("py",),
        patterns=(P(r"^\s*from\s+[\w.]+\s+import\s+\*"),),
        message="`{match}` pulls every name in. Readers can't tell where a name came from.",
        why="Star imports hide where names come from, shadow builtins and break when the other module adds a name.",
        fix="Import the names you use.",
        bad="from utils import *", good="from utils import slugify, parse_date", example_lang="py",
        hits=("from os.path import *\n",), clean=("from os.path import join\n",),
    ),
    # Error handling ---------------------------------------------------------------------------
    Rule(
        id="promise-catch-noop", title="Rejection swallowed", severity="high", category="errors", research="swallowed-error",
        languages=("ts",),
        patterns=(P(r"\.catch\(\s*(?:\(\s*[\w$]*\s*\)|[\w$]+)\s*=>\s*(?:\{\s*\}|null|undefined|false|true|\[\s*\]|\(\s*\{\s*\}\s*\)|void 0|0|\"\"|'')\s*\)|\.catch\(\s*(?:noop|_\.noop|\(\)\s*=>\s*\{\s*\})\s*\)"),),
        message="`{match}` throws the error away. When this fails, nothing will say so.",
        why="An empty `.catch` turns every failure into silent success. The bug shows up later, far from the cause, with no log.",
        fix="Let it reject, handle the specific error you expect, or log and rethrow.",
        bad="save(user).catch(() => {});", good="await save(user); // the caller decides what a failure means",
        hits=("save(x).catch(() => {});", "load().catch(() => null)", "p.catch(noop)"), clean=("save(x).catch((e) => report(e));",),
    ),
    Rule(
        id="throw-literal", title="Throws a non-Error", severity="medium", category="errors", research="throw-literal",
        languages=("ts",),
        patterns=(P(r"\bthrow\s+(?:[\"'`]|\d|\{)"),),
        message="Throws a {match}… value instead of an Error. There will be no stack trace.",
        why="Throwing a string or object loses the stack trace and breaks `instanceof Error` checks in handlers.",
        fix="`throw new Error(\"…\")`, or a subclass with a `cause`.",
        bad='throw "user not found";', good='throw new NotFoundError("user not found");',
        hits=('throw "bad";', "throw { code: 1 };"), clean=('throw new Error("bad");',),
    ),
    Rule(
        id="generic-error-message", title="Generic error message", severity="low", category="errors", research="generic-error-message",
        languages=("ts", "py"),
        patterns=(P(r"(?:new \w*Error|raise \w*(?:Error|Exception))\(\s*f?([\"'`])(?:something went wrong|an error occurred|unknown error|error|failed|oops|unexpected error|an unexpected error occurred|operation failed|request failed)[.!]?\1\s*[,)]", where="any", flags=I),),
        message="The error message says nothing ({match}). Whoever reads the log won't know what failed or why.",
        why="'Something went wrong' tells the on-call engineer nothing. Good messages name the operation and the input that failed.",
        fix="Name what failed and include the key value: `could not load invoice ${id}: ${status}`.",
        bad='throw new Error("Something went wrong");', good="throw new Error(`invoice ${id} failed to load: HTTP ${res.status}`);",
        hits=('throw new Error("Something went wrong");', ("src/app.py", 'raise ValueError("Unknown error")\n')),
        clean=('throw new Error(`invoice ${id} not found`);',),
    ),
    Rule(
        id="assert-for-validation", title="assert used for validation", severity="low", category="errors", research="assert-in-prod", scope="prod",
        languages=("py",),
        patterns=(P(r"^\s*assert\b", lang="py"),),
        message="`assert` in shipped code. Python drops asserts under `-O`, so this check can vanish.",
        why="Asserts are for invariants in tests and debugging. Under `python -O` they are removed, so input validation built on them disappears.",
        fix="Raise a real exception (`ValueError`, `TypeError`) for bad input.",
        bad="assert user_id, 'missing user'", good="if not user_id:\n    raise ValueError('missing user id')", example_lang="py",
        hits=("assert x > 0\n",), clean=(("tests/test_a.py", "assert x > 0\n"),),
    ),
    Rule(
        id="exit-in-library", title="Exits the process", severity="low", category="errors", research="exit-in-library", scope="prod",
        languages=("ts", "py"),
        patterns=(P(r"\bprocess\.exit\(|\bsys\.exit\(|\bos\._exit\(", skip_path=SCRIPT_PATHS + r"|(^|/)(?:run|main|server|start)\.(?:[cm]?[jt]s|py)$", unless=r"sys\.exit\(\s*main\("),),
        message="`{match}` kills the whole process from library code.",
        why="Exiting deep in a call stack skips cleanup, loses buffered logs and makes the code impossible to reuse or test.",
        fix="Throw an error and let the entry point decide the exit code.",
        bad="if (!cfg) process.exit(1);", good='if (!cfg) throw new Error("missing config");',
        hits=("process.exit(1);",),
        clean=(("src/cli.ts", "process.exit(1);"), ("src/app.py", "sys.exit(main(sys.argv[1:]))\n"), ("src/run.ts", "process.on('SIGTERM', () => {\n  server.close(() => process.exit(0));\n});")),
    ),
    Rule(
        id="defensive-chaining", title="Optional chaining everywhere", severity="low", category="types", research="defensive-code",
        languages=("ts",),
        patterns=(P(r"[\w$\])]+(?:\?\.[\w$\[(]+[^;?]*?){3,}"),),
        message="Three or more `?.` in one expression. The code doesn't know the shape of its own data.",
        why="Chains like `a?.b?.c?.d` silence errors on data you should know the shape of. A missing field becomes `undefined` downstream instead of an error here.",
        fix="Type the data so the optional parts are explicit, and check once at the boundary.",
        bad="const city = res?.data?.user?.address?.city;", good="const { city } = parseUser(res).address;",
        hits=("const c = a?.b?.c?.d;",), clean=("const c = a?.b;",),
    ),
    Rule(
        id="silent-default", title="Fallback hides missing data", severity="low", category="errors", research="defensive-code", scope="prod",
        languages=("ts", "py"),
        check=_silent_default,
        message=_SILENT_MESSAGE,
        why="Defaulting to `[]`, `{}` or `''` makes a missing field look like an empty one. The bug surfaces later as wrong output, not as an error.",
        fix="Fail loudly when the field is required; default only where empty is a real, expected value.",
        bad="const items = order.items ?? [];", good="const items = order.items; // required by the schema",
        hits=(
            "const a = b ?? [];", ("src/app.py", "x = d.get('k', '')\n"), "const url = process.env.API_URL ?? '';",
            "const Row = z.object({ tags: z.array(z.string()).catch([]) });",
        ),
        clean=(
            "const a = b ?? defaultItems;",
            "throw new Error(`upload failed: ${res.statusText ?? ''}`);",
            "type Opts = { headers?: Record<string, string> };\nfunction send(o: Opts) {\n  return post(url, o.headers ?? {});\n}\n",
            "const list = byKey.get(k) ?? [];\nlist.push(v);",
            ("src/app.py", "def tally(row):\n    return row.get('checks', 0) + 1\n"),
            ("src/a.test.ts", "const items = order.items ?? [];"),
            "const p = fetchIt().catch(handleError);",
        ),
    ),
    Rule(
        id="missing-timeout", title="Network call without a timeout", severity="medium", category="errors", research="missing-timeout",
        languages=("py",),
        patterns=(P(r"\b(?:requests|httpx)\.(?:get|post|put|patch|delete|head|request)\((?![^)]*timeout)", lang="py"),),
        message="`{match}` has no timeout, so a slow server can hang this forever.",
        why="Without a timeout one stuck upstream holds a worker until the process dies. At scale that becomes an outage.",
        fix="Pass `timeout=` (and retry with backoff if the call is idempotent).",
        bad="requests.get(url)", good="requests.get(url, timeout=10)", example_lang="py",
        hits=("r = requests.get(url)\n",), clean=("r = requests.get(url, timeout=5)\n",),
    ),
    # Types ------------------------------------------------------------------------------------
    Rule(
        id="any-type", title="`any` type", severity="medium", category="types", research="any-type",
        languages=("ts",),
        patterns=(P(r"\bas\s+any\b|:\s*any\b(?![\w$])|<any>|\bany\[\]|(?:Array|Promise|Record<[^,>]+,)\s*<?\s*any\s*>"),),
        message="`{match}` turns type checking off for this value.",
        why="`any` spreads: everything it touches stops being checked. A wrong field name or shape compiles fine and fails at runtime.",
        fix="Use the real type, `unknown` plus a check, or a generic.",
        bad="const body = (await res.json()) as any;", good="const body = UserSchema.parse(await res.json());",
        hits=("const a = b as any;", "function f(x: any) {}", "let xs: any[] = [];"), clean=("const a = b as User;", "// any value works"),
    ),
    Rule(
        id="double-cast", title="Double cast", severity="high", category="types", research="any-type",
        languages=("ts",),
        patterns=(P(r"\bas\s+unknown\s+as\b"),),
        message="`as unknown as` forces one type into an unrelated one. The compiler said no; this overrides it.",
        why="A double cast is a lie to the type checker. It hides a real mismatch that will show up as a runtime bug.",
        fix="Fix the types at the source, or parse and validate the value.",
        bad="const u = data as unknown as User;", good="const u = UserSchema.parse(data);",
        hits=("const u = d as unknown as User;",), clean=("const u = d as User;",),
    ),
    Rule(
        id="ts-suppress", title="Type error suppressed", severity="medium", category="types", research="lint-suppress",
        languages=("ts",),
        patterns=(P(r"@ts-ignore|@ts-nocheck|@ts-expect-error(?!\s*[:\-]?\s*\w+\s+\w+)", where="comment"),),
        message="`{match}` hides a type error instead of fixing it.",
        why="Suppressed type errors are bugs the compiler already found. `@ts-ignore` also keeps hiding new errors on that line after the original is fixed.",
        fix="Fix the type. If you must suppress, use `@ts-expect-error` with a reason.",
        bad="// @ts-ignore\nuser.nmae = name;", good="user.name = name;",
        hits=("// @ts-ignore\nconst a = 1;", "// @ts-nocheck"), clean=("// @ts-expect-error: the vendor types omit `signal`\nfetch(u, o);",),
    ),
    Rule(
        id="lint-suppress", title="Lint or type check switched off", severity="medium", category="types", research="lint-suppress",
        patterns=(P(r"eslint-disable|oxlint-disable|biome-ignore|tslint:disable|#\s*noqa\b|pylint:\s*disable|type:\s*ignore|pyright:\s*ignore|mypy:\s*ignore|pragma:\s*no\s*cover|\bNOLINT\b|//\s*nolint", where="comment", flags=I,
                      unless=_SUPPRESS_WITH_REASON),),
        message="`{match}` switches a check off here.",
        why="Each suppression is a finding someone decided not to fix. They pile up, and the linter stops meaning anything.",
        fix="Fix what the check found. If the rule is wrong for the project, change the config once, with a reason.",
        bad="// eslint-disable-next-line @typescript-eslint/no-explicit-any", good="(fix the type)",
        hits=(
            "// eslint-disable-next-line", ("src/app.py", "x = f()  # type: ignore\n"), ("src/app.py", "import a  # noqa\n"),
            ("src/app.py", "import a  # noqa: F401\n"),
        ),
        clean=(
            "// disable the button while saving",
            ("src/app.py", "try:\n    run()\nexcept Exception:  # noqa: BLE001 - the process boundary reports every error\n    report()\n"),
            "// eslint-disable-next-line no-console -- the CLI prints its result\nconsole.log(out);",
        ),
    ),
    Rule(
        id="non-null-assertion", title="Non-null assertion", severity="low", category="types", research="any-type",
        languages=("ts",),
        patterns=(P(r"(?<=[\w$\])])!(?=\.|\[|\)|;|,|\s*$)(?!=)"),),
        message="`!` tells the compiler this can't be null. If it can, this crashes.",
        why="Non-null assertions skip the check the type system asked for. They are often added to quiet an error, not because the value is proven present.",
        fix="Check for null and handle it, or narrow the type earlier.",
        bad="const id = user!.id;", good='if (!user) throw new Error("no user");\nconst id = user.id;',
        hits=("const id = user!.id;", "go(map.get(k)!);"), clean=("if (!user) return;", "const ne = a !== b;"),
    ),
    Rule(
        id="loose-object-type", title="Shapeless object type", severity="medium", category="types", research="any-type",
        languages=("ts", "py"),
        patterns=(
            P(r"Record<\s*string\s*,\s*(?:any|unknown)\s*>|:\s*(?:object|Object|Function)\b(?![\w$.])", lang="ts"),
            P(r"\b[Dd]ict\[\s*str\s*,\s*Any\s*\]|->\s*Any\b|:\s*Any\b|\bcast\(\s*Any\b|\b[Ll]ist\[Any\]", lang="py"),
        ),
        message="`{match}` says 'some object'. The fields inside aren't checked.",
        why="Bags of `Record<string, unknown>` or `dict[str, Any]` move type errors from compile time to runtime and hide the real shape from readers.",
        fix="Write the type: an interface, a TypedDict or dataclass, or a schema.",
        bad="def load() -> dict[str, Any]: ...", good="class Order(TypedDict):\n    id: str\n    total: int",
        hits=("function f(o: Record<string, any>) {}", ("src/app.py", "def f(x: Any) -> Any:\n    return x\n")), clean=("function f(o: Order) {}",),
    ),
    Rule(
        id="loose-equality", title="Loose equality", severity="low", category="types", research="loose-equality",
        languages=("ts",),
        patterns=(P(r"(?<![=!<>])(?:==|!=)(?!=)", unless=r"[=!]=\s*null\b|\bnull\s*[=!]=(?!=)"),),
        message="`{match}` coerces types before comparing, so `0 == ''` is true.",
        why="Loose equality follows coercion rules few people remember. It hides type bugs.",
        fix="Use `===` and `!==`. `== null` is the one common exception (null or undefined).",
        bad="if (count == '0') {}", good="if (count === 0) {}",
        hits=("if (a == b) {}", "if (a != 1) {}"), clean=("if (a === b) {}", "if (a == null) {}"),
    ),
    Rule(
        id="var-declaration", title="`var`", severity="low", category="types", research="loose-equality",
        languages=("ts",),
        patterns=(P(r"\bvar\s+[\w$]"),),
        message="`var` is function-scoped and hoisted. Use `const` or `let`.",
        why="`var` leaks out of blocks and can be used before it's assigned, which causes subtle loop and closure bugs.",
        fix="`const` by default, `let` when it's reassigned.",
        bad="var total = 0;", good="let total = 0;",
        hits=("var a = 1;",), clean=("const a = 1;", "// var a"),
    ),
    Rule(
        id="none-compare", title="Compares to None with ==", severity="low", category="types", research="loose-equality",
        languages=("py",),
        patterns=(P(r"[=!]=\s*None\b|\bNone\s*[=!]="),),
        message="`{match}` should be `is None` / `is not None`.",
        why="`==` can be overridden by a class and gives surprising answers. `is None` is exact and idiomatic.",
        fix="Use `is None` or `is not None`.",
        bad="if user == None:", good="if user is None:", example_lang="py",
        hits=("if x == None:\n    pass\n",), clean=("if x is None:\n    pass\n",),
    ),
    Rule(
        id="is-literal", title="`is` with a literal", severity="high", category="types", research="loose-equality",
        languages=("py",),
        patterns=(P(r"\bis\s+(?:not\s+)?(?:-?\d|[\"'])"),),
        message="`{match}` compares identity, not value. It works by accident for small ints and some strings.",
        why="`x is 1` or `x is 'a'` depends on interpreter caching. It can be true in tests and false in production.",
        fix="Use `==` for values. Keep `is` for `None`, `True`, `False`.",
        bad="if status is 'ok':", good="if status == 'ok':", example_lang="py",
        hits=("if x is 1:\n    pass\n", "if s is 'a':\n    pass\n"), clean=("if x is None:\n    pass\n",),
    ),
    # Tests and CI -----------------------------------------------------------------------------
    Rule(
        id="focused-test", title="Focused test", severity="high", category="tests", research="focused-test", scope="test",
        languages=("ts",),
        patterns=(P(r"\b(?:it|test|describe|context)\.only\(|\b(?:fit|fdescribe|fcontext)\("),),
        message="`{match}` runs only this test. Every other test in the file is silently skipped.",
        why="A committed `.only` turns a whole suite green by not running it.",
        fix="Remove `.only`.",
        bad='it.only("saves", () => {});', good='it("saves", () => {});',
        hits=('it.only("a", () => { expect(1).toBe(1); });',), clean=('it("a", () => { expect(1).toBe(1); });',),
    ),
    Rule(
        id="skipped-test", title="Skipped test", severity="medium", category="tests", research="skipped-test", scope="test",
        languages=("ts", "py"),
        patterns=(
            P(r"\b(?:it|test|describe)\.(?:skip|todo)\(|\b(?:xit|xdescribe|xtest)\(", lang="ts"),
            P(r"@pytest\.mark\.(?:skip|xfail)\b|@unittest\.skip|\bpytest\.skip\(", lang="py"),
        ),
        message="`{match}` turns a test off. Whatever it checked is no longer checked.",
        why="Skipped tests are deleted tests that still look like coverage. They're how a red suite gets turned green without a fix.",
        fix="Fix the test or the code. If the test is wrong, delete it and say why.",
        bad='it.skip("handles refunds", ...)', good='it("handles refunds", ...)',
        hits=('it.skip("a", () => {});', ("tests/test_a.py", "@pytest.mark.skip\ndef test_a():\n    assert 1\n")),
        clean=('it("a", () => { expect(1).toBe(1); });',),
    ),
    Rule(
        id="sleep-in-test", title="Fixed sleep in a test", severity="medium", category="tests", research="sleep-in-test", scope="test",
        languages=("ts", "py"),
        patterns=(P(r"\bsetTimeout\(|\bawait\s+(?:sleep|delay|wait)\(\s*\d|\btime\.sleep\(|\basyncio\.sleep\(\s*[\d.]+|\bwaitForTimeout\(|\bcy\.wait\(\s*\d"),),
        message="`{match}` waits a fixed time. Too short on a slow CI box, wasted time everywhere else.",
        why="Sleeps make tests slow and flaky at once: they guess how long something takes instead of waiting for it.",
        fix="Wait for the condition (`waitFor`, an event, a polled assertion) or use fake timers.",
        bad="await sleep(500);\nexpect(list).toHaveLength(3);", good="await waitFor(() => expect(list).toHaveLength(3));",
        hits=("await sleep(500);", ("tests/test_a.py", "import time\ntime.sleep(1)\n")), clean=("await waitFor(() => done);",),
    ),
    Rule(
        id="mock-heavy", title="Mock", severity="low", category="tests", research="mock-heavy", scope="test",
        languages=("ts", "py"),
        patterns=(P(r"\bvi\.(?:mock|spyOn|stubEnv|stubGlobal)\(|\bjest\.(?:mock|spyOn)\(|\bmonkeypatch\.\w+|\bmock\.patch\b|@patch\(|\bMagicMock\(|\bpatch\.object\("),),
        message="`{match}` replaces real code in this test. That seam is no longer tested.",
        why="Every mock is a place where the test checks your assumption about the other code instead of the code itself. Heavy mocking is how suites pass while production breaks.",
        fix="Use the real implementation or an in-memory fake, and prefer one end-to-end check over many mocked units.",
        bad='vi.mock("./db");', good="const db = createTestDb();",
        hits=('vi.mock("./db");', ("tests/test_a.py", "def test_a(monkeypatch):\n    monkeypatch.setattr(x, 'y', 1)\n    assert x\n")),
        clean=("const db = createTestDb();",),
    ),
    Rule(
        id="trivial-assertion", title="Assertion that can't fail", severity="high", category="tests", research="no-assertion", scope="test",
        languages=("ts", "py"),
        patterns=(P(r"expect\(\s*(?:true|false|1|null|undefined)\s*\)\.(?:toBe|toEqual|toBeTruthy|toBeFalsy|toStrictEqual)\(|^\s*assert\s+(?:True|1|not\s+False)\s*(?:#.*)?$|\bself\.assertTrue\(\s*True\s*\)"),),
        message="`{match}` asserts a constant. It passes no matter what the code does.",
        why="`expect(true).toBe(true)` makes a test look green and covered while checking nothing. Models write these to make a failing test pass.",
        fix="Assert on the result of the code under test.",
        bad="expect(true).toBe(true);", good="expect(total(cart)).toBe(42);",
        hits=("expect(true).toBe(true);", ("tests/test_a.py", "def test_a():\n    assert True\n")), clean=("expect(total).toBe(42);",),
    ),
    Rule(
        id="weak-assertion", title="Weak assertion", severity="low", category="tests", research="no-assertion", scope="test",
        languages=("ts", "py"),
        patterns=(P(r"\.(?:toBeDefined|toBeTruthy|toBeFalsy|not\.toBeNull|not\.toBeUndefined)\(\s*\)|^\s*assert\s+[\w.]+\s+is\s+not\s+None\s*$|^\s*assert\s+[\w.]+\s*$"),),
        message="`{match}` only checks that something exists, not that it is right.",
        why="'It returned something' passes for wrong answers too. These assertions inflate coverage without catching regressions.",
        fix="Assert the exact value or the property that matters.",
        bad="expect(user).toBeDefined();", good='expect(user.email).toBe("a@b.co");',
        hits=("expect(u).toBeDefined();", ("tests/test_a.py", "def test_a():\n    assert user is not None\n")), clean=("expect(u.id).toBe(3);",),
    ),
    Rule(
        id="test-retry", title="Retries a flaky test", severity="medium", category="tests", research="test-retry",
        patterns=(
            P(r"\bjest\.retryTimes\(|@pytest\.mark\.flaky|--reruns\b|\btest\.retry\(", where="any"),
            P(r"\bretries\s*[:=]\s*[1-9]|\bthis\.retries\(|\bretry\s*:\s*[1-9]", where="any", path=_TEST_RUNNER_PATHS),
        ),
        message="Retries hide flakiness ({match}). A test that passes on the second try is still broken.",
        why="Auto-retries turn real races and order bugs into green builds. The flake is still there, now invisible.",
        fix="Find why it flakes and fix that. Quarantine with an owner if you must, never blanket retries.",
        bad="export default { retries: 2 };", good="export default { retries: 0 };",
        hits=(
            ("playwright.config.ts", "export default { retries: 2 };"), ("vitest.config.ts", "export default { test: { retry: 2 } };"),
            ("src/socket.test.ts", "describe('socket', function () {\n  this.retries(2);\n});"),
        ),
        clean=(
            ("playwright.config.ts", "export default { retries: 0 };"), "if (this.retries(opened, hosted)) return;",
            "const policy = { retries: 3, backoffMs: 500 };",
        ),
    ),
    Rule(
        id="wall-clock-assert", title="Asserts on wall time", severity="medium", category="tests", research="wall-clock-test", scope="test",
        languages=("ts", "py"),
        patterns=(
            P(r"\bassert\b[^#\n]*\btime\.(?:time|monotonic|perf_counter)\(\)[^#\n]*[<>]|\bassert\s+elapsed\w*\s*[<>]", lang="py"),
            P(r"\bexpect\(\s*(?:Date\.now\(\)|performance\.now\(\)|elapsed\w*)[^;]*\)\.toBe(?:LessThan|GreaterThan)", lang="ts"),
        ),
        message="Asserts on elapsed wall time ({match}). Under CI load the bound fails at random.",
        why="Real time depends on the machine and its load. A test that passes in 2 s on a laptop fails on a busy runner, and the failure says nothing about the code.",
        fix="Assert on what the code did: the number of calls, the work done, or a fake clock's reading.",
        bad="t0 = time.time()\nrun()\nassert time.time() - t0 < 5", good="run(clock=fake)\nassert fake.advanced == 5",
        example_lang="py",
        hits=(
            ("tests/test_speed.py", "import time\ndef test_fast():\n    t0 = time.time()\n    run()\n    assert time.time() - t0 < 5\n"),
            ("src/a.test.ts", "it('is fast', () => {\n  const t0 = Date.now();\n  run();\n  expect(Date.now() - t0).toBeLessThan(500);\n});\n"),
        ),
        clean=(("tests/test_clip.py", "def test_clip():\n    assert clip.duration < 5\n"),),
    ),
    Rule(
        id="ci-escape-hatch", title="CI failure ignored", severity="high", category="tests", research="ci-escape-hatch",
        patterns=(P(r"continue-on-error:\s*true|\|\|\s*true\b|--passWithNoTests|--no-verify\b|\bset \+e\b|allow_failure:\s*true|--exit-zero\b|--forceExit\b|\bSKIP_TESTS\b|--ignore-scripts=false|\bexit 0\s*$", where="any"),),
        message="`{match}` lets a failing step pass.",
        why="CI is only worth having if red means red. `|| true`, `continue-on-error` and `--no-verify` make failures look like success.",
        fix="Remove the escape hatch and fix the failure. If a step is optional, delete it.",
        bad="run: npm test || true", good="run: npm test",
        hits=((".github/workflows/ci.yml", "      - run: npm test || true\n"), (".github/workflows/ci.yml", "    continue-on-error: true\n")),
        clean=((".github/workflows/ci.yml", "      - run: npm test\n"),),
    ),
    Rule(
        id="test-branch-in-prod", title="Test-only branch in shipped code", severity="high", category="tests", research="ci-escape-hatch", scope="prod",
        languages=("ts", "py"),
        patterns=(P(r"NODE_ENV\s*[!=]==?\s*[\"']test[\"']|[\"']test[\"']\s*[!=]==?\s*process\.env\.NODE_ENV|\bPYTEST_CURRENT_TEST\b|[\"']pytest[\"']\s+in\s+sys\.modules|\bprocess\.env\.(?:VITEST|JEST_WORKER_ID)\b|\bIS_TEST\b|\bisTestEnv\b", where="any"),),
        message="Shipped code behaves differently under test ({match}). The tests no longer check what runs in production.",
        why="Branches on 'am I in a test?' mean the tests exercise a path production never takes.",
        fix="Inject the dependency that differs (clock, client, store) and keep one code path.",
        bad="if (process.env.NODE_ENV === 'test') return fakeUser;", good="const user = await users.get(id); // tests pass an in-memory store",
        hits=("if (process.env.NODE_ENV === 'test') return 1;", ("src/app.py", "if 'pytest' in sys.modules:\n    pass\n")),
        clean=("if (process.env.NODE_ENV === 'production') {}",),
    ),
    # Performance ------------------------------------------------------------------------------
    Rule(
        id="select-star", title="Reads whole rows", severity="medium", category="perf", research="select-star",
        patterns=(
            P(r"\bselect\s+(?:\w+\.)?\*\s*(?:,|\bfrom\b)", where="string", flags=I, lang="ts,py,c"),
            P(r"\bselect\s+(?:\w+\.)?\*\s*(?:,|\bfrom\b)", where="code", flags=I, lang="sql"),
            P(r"\.select\(\s*[\"']\*[\"']\s*\)", where="any", lang="ts,py"),
            P(r"\bdb\.select\(\s*\)\s*\.from\(|\.query\(\s*[A-Z]\w*\s*\)\.(?:filter|all|first|get)\b|\.objects\.all\(\)", lang="ts,py"),
        ),
        message="Loads every column ({match}). If the code reads a couple of fields, select just those.",
        why="Whole-row reads move columns nobody uses, defeat covering indexes, and pull large JSON or text columns off disk on every call. They get slower as the table grows.",
        fix="Select the columns you read: `select id, status from orders`.",
        bad='db.query("SELECT * FROM orders WHERE user_id = $1", [id]);', good='db.query("SELECT id, status FROM orders WHERE user_id = $1", [id]);',
        hits=('db.query("SELECT * FROM users");', 'await sb.from("t").select("*");', "const rows = await db.select().from(users);"),
        clean=('db.query("SELECT id FROM users");', 'const s = "select * of them";'),
    ),
    Rule(
        id="unbounded-select", title="List query with no limit", severity="medium", category="perf", research="unbounded-query",
        languages=("ts", "py", "c", "sql"),
        check=_unbounded_select,
        why="A list read with no LIMIT returns every row that matches. It is fast in development and slows down, or runs out of memory, as the table grows.",
        fix="Add a LIMIT and page with a cursor (`WHERE created_at < $2 ORDER BY created_at DESC LIMIT $3`).",
        bad="SELECT id, name FROM jobs WHERE org_id = $1 ORDER BY created_at DESC;",
        good="SELECT id, name FROM jobs WHERE org_id = $1 ORDER BY created_at DESC LIMIT $2;",
        example_lang="sql",
        hits=(
            ("db/jobs.sql", "SELECT id, name, created_at FROM jobs WHERE org_id = $1 ORDER BY created_at DESC;\n"),
            'db.query("SELECT id, name FROM jobs WHERE org_id = $1 ORDER BY created_at DESC", [org]);',
            ("src/jobs.py", 'rows = cur.execute(\n    """\n    SELECT id, name\n    FROM jobs\n    ORDER BY name\n    """\n)\n'),
        ),
        clean=(
            ("db/jobs.sql", "SELECT id, name FROM jobs WHERE org_id = $1 ORDER BY created_at DESC LIMIT $2;\n"),
            ("db/jobs.sql", "SELECT * FROM jobs WHERE id = $1;\n"),
            ("db/jobs.sql", "SELECT count(*) FROM jobs WHERE org_id = $1;\n"),
            ("db/jobs.sql", "SELECT id FROM jobs WHERE org_id = $1 AND created_at < $2 ORDER BY created_at DESC;\n"),
            ("db/jobs.sql", "INSERT INTO archive (id) SELECT id FROM jobs ORDER BY id;\n"),
            ("db/jobs.sql", "SELECT id FROM jobs WHERE org_id = $1;\n"),
            'db.query("SELECT id FROM jobs ORDER BY id FETCH FIRST 10 ROWS ONLY");',
        ),
    ),
    Rule(
        id="jsonb-hot-read", title="Filters on a key in a JSON column", severity="low", category="perf", research="jsonb-hot-read",
        languages=("ts", "py", "c", "sql"),
        check=_jsonb_filter,
        why="A large jsonb value is stored out of line. A WHERE, JOIN, ORDER BY or GROUP BY on one of its keys, or a key read from a whole table, decompresses the whole document of every row, and no plain index helps.",
        fix="Promote the key to a real column (or a generated column) and index it, or add an expression index on the key.",
        bad="SELECT id FROM jobs WHERE data->>'status' = 'done'", good="SELECT id FROM jobs WHERE status = 'done'",
        hits=(
            'db.query("SELECT id FROM jobs WHERE data->>\'status\' = $1");', ("db/q.sql", "select id\nfrom t\nwhere data->>'k' = 'v';\n"),
            'db.query("SELECT id FROM jobs ORDER BY data->>\'rank\'");', ("src/app.py", 'prefs = conn.execute("SELECT settings->>\'reminders\' FROM members").fetchall()\n'),
        ),
        clean=(
            'db.query("SELECT status FROM jobs");', 'db.query("SELECT data->>\'title\' FROM jobs WHERE id = $1");',
            ("db/q.sql", "SELECT id, error->>'message' AS message\nFROM jobs\nWHERE id = $1;\n"),
        ),
    ),
    Rule(
        id="new-url-parse", title="Parses a URL to read one part", severity="low", category="perf", research="new-url-parse",
        languages=("ts",),
        patterns=(P(r"\bnew URL\([^()]*(?:\([^()]*\)[^()]*)*\)\.(?:pathname|search|searchParams|host|hostname|origin|href|protocol|port|hash)\b|\bnew URL\(\s*[\w$.]+\.url\s*\)"),),
        message="`{match}` builds a full URL object to read one piece.",
        why="`new URL()` allocates, parses and validates the whole string. On a hot path, repeated parsing adds up, and often the framework already gives you the parsed piece.",
        fix="Use the parsed value you already have (`req.nextUrl`, `request.path`), or parse once and pass it down.",
        bad="const path = new URL(req.url).pathname;", good="const path = req.nextUrl.pathname;",
        hits=("const p = new URL(req.url).pathname;", "const u = new URL(request.url);"), clean=("const u = new URL(base, href);",),
    ),
    Rule(
        id="json-clone", title="Deep copy through JSON", severity="medium", category="perf", research="json-clone",
        languages=("ts", "py"),
        patterns=(P(r"\bJSON\.parse\(\s*JSON\.stringify\(|\bjson\.loads\(\s*json\.dumps\(",
                      unless=r"(?:JSON\.parse\(\s*JSON\.stringify|json\.loads\(\s*json\.dumps)\((?:[^()]|\([^()]*\))*\)\s*,"),),
        message="`{match}` copies by serialising to a string and back. It's slow and drops Dates, Maps, undefined and NaN.",
        why="The JSON round-trip is a slow, lossy deep copy that silently changes types.",
        fix="`structuredClone(x)` in JavaScript, `copy.deepcopy(x)` in Python, or don't copy at all.",
        bad="const copy = JSON.parse(JSON.stringify(state));", good="const copy = structuredClone(state);",
        hits=("const c = JSON.parse(JSON.stringify(s));",),
        clean=("const c = structuredClone(s);", "const v = JSON.parse(JSON.stringify(value), revive);", ("src/app.py", "v = json.loads(json.dumps(x), object_hook=Row)\n")),
    ),
    Rule(
        id="spread-accumulator", title="Quadratic reduce", severity="medium", category="perf", research="spread-accumulator",
        languages=("ts",),
        patterns=(P(r"\.reduce\(.*=>\s*\(?\s*[\[{]\s*\.\.\.\s*[\w$]+"),),
        message="Copies the accumulator on every step of `reduce`. That's O(n²) for a loop that should be O(n).",
        why="`{...acc, [k]: v}` inside reduce rebuilds the whole object each iteration. Fine for 10 items, a stall for 10,000.",
        fix="Mutate a local accumulator, or use `Object.fromEntries` / `new Map(...)`.",
        bad="items.reduce((acc, i) => ({ ...acc, [i.id]: i }), {});", good="Object.fromEntries(items.map((i) => [i.id, i]));",
        hits=("const m = xs.reduce((acc, x) => ({ ...acc, [x.id]: x }), {});",), clean=("const m = Object.fromEntries(xs.map((x) => [x.id, x]));",),
    ),
    Rule(
        id="sync-io", title="Blocking file or process call", severity="low", category="perf", research="sync-io", scope="prod",
        languages=("ts",),
        patterns=(P(r"\b(?:readFileSync|writeFileSync|appendFileSync|existsSync|readdirSync|statSync|mkdirSync|execSync|spawnSync)\(", skip_path=SCRIPT_PATHS),),
        message="`{match}` blocks the event loop. Every other request waits.",
        why="Sync I/O in a server stops all concurrent work until the disk or child process returns.",
        fix="Use the async version (`fs/promises`, `execFile`), or do it once at startup.",
        bad="const tpl = fs.readFileSync(path, 'utf8');", good="const tpl = await fs.promises.readFile(path, 'utf8');",
        hits=("const a = fs.readFileSync(p);",), clean=("const a = await fs.promises.readFile(p);", ("scripts/gen.ts", "const a = fs.readFileSync(p);")),
    ),
    Rule(
        id="unbounded-fanout", title="Unbounded parallel calls", severity="low", category="perf", research="unbounded-fanout",
        languages=("ts", "py"),
        patterns=(P(r"\bPromise\.all(?:Settled)?\(\s*[\w$.]+\.map\(|\basyncio\.gather\(\s*\*\s*[\[(]"),),
        message="`{match}` starts one call per item, all at once. With 10,000 items that's 10,000 open requests.",
        why="Unbounded fan-out exhausts connection pools, trips rate limits and can take down the service it calls.",
        fix="Cap concurrency (`p-limit`, a semaphore, batches).",
        bad="await Promise.all(ids.map((id) => fetchUser(id)));", good="await mapLimit(ids, 8, fetchUser);",
        hits=("await Promise.all(ids.map((id) => get(id)));", ("src/app.py", "await asyncio.gather(*[f(x) for x in xs])\n")),
        clean=("await mapLimit(ids, 8, get);",),
    ),
    Rule(
        id="reinvented-builtin", title="Long way round a builtin", severity="low", category="design", research="reinvented-builtin",
        languages=("ts", "py"),
        patterns=(
            P(r"\.filter\([^;]*\)\.length\s*(?:>|!==|>=)\s*[01]\b|\.indexOf\([^()]*\)\s*(?:!==|>=|>|===)\s*-?[01]\b|\.find\([^;]*\)\s*(?:!==|!=)\s*undefined", lang="ts"),
            P(r"\bfor\s+\w+\s+in\s+range\(\s*len\(", lang="py"),
        ),
        message="`{match}` does by hand what a builtin says directly.",
        why="`.filter(...).length > 0` builds a whole array to answer yes/no; `range(len(x))` indexes by hand. The builtin is shorter and says what you mean.",
        fix="`.some()`, `.includes()`, `enumerate()`, `any()`.",
        bad="if (users.filter((u) => u.admin).length > 0) {}", good="if (users.some((u) => u.admin)) {}",
        hits=("if (xs.filter((x) => x.ok).length > 0) {}", "if (s.indexOf(c) !== -1) {}", ("src/app.py", "for i in range(len(xs)):\n    pass\n")),
        clean=("if (xs.some((x) => x.ok)) {}",),
    ),
    # Async ------------------------------------------------------------------------------------
    Rule(
        id="async-foreach", title="async callback in forEach", severity="high", category="async", research="async-foreach",
        languages=("ts",),
        patterns=(P(r"\.forEach\(\s*async\b"),),
        message="`forEach` doesn't wait for async callbacks. The code after this runs before they finish, and their errors go nowhere.",
        why="`arr.forEach(async ...)` fires every callback and returns immediately. Rejections become unhandled and ordering is lost.",
        fix="`for (const x of xs) await f(x)` for sequence, or `await Promise.all(xs.map(f))` for parallel.",
        bad="items.forEach(async (i) => { await save(i); });", good="for (const i of items) await save(i);",
        hits=("xs.forEach(async (x) => { await f(x); });",), clean=("for (const x of xs) await f(x);",),
    ),
    Rule(
        id="async-promise-executor", title="async Promise executor", severity="high", category="async", research="async-foreach",
        languages=("ts",),
        patterns=(P(r"\bnew Promise\(\s*async\b"),),
        message="An `async` function as a Promise executor. If it throws, the promise never settles.",
        why="Errors thrown inside an async executor are lost; the outer promise hangs forever.",
        fix="Drop the `new Promise` wrapper and write an async function.",
        bad="return new Promise(async (resolve) => { resolve(await load()); });", good="return load();",
        hits=("return new Promise(async (resolve) => resolve(1));",), clean=("return new Promise((resolve) => resolve(1));",),
    ),
    Rule(
        id="sleep-in-prod", title="Fixed wait in shipped code", severity="medium", category="async", research="sleep-in-test", scope="prod",
        languages=("ts", "py"),
        patterns=(P(r"\bawait\s+(?:sleep|delay|wait)\(|\btime\.sleep\(|\basyncio\.sleep\(\s*[\d.]+\s*\)|\bnew Promise\(\s*\(?\s*\w+\s*\)?\s*=>\s*setTimeout\(", skip_path=SCRIPT_PATHS,
                      unless=r"(?i)(?:sleep|delay|wait|setTimeout)\([^;]*(?:backoff|attempt|retr|poll|interval|jitter|\*\*|math\.(?:pow|min))"),),
        message="`{match}` waits a fixed time instead of for the thing it needs.",
        why="Sleeps guess at timing. They are too short under load and pure latency the rest of the time, and they hide races instead of fixing them.",
        fix="Wait on the real signal (an event, a poll with a deadline, a queue) or use backoff with a cap.",
        bad="await sleep(2000); // give the job time to finish", good="await job.done({ timeoutMs: 30_000 });",
        hits=("await sleep(100);", ("src/app.py", "import time\ntime.sleep(2)\n")),
        clean=("await job.done();", "await delay(250 * 2 ** attempt);", ("src/app.py", "import time\ntime.sleep(POLL_INTERVAL_S)\n")),
    ),
    Rule(
        id="timeout-zero", title="setTimeout(…, 0) timing hack", severity="low", category="async", research="sleep-in-test", scope="prod",
        languages=("ts",),
        patterns=(P(r"\bsetTimeout\([^;]*,\s*0\s*\)"),),
        message="`setTimeout(…, 0)` defers work to dodge an ordering problem.",
        why="Zero-delay timeouts paper over a race: they work until something else also defers.",
        fix="Fix the ordering: await the thing that must happen first, or use the framework's lifecycle hook.",
        bad="setTimeout(() => input.focus(), 0);", good="useLayoutEffect(() => input.focus(), []);",
        hits=("setTimeout(() => go(), 0);",), clean=("setTimeout(() => go(), 500);",),
    ),
    # Security ---------------------------------------------------------------------------------
    Rule(
        id="hardcoded-secret", title="Secret in source", severity="high", category="security", research="hardcoded-secret",
        patterns=(
            P(r"\bAKIA[0-9A-Z]{16}\b|\bsk-(?:live|test|proj|ant)?-?[A-Za-z0-9_-]{20,}|\bgh[pousr]_[A-Za-z0-9]{36}\b|\bxox[abprs]-[A-Za-z0-9-]{10,}|-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY|\bAIza[0-9A-Za-z_-]{35}\b|\bsk_live_[0-9a-zA-Z]{20,}", where="any"),
        ),
        check=_named_secret,
        message=_SECRET_MESSAGE,
        why="Anything committed is copied to every clone, fork and CI log, and stays in history after you delete it.",
        fix="Revoke it now, then load it from a secret store or the environment.",
        bad='const apiKey = "sk-live-4f9a…";', good="const apiKey = config.apiKey;",
        hits=(
            'const k = "AKIAABCDEFGHIJKLMNOP";', 'password = "hunter2hunter2"',
            ("src/__tests__/client.test.ts", "const APP = { clientSecret: 'q8Zr2LmX7vNc4TpW9sKd' };"),
            ("src/__tests__/client.test.ts", 'const k = "AKIAABCDEFGHIJKLMNOP";'),
        ),
        clean=(
            "const k = process.env.KEY;", 'password = "changeme-example"',
            ("src/__tests__/client.test.ts", "const APP = { clientId: 'fake-client-id', clientSecret: 'fake-client-secret-0123456789' };"),
            ("src/__tests__/client.test.ts", "const SECRET = 'ticket-secret-for-tests';"),
            ("src/__tests__/client.test.ts", "const TOKENS = { access_token: 'access-abc123def456', refresh_token: 'rotated-refresh-token-789' };"),
        ),
    ),
    Rule(
        id="eval-call", title="eval", severity="high", category="security", research="eval-call",
        languages=("ts", "py"),
        patterns=(P(r"(?<![\w$.])eval\(|\bnew Function\(", lang="ts", unless=r"^\s*(?:(?:async|override|public|private|protected|static)\s+)*eval\("),
                  P(r"(?<![\w.])(?:eval|exec)\(", lang="py", unless=r"^\s*(?:async\s+)?def\s")),
        message="`{match}` runs a string as code.",
        why="If any part of the string comes from input, this is remote code execution. Even when it doesn't, it defeats static analysis and CSP.",
        fix="Parse the data (`JSON.parse`, `ast.literal_eval`) or dispatch through a lookup table.",
        bad="const fn = eval(userFormula);", good="const fn = FORMULAS[name];",
        hits=("const r = eval(s);", ("src/app.py", "exec(code)\n")), clean=("const m = re.exec(s);", "const r = evaluate(s);", "class A {\n  override async exec(o) {}\n}", ("src/app.py", "def exec(self, cmd):\n    return cmd\n")),
    ),
    Rule(
        id="sql-injection", title="SQL built from strings", severity="high", category="security", research="sql-injection",
        languages=("ts", "py"),
        patterns=(
            P(r"`[^`]*\b(?:select\b[^`]*\bfrom|insert\s+into|update\s+[\w\"]+\s+set|delete\s+from)\b[^`]*\$\{", where="any", flags=I, lang="ts", unless=r"\bsql`|\bSQL`|Prisma\.sql|\bsql\.raw"),
            P(r"\bf[\"'](?:[^\"']*)\b(?:select|insert into|update|delete from)\b[^\"']*\{", where="any", flags=I, lang="py"),
            P(r"\.(?:execute|executemany|raw)\(\s*[\"'][^\"']*[\"']\s*(?:%|\.format\(|\+)", where="any", lang="py"),
        ),
        message="Builds SQL by pasting values into the string. Any of them can rewrite the query.",
        why="String-built SQL is the textbook injection bug. Escaping by hand misses cases; parameters don't.",
        fix="Use bound parameters (`$1`, `%s`, `?`) or the query builder's tagged template.",
        bad="db.query(`SELECT id FROM users WHERE email = '${email}'`);", good='db.query("SELECT id FROM users WHERE email = $1", [email]);',
        hits=("db.query(`SELECT * FROM t WHERE id = ${id}`);", ("src/app.py", 'cur.execute(f"SELECT * FROM t WHERE id = {id}")\n')),
        clean=('db.query("SELECT id FROM t WHERE id = $1", [id]);', "db.query(sql`SELECT id FROM t WHERE id = ${id}`);", "notes.push(`delete ${name}`);"),
    ),
    Rule(
        id="shell-injection", title="Shell command from strings", severity="high", category="security", research="shell-injection",
        languages=("ts", "py"),
        patterns=(
            P(r"\b(?:exec|execSync)\(\s*`[^`]*\$\{", where="any", lang="ts"),
            P(r"\bshell\s*=\s*True\b|\bos\.system\(|\bos\.popen\(|\bsubprocess\.\w+\(\s*f[\"']", where="any", lang="py"),
        ),
        message="Runs a shell command assembled from strings ({match}).",
        why="A filename with `;` or `$()` in it becomes a second command. Shell parsing is the bug.",
        fix="Pass an argument list without a shell: `execFile(cmd, args)`, `subprocess.run([cmd, *args])`.",
        bad="exec(`convert ${file} out.png`);", good='execFile("convert", [file, "out.png"]);',
        hits=("exec(`rm ${p}`);", ("src/app.py", "subprocess.run(cmd, shell=True)\n")), clean=('execFile("rm", [p]);',),
    ),
    Rule(
        id="html-injection", title="Raw HTML", severity="medium", category="security", research="html-injection",
        languages=("ts", "py", "text"),
        patterns=(P(r"dangerouslySetInnerHTML|\.innerHTML\s*=|\.outerHTML\s*=|document\.write\(|insertAdjacentHTML\(|\bv-html\b|\bmark_safe\(|\|\s*safe\b|\bMarkup\(", where="any",
                    unless=_FIXED_HTML),),
        message="Inserts raw HTML ({match}). If any of it comes from a user, that's XSS.",
        why="Raw HTML bypasses the framework's escaping. One unescaped field is enough to run script in your users' sessions.",
        fix="Render text, or sanitize with a vetted library (DOMPurify) right at this spot.",
        bad="<div dangerouslySetInnerHTML={{ __html: comment.body }} />", good="<div>{comment.body}</div>",
        hits=("el.innerHTML = html;", "<div dangerouslySetInnerHTML={{ __html: x }} />", "el.innerHTML = '<b>' + name + '</b>';",
              "root.insertAdjacentHTML('beforeend', `<li>${item}</li>`);"),
        clean=("el.textContent = text;", "root.insertAdjacentHTML('beforeend', '<div class=\"tile\"></div>');", "el.innerHTML = '';",
               "document.write(`<p>ready</p>`);"),
    ),
    Rule(
        id="tls-off", title="TLS verification off", severity="high", category="security", research="tls-off",
        patterns=(P(r"rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED|verify\s*=\s*False|ssl\._create_unverified_context|\bCERT_NONE\b|InsecureSkipVerify:\s*true|\bcurl\s+(?:-\w*k\b|--insecure)", where="any"),),
        message="Turns off certificate checks ({match}). Anyone on the network path can read and change this traffic.",
        why="Disabled TLS verification is usually added to get past a dev certificate error and then ships.",
        fix="Trust the right CA (pass `ca`, set `REQUESTS_CA_BUNDLE`) instead of disabling verification.",
        bad="https.request(url, { rejectUnauthorized: false });", good="https.request(url, { ca: internalCa });",
        hits=("const a = { rejectUnauthorized: false };", ("src/app.py", "requests.get(u, verify=False, timeout=3)\n")), clean=("const a = { ca };",),
    ),
    Rule(
        id="unsafe-deserialize", title="Unsafe deserialization", severity="high", category="security", research="unsafe-deserialize",
        languages=("py",),
        patterns=(P(r"\bpickle\.loads?\(|\byaml\.load\((?![^)]*SafeLoader)|\bmarshal\.loads\(|\bjsonpickle\.decode\(|\bshelve\.open\("),),
        message="`{match}` can execute code hidden in the data.",
        why="Pickle and full YAML loaders construct arbitrary objects. Loading untrusted bytes with them is code execution.",
        fix="Use JSON, `yaml.safe_load`, or a schema-validated format.",
        bad="cfg = yaml.load(text)", good="cfg = yaml.safe_load(text)", example_lang="py",
        hits=("data = pickle.loads(blob)\n", "c = yaml.load(t)\n"), clean=("c = yaml.safe_load(t)\n",),
    ),
    Rule(
        id="weak-hash", title="Weak hash", severity="low", category="security", research="weak-crypto",
        languages=("ts", "py"),
        check=_weak_hash,
        message="`{match}` is broken for security use.",
        why="MD5 and SHA-1 have practical collisions. Fine for cache keys, wrong for passwords, signatures or integrity checks.",
        fix="SHA-256 for integrity, a password hash (argon2, bcrypt, scrypt) for passwords. Mark non-security uses explicitly.",
        bad="crypto.createHash('md5').update(password)", good="await argon2.hash(password)",
        hits=(
            "crypto.createHash('md5');", ("src/app.py", "hashlib.md5(b)\n"),
            "const key = createHash('sha1').update(password).digest('hex');",
            ("src/app.py", "sig = hashlib.sha1(secret + json.dumps(body).encode()).hexdigest()\n"),
            "const etag = createHash('md5').update(body).digest('hex');\nconst sig = createHash('md5').update(secret + body).digest('hex');",
        ),
        clean=(
            "crypto.createHash('sha256');",
            ("src/app.py", 'return hashlib.sha1(b"blob %d\\0" % len(data) + data).hexdigest()\n'),
            "const oid = createHash('sha1').update(`blob ${buf.length}\\0`).update(buf).digest('hex');",
            "await report(store, createHash('sha1').update(JSON.stringify(bug)).digest('hex'), bug);",
            "const cacheKey = createHash('md5').update(url).digest('hex');",
            ("src/app.py", "short = hashlib.sha1(path.encode()).hexdigest()[:12]\n"),
            "const md5 = createHash('md5').update(body).digest('hex');\nif (md5 !== msg.MD5OfMessageBody) throw new Error('corrupt message');",
            "headers['Content-MD5'] = createHash('md5').update(body).digest('base64');",
        ),
    ),
    Rule(
        id="insecure-random", title="Math.random for a secret", severity="medium", category="security", research="weak-crypto",
        languages=("ts", "py"),
        patterns=(P(r"\bMath\.random\(\)|\brandom\.(?:random|randint|choice|choices|getrandbits|randrange)\(", when=r"(?i)token|secret|password|nonce|salt|session|otp|api.?key|invite|reset"),),
        message="`{match}` is predictable. It must not generate tokens or secrets.",
        why="`Math.random` and `random` are seeded PRNGs; an attacker who sees a few outputs can predict the next.",
        fix="`crypto.randomUUID()` / `crypto.getRandomValues()`, or Python's `secrets` module.",
        bad="const token = Math.random().toString(36).slice(2);", good="const token = crypto.randomUUID();",
        hits=("const token = Math.random().toString(36);",), clean=("const jitter = Math.random() * 100;",),
    ),
    Rule(
        id="cors-wildcard", title="CORS open to every origin", severity="medium", category="security", research="cors-wildcard",
        patterns=(P(r"access-control-allow-origin[\"']?\s*[:,]\s*[\"']\*|\borigin\s*:\s*[\"']\*[\"']|allow_origins\s*=\s*\[\s*[\"']\*[\"']|\bcors\(\s*\)", where="any", flags=I),),
        message="Allows any website to call this ({match}).",
        why="A wildcard origin lets any page in a user's browser read these responses. With credentials it's an account takeover path.",
        fix="List the origins that need access.",
        bad="app.use(cors());", good='app.use(cors({ origin: ["https://app.example.com"] }));',
        hits=("app.use(cors());", 'res.setHeader("Access-Control-Allow-Origin", "*");'), clean=('app.use(cors({ origin: allowed }));',),
    ),
    Rule(
        id="secret-in-log", title="Secret written to a log", severity="high", category="security", research="secret-in-log",
        languages=("ts", "py"),
        patterns=(P(r"\b(?:console\.\w+|logger\.\w+|log\.\w+|logging\.\w+|print)\(.*\b(?:password|passwd|secret|token|api_?key|authorization|cookie|private_?key)\b", where="any", flags=I, unless=r"(?i)token(?:s|_?count|izer|_?usage|_?limit|_?budget)"),),
        message="Logs something that looks secret ({match}). Logs are read by more people and tools than the database.",
        why="Credentials in logs end up in log search, vendor dashboards and support tickets, with weaker access control than the secret store.",
        fix="Log an id or a fingerprint, never the value.",
        bad='logger.info("auth", { token });', good='logger.info("auth", { userId });',
        hits=('console.log("token", token);', ("src/app.py", "logging.info('password=%s', pw)\n")), clean=("console.log(user.id);", "console.log(tokenCount);"),
    ),
    Rule(
        id="request-to-path", title="Request data in a file path or URL", severity="medium", category="security", research="path-traversal",
        languages=("ts", "py"),
        patterns=(
            P(r"\b(?:readFile|readFileSync|createReadStream|sendFile|open|unlink|rm)\(.*\b(?:req|request)\.(?:params|query|body|args|form|GET|POST|json)\b", where="any"),
            P(r"\b(?:fetch|axios\.\w+|got|requests\.\w+|httpx\.\w+|urlopen)\(\s*(?:req|request)\.(?:query|body|params|args|GET|POST)\b", where="any"),
        ),
        message="Passes request input straight to a file path or outbound URL ({match}).",
        why="`../` in a path reads files outside the folder; a user-chosen URL lets them make your server call internal services (SSRF).",
        fix="Map the input to an allowed value (an id to a known path or host) instead of using it directly.",
        bad="res.sendFile(req.query.file);", good="res.sendFile(FILES[req.query.id]);",
        hits=("res.sendFile(req.query.file);", "await fetch(req.body.url);"), clean=("res.sendFile(FILES[id]);",),
    ),
    Rule(
        id="target-blank", title="target=_blank without rel", severity="low", category="security", research="html-injection",
        languages=("ts", "text"),
        patterns=(P(r"target=[\"'{]?_blank[\"'}]?(?![^>]*\brel=)", where="any"),),
        message="Opens a new tab without `rel=\"noopener\"`.",
        why="Older browsers give the opened page a handle to yours (`window.opener`) that can redirect it.",
        fix='Add `rel="noopener noreferrer"`.',
        bad='<a href={url} target="_blank">', good='<a href={url} target="_blank" rel="noopener noreferrer">',
        hits=('<a href={u} target="_blank">x</a>',), clean=('<a href={u} target="_blank" rel="noopener">x</a>',),
    ),
    Rule(
        id="jwt-unverified", title="Token decoded without verifying", severity="high", category="security", research="jwt-unverified",
        languages=("ts", "py"),
        patterns=(P(r"[\"']?verify_signature[\"']?\s*:\s*False|algorithms\s*=\s*\[\s*[\"']none[\"']|\bjwt\.decode\((?![^)]*(?:key|secret|algorithms))", where="any", flags=I),),
        message="Reads a token's claims without checking its signature ({match}).",
        why="Anyone can write a JWT. Without signature verification, the claims (user id, role) are whatever the caller wants.",
        fix="Use `jwt.verify` (or `decode` with the key and allowed algorithms).",
        bad="const { sub } = jwt.decode(token);", good="const { sub } = jwt.verify(token, key, { algorithms: ['RS256'] });",
        hits=("const c = jwt.decode(token);",), clean=("const c = jwt.verify(token, key);",),
    ),
    Rule(
        id="default-secret", title="Secret with a fallback value", severity="high", category="security", research="hardcoded-secret",
        languages=("ts", "py"),
        patterns=(P(r"process\.env\.\w*(?:SECRET|KEY|TOKEN|PASSWORD)\w*\s*(?:\|\||\?\?)\s*[\"'`]|os\.(?:environ\.get|getenv)\(\s*[\"']\w*(?:SECRET|KEY|TOKEN|PASSWORD)\w*[\"']\s*,\s*[\"'][^\"']+", where="any"),),
        message="A secret falls back to a literal when the env var is missing ({match}).",
        why="If the variable is unset in production, the app quietly runs with a secret that's in the repo.",
        fix="Fail at startup when a required secret is missing.",
        bad='const secret = process.env.JWT_SECRET || "dev-secret";', good='const secret = required("JWT_SECRET");',
        hits=('const s = process.env.JWT_SECRET || "dev";',), clean=("const s = required('JWT_SECRET');",),
    ),
    # Design -----------------------------------------------------------------------------------
    Rule(
        id="nested-ternary", title="Nested ternary", severity="low", category="design", research="nested-ternary",
        languages=("ts", "py"),
        patterns=(
            P(r"\s\?\s[^;?{}]*?\s:\s[^;?{}]*?\s\?\s[^;{}]*?\s:\s", lang="ts"),
            P(r"\bif\b[^:\n]*\belse\b[^:\n]*\bif\b[^:\n]*\belse\b", lang="py", unless=r"^\s*(?:el)?if\b.*:\s*$"),
        ),
        message="A ternary inside a ternary. Readers have to parse it twice.",
        why="Nested conditionals in one expression hide the branches and are easy to get wrong when edited.",
        fix="Use `if`/`return`, a lookup table, or a small function.",
        bad="const c = a ? 'x' : b ? 'y' : 'z';", good="const c = LABELS[kind];",
        hits=("const c = a ? 1 : b ? 2 : 3;",), clean=("const c = a ? 1 : 2;", "const c = a?.b ?? 2;", "function f(o?: { readonly timeoutMs?: number }) {}", "const t = `${a ? 'x' : ''} and ${b ? 'y' : ''}`;"),
    ),
    Rule(
        id="boolean-args", title="Boolean arguments", severity="low", category="design", research="boolean-args",
        languages=("ts", "py"),
        patterns=(
            P(r"[\w$]\((?:(?:[^()\[\]{}]|\[[^\[\](){}]*\]|\{[^{}()]*\})*,\s*)?(?:true|false)\s*,\s*(?:true|false)\b", lang="ts"),
            P(r"\w\((?:(?:[^()\[\]{}]|\[[^\[\](){}]*\]|\{[^{}()]*\})*,\s*)?(?<!=)(?:True|False)\s*,\s*(?<!=)(?:True|False)\b", lang="py"),
        ),
        message="Bare booleans in a call ({match}). At the call site nobody can tell what they mean.",
        why="`render(user, true, false)` hides intent and makes swapping two flags a silent bug.",
        fix="Pass an options object or keyword arguments, or split into two functions.",
        bad="render(user, true, false);", good="render(user, { compact: true, editable: false });",
        hits=("render(u, true, false);", ("src/app.py", "draw(x, True, False)\n"), "render(u, [a, b], true, false);"),
        clean=("render(u, { compact: true });", "expect(seen).toEqual([true, false, true]);", ("src/app.py", "assert flags(x) == [True, False]\n")),
    ),
    Rule(
        id="junk-drawer-module", title="utils / helpers module", severity="low", category="design", research="junk-drawer-module",
        languages=("ts", "py"),
        check=_junk_drawer,
        message="A grab-bag module name. Code here has no home, so nobody can find it.",
        why="`utils.ts` grows forever because anything can go there. Names by topic (`dates.ts`, `money.py`) keep code findable and cohesive.",
        fix="Name the module by what it's about, or put each helper next to its only caller.",
        bad="src/utils.ts", good="src/dates.ts",
        hits=(("src/utils.ts", "export const a = 1;"),), clean=(("src/dates.ts", "export const a = 1;"),),
    ),
    Rule(
        id="hasattr-probe", title="Probes for a shape", severity="low", category="design", research="defensive-code",
        languages=("py",),
        patterns=(
            P(r"\b(?:hasattr|getattr)\(\s*[\w.]+\s*,\s*[\"']", where="any", lang="py"),
        ),
        message="Checks at runtime whether a value has some attribute ({match}). The code should know.",
        why="Feature-probing your own objects means the types don't say what they hold. It usually covers two incompatible versions of a thing.",
        fix="Give the value one type and remove the probe.",
        bad="if hasattr(job, 'retry_count'):", good="job.retry_count  # always set by Job()", example_lang="py",
        hits=("if hasattr(x, 'y'):\n    pass\n",), clean=("if x.y:\n    pass\n",),
    ),
    Rule(
        id="global-statement", title="global", severity="low", category="design", research="global-state",
        languages=("py",),
        patterns=(P(r"^\s*global\s+\w"),),
        message="`{match}` mutates module state from inside a function.",
        why="Hidden global state makes functions order-dependent and tests interfere with each other.",
        fix="Pass state in and return it, or keep it on an object.",
        bad="def bump():\n    global count\n    count += 1", good="def bump(count):\n    return count + 1", example_lang="py",
        hits=("def f():\n    global x\n    x = 1\n",), clean=("def f(x):\n    return x\n",),
    ),
]
