"""Find the shapes structural rules need: functions, blocks, loops, calls.

TypeScript and JavaScript are read from the lexer's code view with bracket matching, which is enough
for function bodies, loops and catch blocks. Python uses the standard `ast` module.
"""

from __future__ import annotations

import ast
import re
from dataclasses import dataclass
from functools import lru_cache

from .base import FileContext

CONTROL = re.compile(r"\b(if|for|while|switch|else|try|catch|finally|do)\b")
_JS_KEYWORDS = {"if", "for", "while", "switch", "catch", "function", "return", "with", "constructor", "super", "typeof", "await", "new"}
_FN_HEAD = re.compile(
    r"\bfunction\b\s*\*?\s*(?P<f>[\w$]*)\s*(?:<[^>()]*>)?\s*\("
    r"|(?P<a>[\w$]+)\s*(?::[^=;]{0,80})?=\s*(?:async\s+)?(?:function\b\s*\*?\s*[\w$]*\s*)?\("
    r"|(?P<b>[\w$]+)\s*(?::[^=;]{0,80})?=\s*(?:async\s+)?(?P<single>[\w$]+)\s*=>"
    r"|^[ \t]*(?:(?:public|private|protected|static|async|readonly|override|get|set)\s+)*(?P<m>[\w$]+)\s*(?:<[^>()]*>)?\s*\(",
    re.M,
)


@dataclass
class Fn:
    name: str
    head: int  # offset of the name (or `function`)
    params: str
    body_start: int  # offset of `{`, or of the expression for a bare arrow
    body_end: int  # offset just past the body
    braced: bool

    def lines(self, ctx: FileContext) -> tuple[int, int]:
        return ctx.src.line_of(self.head), ctx.src.line_of(max(self.body_end - 1, self.head))


def match_close(code: str, i: int) -> int:
    """Index just past the bracket matching the opener at `i`; len(code) if unbalanced."""
    pairs = {"(": ")", "[": "]", "{": "}"}
    stack = [pairs[code[i]]]
    j = i + 1
    n = len(code)
    while j < n and stack:
        ch = code[j]
        if ch in pairs:
            stack.append(pairs[ch])
        elif ch in ")]}":
            if ch == stack[-1]:
                stack.pop()
            else:  # unbalanced: give up rather than guess
                return n
        j += 1
    return j


def _skip_ws(code: str, i: int) -> int:
    while i < len(code) and code[i] in " \t\r\n":
        i += 1
    return i


def js_functions(ctx: FileContext) -> list[Fn]:
    return _js_functions(ctx.src.code)


@lru_cache(maxsize=256)
def _js_functions(code: str) -> list[Fn]:
    fns: list[Fn] = []
    for m in _FN_HEAD.finditer(code):
        name = m.group("f") or m.group("a") or m.group("b") or m.group("m") or "anonymous"
        if m.group("m") and name in _JS_KEYWORDS:
            continue
        if m.group("single"):
            params = m.group("single")
            arrow = m.end()
        else:
            open_paren = m.end() - 1
            close = match_close(code, open_paren)
            if close >= len(code):
                continue
            params = code[open_paren + 1 : close - 1]
            arrow = close
        i = _skip_ws(code, arrow)
        if i < len(code) and code[i] == ":":  # return type annotation
            i += 1
            depth = 0
            while i < len(code):
                ch = code[i]
                if depth == 0 and code.startswith("=>", i):
                    break
                if ch in "<([":
                    depth += 1
                elif ch in ">)]":
                    depth -= 1
                elif ch == "{":
                    if depth > 0 or code[_skip_back(code, i - 1)] in ":|&,<":
                        i = match_close(code, i)
                        continue
                    break
                elif ch == ";" and depth <= 0:
                    break
                i += 1
        i = _skip_ws(code, i)
        is_arrow = code.startswith("=>", i)
        if is_arrow:
            i = _skip_ws(code, i + 2)
        if i < len(code) and code[i] == "{":
            end = match_close(code, i)
            fns.append(Fn(name, m.start("f") if m.group("f") is not None and m.group("f") else m.start(), params, i, end, True))
        elif is_arrow and i < len(code):
            end = i
            depth = 0
            while end < len(code):
                ch = code[end]
                if ch in "([{":
                    depth += 1
                elif ch in ")]}":
                    if depth == 0:
                        break
                    depth -= 1
                elif depth == 0 and ch in ";,\n":
                    break
                end += 1
            fns.append(Fn(name, m.start(), params, i, end, False))
    return fns


def _skip_back(code: str, i: int) -> int:
    while i > 0 and code[i] in " \t\r\n":
        i -= 1
    return i


def control_depth(code: str, start: int, end: int) -> tuple[int, int]:
    """Deepest nesting of control-flow blocks between start and end, and the offset where it occurs."""
    depth, best, at = 0, 0, start
    stack: list[bool] = []
    i = start
    while i < end:
        ch = code[i]
        if ch == "{":
            k = i - 1
            while k > start and code[k] not in ";{}":
                k -= 1
            is_ctl = bool(CONTROL.search(code[k + 1 : i]))
            stack.append(is_ctl)
            if is_ctl:
                depth += 1
                if depth > best:
                    best, at = depth, i
        elif ch == "}" and stack:
            if stack.pop():
                depth -= 1
        i += 1
    return best, at


_LOOP_HEAD = re.compile(r"\b(for|while)\s*\(|\.(forEach|map|flatMap|filter|reduce|some|every|find)\(\s*(async\s*)?(\([^()]*\)|[\w$]+)\s*=>\s*\{")


def js_loop_bodies(code: str) -> list[tuple[int, int, int]]:
    """(head offset, body start, body end) for each braced loop or array-callback body."""
    out = []
    for m in _LOOP_HEAD.finditer(code):
        if m.group(1):
            close = match_close(code, m.end() - 1)
            i = _skip_ws(code, close)
            if i < len(code) and code[i] == "{":
                out.append((m.start(), i, match_close(code, i)))
        else:
            brace = m.end() - 1
            out.append((m.start(), brace, match_close(code, brace)))
    return out


def call_text(code: str, open_paren: int) -> str:
    return code[open_paren : match_close(code, open_paren)]


# Python ----------------------------------------------------------------------------------------


@lru_cache(maxsize=256)
def _py_tree(text: str) -> ast.Module | None:
    try:
        return ast.parse(text)
    except (SyntaxError, ValueError, RecursionError):
        return None


def py_tree(ctx: FileContext) -> ast.Module | None:
    return _py_tree(ctx.text) if ctx.lang == "py" else None


def py_functions(tree: ast.AST) -> list[ast.FunctionDef | ast.AsyncFunctionDef]:
    return [n for n in ast.walk(tree) if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))]


NEST = (ast.If, ast.For, ast.AsyncFor, ast.While, ast.With, ast.AsyncWith, ast.Try, ast.Match) + ((ast.TryStar,) if hasattr(ast, "TryStar") else ())


def py_depth(node: ast.AST, depth: int = 0) -> tuple[int, ast.AST]:
    best, where = depth, node
    for child in ast.iter_child_nodes(node):
        if isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef, ast.Lambda)):
            continue
        # `elif` is an If nested in orelse; it reads as the same level.
        is_elif = isinstance(node, ast.If) and isinstance(child, ast.If) and child in node.orelse and len(node.orelse) == 1
        d, w = py_depth(child, depth + (1 if isinstance(child, NEST) and not is_elif else 0))
        if d > best:
            best, where = d, w
    return best, where


def py_loops(tree: ast.AST) -> list[ast.AST]:
    return [n for n in ast.walk(tree) if isinstance(n, (ast.For, ast.AsyncFor, ast.While, ast.ListComp, ast.SetComp, ast.DictComp, ast.GeneratorExp))]


def py_names(node: ast.AST) -> set[str]:
    return {n.id for n in ast.walk(node) if isinstance(n, ast.Name)}


def py_targets(node: ast.AST) -> set[str]:
    names: set[str] = set()
    targets = node.targets if isinstance(node, ast.Assign) else [node.target] if isinstance(node, (ast.AnnAssign, ast.AugAssign)) else []
    for t in targets:
        names |= {n.id for n in ast.walk(t) if isinstance(n, ast.Name)}
    return names


def dotted(node: ast.AST) -> str:
    """`a.b.c` for an attribute chain or name; '' otherwise."""
    parts = []
    while isinstance(node, ast.Attribute):
        parts.append(node.attr)
        node = node.value
    if isinstance(node, ast.Name):
        parts.append(node.id)
        return ".".join(reversed(parts))
    return ""
