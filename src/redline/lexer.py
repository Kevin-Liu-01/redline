"""Split source text into code, string, comment and regex regions so rules can match the right one.

The lexer is deliberately small: it knows enough of each language to tell a `//` inside a string
from a real comment. It returns one mask character per source character, so every view keeps the
same offsets and line numbers as the source.

  c  code      s  string      m  comment      r  regex literal
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from functools import cached_property

LANGUAGES = {
    "ts": (".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts", ".vue", ".svelte"),
    "py": (".py", ".pyi"),
    "c": (".go", ".rs", ".java", ".kt", ".kts", ".swift", ".c", ".h", ".cc", ".cpp", ".hpp", ".cs", ".scala", ".dart", ".php", ".css", ".scss"),
    "sh": (".sh", ".bash", ".zsh", ".yml", ".yaml", ".toml", ".rb", ".tf", ".ini", ".cfg", ".env", ".dockerfile"),
    "sql": (".sql",),
    "text": (".md", ".mdx", ".txt", ".json", ".jsonc", ".html", ".svg", ".xml", ".csv", ".rst"),
}
_BY_EXT = {ext: lang for lang, exts in LANGUAGES.items() for ext in exts}
_BY_NAME = {"Dockerfile": "sh", "Makefile": "sh", ".gitignore": "sh", ".env": "sh"}

JS_REGEX_AFTER_WORD = {"return", "typeof", "case", "do", "else", "in", "of", "new", "delete", "void", "throw", "await", "yield", "instanceof"}
_RUN = re.compile(r"c+|s+|m+|r+")
_BLANK = re.compile(r"[^\n]")
_PY_STRING_START = re.compile(r"(?i)(?<![\w])(rb|br|fr|rf|r|b|f|u)?('''|\"\"\"|'|\")")


def language_of(path: str) -> str:
    name = path.rsplit("/", 1)[-1]
    if name in _BY_NAME:
        return _BY_NAME[name]
    dot = name.rfind(".")
    return _BY_EXT.get(name[dot:].lower(), "text") if dot >= 0 else "text"


def _fill(mask: list[str], start: int, end: int, kind: str) -> None:
    for i in range(start, end):
        mask[i] = kind


def _scan_string(text: str, i: int, quote: str, multiline: bool) -> int:
    """Return the index just past a string that opens at `i` with `quote`."""
    n, q = len(text), len(quote)
    j = i + q
    while j < n:
        ch = text[j]
        if ch == "\\":
            j += 2
            continue
        if text.startswith(quote, j):
            return j + q
        if ch == "\n" and not multiline:
            return j
        j += 1
    return n


def _lex_js(text: str) -> list[str]:
    mask = ["c"] * len(text)
    n = len(text)
    i = 0
    prev = ""  # last significant code character or word, for the regex-or-divide decision
    braces: list[int] = []  # one counter per open `${` in a template literal

    def scan_template(i: int) -> int:
        """Scan template text from `i` (just inside a backtick or after `}`) to its end or to `${`."""
        j = i
        while j < n:
            ch = text[j]
            if ch == "\\":
                j += 2
                continue
            if ch == "`":
                _fill(mask, i, j + 1, "s")
                return j + 1
            if ch == "$" and j + 1 < n and text[j + 1] == "{":
                _fill(mask, i, j, "s")  # `${` and its `}` stay code, so brackets balance in the code view
                braces.append(0)
                return j + 2
            j += 1
        _fill(mask, i, n, "s")
        return n

    while i < n:
        ch = text[i]
        nxt = text[i + 1] if i + 1 < n else ""
        if ch == "/" and nxt == "/":
            end = text.find("\n", i)
            end = n if end < 0 else end
            _fill(mask, i, end, "m")
            i = end
            continue
        if ch == "/" and nxt == "*":
            end = text.find("*/", i + 2)
            end = n if end < 0 else end + 2
            _fill(mask, i, end, "m")
            i = end
            continue
        if ch in "'\"":
            end = _scan_string(text, i, ch, False)
            _fill(mask, i, end, "s")
            i, prev = end, "a"
            continue
        if ch == "`":
            mask[i] = "s"
            i, prev = scan_template(i + 1), "a"
            continue
        if braces and ch == "{":
            braces[-1] += 1
        elif braces and ch == "}":
            if braces[-1] == 0:
                braces.pop()
                i = scan_template(i + 1)
                prev = "a"
                continue
            braces[-1] -= 1
        if ch == "/" and (prev == "" or prev in "(,=:[!&|?{};+-*%<>~^" or prev in JS_REGEX_AFTER_WORD):
            j, in_class = i + 1, False
            while j < n and text[j] != "\n":
                c = text[j]
                if c == "\\":
                    j += 2
                    continue
                if c == "[":
                    in_class = True
                elif c == "]":
                    in_class = False
                elif c == "/" and not in_class:
                    break
                j += 1
            if j < n and text[j] == "/":
                j += 1
                while j < n and (text[j].isalpha()):
                    j += 1
                _fill(mask, i, j, "r")
                i, prev = j, "a"
                continue
        if ch.isalpha() or ch == "_" or ch == "$":
            j = i
            while j < n and (text[j].isalnum() or text[j] in "_$"):
                j += 1
            word = text[i:j]
            prev = word if word in JS_REGEX_AFTER_WORD else "a"
            i = j
            continue
        if not ch.isspace():
            prev = ch if not (ch.isdigit() or ch in ")]") else "a"
        i += 1
    return mask


def _lex_py(text: str) -> list[str]:
    mask = ["c"] * len(text)
    n = len(text)
    i = 0
    while i < n:
        ch = text[i]
        if ch == "#":
            end = text.find("\n", i)
            end = n if end < 0 else end
            _fill(mask, i, end, "m")
            i = end
            continue
        if ch in "'\"" or (ch.isalpha() and i + 1 < n):
            m = _PY_STRING_START.match(text, i)
            if m and (i == 0 or not (text[i - 1].isalnum() or text[i - 1] == "_")):
                quote = m.group(2)
                start_quote = m.start(2)
                end = _scan_string(text, start_quote, quote, len(quote) == 3)
                _fill(mask, i, end, "s")
                i = end
                continue
        if ch.isalpha() or ch == "_":
            j = i
            while j < n and (text[j].isalnum() or text[j] == "_"):
                j += 1
            i = j
            continue
        i += 1
    return mask


def _lex_c(text: str) -> list[str]:
    mask = ["c"] * len(text)
    n = len(text)
    i = 0
    while i < n:
        ch = text[i]
        nxt = text[i + 1] if i + 1 < n else ""
        if ch == "/" and nxt == "/":
            end = text.find("\n", i)
            end = n if end < 0 else end
            _fill(mask, i, end, "m")
            i = end
        elif ch == "/" and nxt == "*":
            end = text.find("*/", i + 2)
            end = n if end < 0 else end + 2
            _fill(mask, i, end, "m")
            i = end
        elif ch == '"' or ch == "`":
            end = _scan_string(text, i, ch, ch == "`")
            _fill(mask, i, end, "s")
            i = end
        else:
            i += 1
    return mask


def _lex_hash(text: str) -> list[str]:
    mask = ["c"] * len(text)
    n = len(text)
    i = 0
    while i < n:
        ch = text[i]
        if ch == "#" and (i == 0 or text[i - 1] in " \t\n"):
            end = text.find("\n", i)
            end = n if end < 0 else end
            _fill(mask, i, end, "m")
            i = end
        elif ch in "'\"":
            end = _scan_string(text, i, ch, False)
            _fill(mask, i, end, "s")
            i = end
        else:
            i += 1
    return mask


def _lex_sql(text: str) -> list[str]:
    mask = ["c"] * len(text)
    n = len(text)
    i = 0
    while i < n:
        if text.startswith("--", i):
            end = text.find("\n", i)
            end = n if end < 0 else end
            _fill(mask, i, end, "m")
            i = end
        elif text[i] == "'":
            end = _scan_string(text, i, "'", True)
            _fill(mask, i, end, "s")
            i = end
        else:
            i += 1
    return mask


_LEXERS = {"ts": _lex_js, "py": _lex_py, "c": _lex_c, "sh": _lex_hash, "sql": _lex_sql}


@dataclass
class Source:
    """One file's text with masked views that keep the source's offsets."""

    text: str
    lang: str
    mask: str = field(init=False)

    def __post_init__(self) -> None:
        lexer = _LEXERS.get(self.lang)
        self.mask = "".join(lexer(self.text)) if lexer else "c" * len(self.text)

    @cached_property
    def _runs(self) -> list[tuple[str, int, int]]:
        return [(m.group(0)[0], m.start(), m.end()) for m in _RUN.finditer(self.mask)]

    def _view(self, keep: str, delimiters: bool = False) -> str:
        out = []
        text = self.text
        for kind, a, b in self._runs:
            seg = text[a:b]
            if kind in keep:
                out.append(seg)
            elif delimiters and kind in "sr" and b - a >= 2:
                first, last = seg[0], seg[-1]
                inner = _BLANK.sub(" ", seg[1:-1])
                out.append((first if first in "'\"`/" else " ") + inner + (last if last in "'\"`/" else " "))
            else:
                out.append(_BLANK.sub(" ", seg))
        return "".join(out)

    @cached_property
    def code(self) -> str:
        """Code only: strings, comments and regex literals become spaces, their delimiters stay."""
        return self._view("c", delimiters=True)

    @cached_property
    def comments(self) -> str:
        return self._view("m")

    @cached_property
    def strings(self) -> str:
        return self._view("s")

    @cached_property
    def regexes(self) -> str:
        return self._view("r")

    @cached_property
    def raw(self) -> str:
        return self.text

    @cached_property
    def text_only(self) -> str:
        return self._view("ms")

    def view(self, where: str) -> str:
        return {"code": self.code, "comment": self.comments, "string": self.strings, "regex": self.regexes, "any": self.raw,
                "text": self.text_only}[where] if where != "any" else self.text

    def lines(self, where: str = "any") -> list[str]:
        cache = self.__dict__.setdefault("_lines", {})
        if where not in cache:
            cache[where] = self.view(where).split("\n")
        return cache[where]

    @cached_property
    def line_starts(self) -> list[int]:
        starts = [0]
        for i, ch in enumerate(self.text):
            if ch == "\n":
                starts.append(i + 1)
        return starts

    def line_of(self, offset: int) -> int:
        """1-based line number of an offset."""
        lo, hi = 0, len(self.line_starts) - 1
        while lo < hi:
            mid = (lo + hi + 1) // 2
            if self.line_starts[mid] <= offset:
                lo = mid
            else:
                hi = mid - 1
        return lo + 1

    def col_of(self, offset: int) -> int:
        return offset - self.line_starts[self.line_of(offset) - 1]

