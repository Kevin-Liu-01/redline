"""Rules that read the shape of the code: functions, blocks, loops, calls.

Function-level findings anchor on the function's name. They count as part of the change when the
change touched any line of the function.
"""

from __future__ import annotations

import ast
import re

from .base import FileContext, Finding, Rule, finding_at, word_span
from .lexical import PY_COMMAND, SCRIPT_PATHS
from .shapes import (
    call_text,
    control_depth,
    dotted,
    js_functions,
    js_loop_bodies,
    match_close,
    py_depth,
    py_functions,
    py_loops,
    py_names,
    py_targets,
    py_tree,
)

STOP = {"the", "a", "an", "to", "of", "and", "or", "for", "in", "on", "it", "is", "be", "this", "that", "with", "by", "from", "as", "at", "we", "if", "then", "new", "all", "each"}
_SPLIT = re.compile(r"[A-Z]?[a-z]+|[A-Z]+(?![a-z])|\d+")


def _words(s: str) -> list[str]:
    return [w.lower() for w in _SPLIT.findall(s)]


def _fn_finding(ctx: FileContext, rule: str, name_line: int, last: int, name: str, msg: str, grown: bool = False) -> Finding:
    f = Finding(rule, name_line, word_span(ctx.lines[name_line - 1], name), msg, end_line=last)
    f.added = _grew(ctx, name_line, last) if grown else ctx.touched(name_line, last)
    return f


def _grew(ctx: FileContext, first: int, last: int) -> bool:
    """A size finding belongs to the change when the change wrote a real part of the function."""
    n = sum(1 for line in ctx.added if first <= line <= last)
    return n >= min(10, max(1, (last - first + 1) // 3)) or first in ctx.added


# Function size and shape ----------------------------------------------------------------------


def _own_lines(span: tuple[int, int], inner: list[tuple[int, int]]) -> int:
    """Lines of `span` outside the outermost inner spans. A factory that returns ten closures is as long as its
    own glue code; each closure is measured on its own."""
    first, last = span
    n, reach = last - first + 1, first
    for a, b in sorted(x for x in inner if first < x[0] and x[1] <= last and x != span):
        if a > reach:
            n -= b - a + 1
            reach = b
    return n


def _long_function_message(name: str, n: int, own: int, limit: int) -> str:
    if own == n:
        return f"`{name}` is {n} lines long. Past {limit}, a function usually does more than one job."
    return f"`{name}` is {n} lines long, {own} of them outside its inner functions. Past {limit}, a function usually does more than one job."


def _long_function(ctx: FileContext):
    limit = ctx.option("long-function", "max_lines", 60)
    if ctx.lang == "ts":
        fns = [fn for fn in js_functions(ctx) if fn.braced]
        spans = [fn.lines(ctx) for fn in fns]
        for fn, (first, last) in zip(fns, spans):
            n = last - first + 1
            own = _own_lines((first, last), spans) if n > limit else n
            if own > limit:
                yield _fn_finding(ctx, "long-function", first, last, fn.name, _long_function_message(fn.name, n, own, limit), grown=True)
    elif (tree := py_tree(ctx)) is not None:
        fns = py_functions(tree)
        spans = [(fn.lineno, fn.end_lineno) for fn in fns]
        for fn, (first, last) in zip(fns, spans):
            n = last - first + 1
            own = _own_lines((first, last), spans) if n > limit else n
            if own > limit:
                yield _fn_finding(ctx, "long-function", first, last, fn.name, _long_function_message(fn.name, n, own, limit), grown=True)


def _deep_nesting(ctx: FileContext):
    limit = ctx.option("deep-nesting", "max_depth", 4)
    if ctx.lang == "ts":
        code = ctx.src.code
        for fn in js_functions(ctx):
            if not fn.braced:
                continue
            depth, at = control_depth(code, fn.body_start + 1, fn.body_end - 1)
            if depth > limit:
                first, last = fn.lines(ctx)
                f = finding_at(ctx, "deep-nesting", at, at + 1, f"Control flow nests {depth} levels deep in `{fn.name}`. Each level is one more condition to hold in your head.")
                line_text = ctx.lines[f.line - 1]
                f.spans = [(len(line_text) - len(line_text.lstrip()), len(line_text.rstrip()))]
                f.added = _grew(ctx, first, last)
                yield f
    elif (tree := py_tree(ctx)) is not None:
        for fn in py_functions(tree):
            depth, node = py_depth(fn)
            if depth > limit:
                line = getattr(node, "lineno", fn.lineno)
                text = ctx.lines[line - 1]
                f = Finding("deep-nesting", line, [(len(text) - len(text.lstrip()), len(text.rstrip()))],
                            f"Control flow nests {depth} levels deep in `{fn.name}`. Each level is one more condition to hold in your head.")
                f.added = _grew(ctx, fn.lineno, fn.end_lineno)
                yield f


def _many_params(ctx: FileContext):
    limit = ctx.option("many-params", "max_params", 5)
    if ctx.lang == "ts":
        for fn in js_functions(ctx):
            params = fn.params.strip()
            if not params:
                continue
            depth, count = 0, 1
            for ch in params:
                if ch in "([{<":
                    depth += 1
                elif ch in ")]}>":
                    depth -= 1
                elif ch == "," and depth == 0:
                    count += 1
            if params.rstrip().endswith(","):
                count -= 1
            if count > limit:
                first, last = fn.lines(ctx)
                yield _fn_finding(ctx, "many-params", first, last, fn.name, f"`{fn.name}` takes {count} parameters. Callers have to remember their order.")
    elif (tree := py_tree(ctx)) is not None:
        for fn in py_functions(tree):
            args = [a for a in fn.args.posonlyargs + fn.args.args if a.arg not in ("self", "cls")] + fn.args.kwonlyargs
            positional = [a for a in fn.args.posonlyargs + fn.args.args if a.arg not in ("self", "cls")]
            if len(positional) >= ctx.option("many-positional-params", "min_positional", 8):
                yield _fn_finding(ctx, "many-positional-params", fn.lineno, fn.end_lineno, fn.name,
                                  f"`{fn.name}` takes {len(positional)} positional parameters. Two of them swapped at a call site still run.")
            elif len(positional) > limit:
                yield _fn_finding(ctx, "many-params", fn.lineno, fn.end_lineno, fn.name,
                                  f"`{fn.name}` takes {len(args)} parameters, {len(positional)} positional. Callers have to remember their order.")


def _long_file(ctx: FileContext):
    limit = ctx.option("long-file", "max_lines", 600)
    n = len(ctx.lines)
    # The old length follows from the diff alone: new lines, minus added, plus deleted.
    old_n = len(ctx.old_text.split("\n")) if ctx.old_text is not None else n - len(ctx.added) + len(ctx.deleted)
    if n > limit and ctx.added and ctx.lang in ("ts", "py", "c") and (old_n <= limit or n - old_n >= 50):
        line = min(ctx.added)
        f = Finding("long-file", line, word_span(ctx.lines[line - 1], ctx.lines[line - 1].strip()[:40]) if ctx.lines[line - 1].strip() else [(0, 0)],
                    f"This file is {n} lines, {n - old_n} more than before. Past {limit}, files usually hold several modules.")
        yield f


# Pass-through wrappers ------------------------------------------------------------------------

_JS_RETURN_CALL = re.compile(r"^\s*\{\s*return\s+(?:await\s+)?(?P<callee>[\w$.]+)\((?P<args>[^()]*)\)\s*;?\s*\}\s*$", re.S)
_JS_EXPR_CALL = re.compile(r"^\s*(?:await\s+)?(?P<callee>[\w$.]+)\((?P<args>[^()]*)\)\s*$", re.S)


def _param_names(params: str) -> list[str]:
    names = []
    for p in params.split(","):
        p = p.strip()
        if not p:
            continue
        m = re.match(r"(?:\.\.\.)?([\w$]+)", p)
        names.append(m.group(1) if m else p)
    return names


def _js_callback_or_default(code: str, fn) -> bool:
    """True for `() => f()` that is a default parameter (`{ now = () => Date.now() }`), or that the file passes
    as a callback (`el.addEventListener("abort", onStop)`). Both drop the caller's arguments on purpose."""
    after = code[fn.head:]
    before = code[: fn.head].rstrip()
    if re.match(r"[\w$]+\s*=(?![=>])", after) and before.endswith(("{", ",", "(")):
        return True
    return re.search(rf"[(,]\s*{re.escape(fn.name)}\s*[,)]", code) is not None


def _pass_through(ctx: FileContext):
    if ctx.lang == "ts":
        code = ctx.src.code
        for fn in js_functions(ctx):
            body = code[fn.body_start:fn.body_end]
            m = (_JS_RETURN_CALL if fn.braced else _JS_EXPR_CALL).match(body)
            if not m or fn.name in ("constructor", "anonymous", "default"):
                continue
            args = [a.strip() for a in m.group("args").split(",") if a.strip()]
            params = _param_names(fn.params)
            callee = m.group("callee")
            if not args and not params and _js_callback_or_default(code, fn):
                continue
            if args == params and not callee.startswith(("super", "this.props")):
                first, last = fn.lines(ctx)
                yield _fn_finding(ctx, "pass-through", first, last, fn.name,
                                  f"`{fn.name}` only forwards its arguments to `{callee}`. Callers could call `{callee}` directly.")
    elif (tree := py_tree(ctx)) is not None:
        for fn in py_functions(tree):
            body = fn.body
            if body and isinstance(body[0], ast.Expr) and isinstance(body[0].value, ast.Constant) and isinstance(body[0].value.value, str):
                body = body[1:]
            if len(body) != 1 or fn.decorator_list:
                continue
            stmt = body[0]
            value = stmt.value if isinstance(stmt, (ast.Return, ast.Expr)) else None
            if isinstance(value, ast.Await):
                value = value.value
            if not isinstance(value, ast.Call):
                continue
            params = [a.arg for a in fn.args.posonlyargs + fn.args.args]
            callee = dotted(value.func)
            if params and params[0] in ("self", "cls") and not callee.startswith(params[0] + "."):
                params = params[1:]
            args = [a.id if isinstance(a, ast.Name) else None for a in value.args]
            kw_ok = all(isinstance(k.value, ast.Name) and k.arg == k.value.id for k in value.keywords)
            if callee and args == params[: len(args)] and len(args) == len(params) - len(value.keywords) and kw_ok and fn.name != "__init__":
                yield _fn_finding(ctx, "pass-through", fn.lineno, fn.end_lineno, fn.name,
                                  f"`{fn.name}` only forwards its arguments to `{callee}`. Callers could call `{callee}` directly.")


# Error handling -------------------------------------------------------------------------------

_CATCH = re.compile(r"\bcatch\s*(?:\(\s*(?P<var>[\w$]+)?[^)]*\))?\s*\{")
_LOG_CALL = re.compile(r"^\s*(?:console\.\w+|logger\.\w+|log\.\w+|this\.log(?:ger)?\.\w+|Sentry\.\w+|captureException)\(.*\)\s*;?\s*$")
_EMPTY_RETURN = re.compile(r"^\s*return\s*(?:null|undefined|\[\s*\]|\{\s*\}|false|\"\"|''|0|-1)?\s*;?\s*$")


def _split_statements(body: str) -> list[str]:
    out, depth, cur = [], 0, []
    for ch in body:
        if ch in "([{":
            depth += 1
        elif ch in ")]}":
            depth -= 1
        if (ch == ";" or ch == "\n") and depth == 0:
            s = "".join(cur).strip()
            if s:
                out.append(s)
            cur = []
        else:
            cur.append(ch)
    s = "".join(cur).strip()
    if s:
        out.append(s)
    return out


def _js_catches(ctx: FileContext):
    code = ctx.src.code
    for m in _CATCH.finditer(code):
        brace = m.end() - 1
        end = match_close(code, brace)
        body = code[brace + 1 : end - 1]
        yield m, body, end


_NOT_FOUND = {"FileNotFoundError", "KeyError", "LookupError"}
_DOCUMENTED_EMPTY = re.compile(r"\b(?:missing|absent|does not exist|doesn't exist|not found|no such|cannot be read|can't be read|empty (?:where|when|if))\b", re.I)


def _documented_not_found(handler: ast.ExceptHandler, owner: ast.AST | None) -> bool:
    """True when the handler catches only a not-found error and its function's docstring says what a missing
    input reads as."""
    t = handler.type
    names = list(t.elts) if isinstance(t, ast.Tuple) else [t]
    if not names or not all(isinstance(n, ast.Name) and n.id in _NOT_FOUND for n in names):
        return False
    doc = ast.get_docstring(owner) if isinstance(owner, (ast.FunctionDef, ast.AsyncFunctionDef)) else None
    return bool(doc and _DOCUMENTED_EMPTY.search(doc))


def _catch_rules(ctx: FileContext):
    """One verdict per catch block, the most specific that applies."""
    if ctx.lang == "ts":
        code = ctx.src.code
        for m, body, end in _js_catches(ctx):
            stmts = _split_statements(body)
            var = m.group("var")
            start = m.start()
            last = ctx.src.line_of(end - 1)
            head_end = start + len("catch")
            if not stmts:
                yield finding_at(ctx, "empty-catch", start, head_end, "This catch block is empty, so the error disappears. Nothing will tell you this failed.", last)
            elif "throw" in body or re.search(r"\breturn\s+(?:Promise\.reject|err|e|error)\b", body):
                continue
            elif all(_LOG_CALL.match(s) for s in stmts):
                yield finding_at(ctx, "log-and-continue", start, head_end, "Logs the error and carries on as if it worked. The caller gets no signal that this failed.", last)
            elif any(_EMPTY_RETURN.match(s) for s in stmts) and all(_LOG_CALL.match(s) or _EMPTY_RETURN.match(s) for s in stmts):
                yield finding_at(ctx, "catch-returns-empty", start, head_end, "Turns the error into an empty value. Callers can't tell 'failed' from 'nothing there'.", last)
            elif var is None or not re.search(rf"(?<![\w$]){re.escape(var)}(?![\w$])", body):
                yield finding_at(ctx, "error-discarded", start, head_end, "Catches an error and never looks at it. Every failure, expected or not, takes this path.", last)
    elif (tree := py_tree(ctx)) is not None:
        owner: dict[int, ast.AST] = {}
        for fn in py_functions(tree):  # outer functions come first, so the innermost owner wins
            for n in ast.walk(fn):
                if isinstance(n, ast.ExceptHandler):
                    owner[id(n)] = fn
        for node in ast.walk(tree):
            if not isinstance(node, ast.ExceptHandler):
                continue
            body = node.body
            last = max(getattr(s, "end_lineno", node.lineno) for s in body)
            line = node.lineno
            text = ctx.lines[line - 1]
            col = text.find("except")
            span = [(col, col + 6)] if col >= 0 else [(0, len(text))]
            broad = node.type is None or (isinstance(node.type, ast.Name) and node.type.id in ("Exception", "BaseException"))
            raises = any(isinstance(n, ast.Raise) for s in body for n in ast.walk(s))

            def make(rule: str, msg: str) -> Finding:
                return Finding(rule, line, span, msg, end_line=last)

            if node.type is None:
                yield make("bare-except", "A bare `except:` also catches KeyboardInterrupt and SystemExit, and every bug in the block.")
            if all(isinstance(s, ast.Pass) or (isinstance(s, ast.Expr) and isinstance(s.value, ast.Constant)) for s in body):
                yield make("empty-catch", "This `except` does nothing, so the error disappears. Nothing will tell you this failed.")
            elif raises:
                continue
            elif all(isinstance(s, ast.Expr) and isinstance(s.value, ast.Call) and re.match(r"(print|logging\.|logger\.|log\.|self\.log)", dotted(s.value.func) + ".") for s in body):
                yield make("log-and-continue", "Logs the error and carries on as if it worked. The caller gets no signal that this failed.")
            elif any(isinstance(s, ast.Return) and (s.value is None or (isinstance(s.value, ast.Constant) and s.value.value in (None, False, 0, "")) or (isinstance(s.value, (ast.List, ast.Dict, ast.Tuple, ast.Set)) and not getattr(s.value, "elts", getattr(s.value, "keys", [1])))) for s in body) and len(body) <= 2:
                if _documented_not_found(node, owner.get(id(node))):
                    continue
                yield make("catch-returns-empty", "Turns the error into an empty value. Callers can't tell 'failed' from 'nothing there'.")
            elif broad and node.type is not None and "noqa" not in ctx.lines[line - 1]:
                yield make("broad-except", f"`except {dotted(node.type)}` catches every bug in the block, not just the failure you expect.")


def _raise_without_from(ctx: FileContext):
    tree = py_tree(ctx)
    if tree is None:
        return
    for handler in ast.walk(tree):
        if not isinstance(handler, ast.ExceptHandler):
            continue
        for node in ast.walk(handler):
            if isinstance(node, ast.Raise) and node.exc is not None and node.cause is None and isinstance(node.exc, ast.Call):
                text = ctx.lines[node.lineno - 1]
                col = text.find("raise")
                yield Finding("raise-without-from", node.lineno, [(col, len(text.rstrip()))],
                              "Raises a new error inside `except` without `from`. The original cause is hidden in the traceback.")


# Async and performance ------------------------------------------------------------------------

_JS_AWAIT_STMT = re.compile(r"^(?:(?:const|let|var)\s+(?P<lhs>[\w$]+|\{[^}]*\}|\[[^\]]*\])\s*(?::[^=]+)?=\s*)?await\s+(?P<rhs>.+)$", re.S)
_DB_CALL = re.compile(r"\b(?:db|prisma|knex|sql|query|execute|fetch|axios|supabase|sb|client|repo|repository|model|session|redis|http|api)\b", re.I)


def _identifiers(s: str) -> set[str]:
    return set(re.findall(r"[A-Za-z_$][\w$]*", s))


def _sequential_awaits(ctx: FileContext):
    if ctx.lang == "ts":
        code = ctx.src.code
        seen: set[int] = set()
        for fn in js_functions(ctx):
            if not fn.braced:
                continue
            # Walk statements of the function body at depth 0 only.
            body_start, body_end = fn.body_start + 1, fn.body_end - 1
            stmts: list[tuple[int, str]] = []
            depth, cur_start = 0, body_start
            for i in range(body_start, body_end):
                ch = code[i]
                if ch in "([{":
                    depth += 1
                elif ch in ")]}":
                    depth -= 1
                if depth == 0 and (ch == ";" or (ch == "\n" and code[cur_start:i].strip() and not code[cur_start:i].rstrip().endswith((",", "(", "=", "&&", "||", "?", ":", "+")))):
                    stmts.append((cur_start, code[cur_start:i]))
                    cur_start = i + 1
            prev = None
            for off, s in stmts:
                text = s.strip()
                m = _JS_AWAIT_STMT.match(text)
                if not m or "for await" in text or not m.group("lhs"):
                    prev = None
                    continue
                if prev is not None:
                    p_off, p_lhs = prev
                    names = _identifiers(p_lhs or "") - {"const", "let", "var"}
                    if not (names & _identifiers(m.group("rhs"))) and off not in seen and not _says_sequential(ctx, ctx.src.line_of(p_off), ctx.src.line_of(off + len(s) - 1)):
                        lead = off + (len(s) - len(s.lstrip()))
                        f = finding_at(ctx, "sequential-awaits", lead, lead + len(text.split("\n")[0]),
                                       "This await doesn't use the result of the one before it, so they could run at the same time.")
                        f.end_line = ctx.src.line_of(lead)
                        f.added = ctx.src.line_of(lead) in ctx.added or ctx.src.line_of(p_off) in ctx.added
                        seen.add(off)
                        yield f
                prev = (off, m.group("lhs"))
    elif (tree := py_tree(ctx)) is not None:
        for node in ast.walk(tree):
            for field in ("body", "orelse", "finalbody"):
                body = getattr(node, field, None)
                if not isinstance(body, list):
                    continue
                prev = None
                for stmt in body:
                    value = getattr(stmt, "value", None)
                    if isinstance(stmt, (ast.Assign, ast.AnnAssign)) and isinstance(value, ast.Await):
                        if prev is not None and not (py_targets(prev) & py_names(value)) and not _says_sequential(ctx, prev.lineno, stmt.lineno):
                            text = ctx.lines[stmt.lineno - 1]
                            f = Finding("sequential-awaits", stmt.lineno, [(len(text) - len(text.lstrip()), len(text.rstrip()))],
                                        "This await doesn't use the result of the one before it, so they could run at the same time.")
                            yield f
                        prev = stmt
                    else:
                        prev = None


_RETRY = re.compile(r"attempt|retr|tries|backoff", re.I)
_PACING = re.compile(r"\b(?:sleep|delay|wait|setTimeout)\(")
_PY_SLEEP = re.compile(r"(?:^|\.)(?:sleep|delay|wait)$")
_SEQUENTIAL_NOTE = re.compile(r"one at a time|one by one|sequential|serially|in series|in order|not in parallel", re.I)


def _says_sequential(ctx: FileContext, first: int, last: int) -> bool:
    """True when a comment from the line above `first` through `last` says the work runs one at a time on purpose."""
    comments = ctx.src.lines("comment")
    return any(_SEQUENTIAL_NOTE.search(comments[i]) for i in range(max(0, first - 2), min(last, len(comments))))


def _js_loop_waits_on_purpose(body: str) -> bool:
    """A retry loop (a catch, and a return or break on success) or a poll (an inner `while` that sleeps) is not
    an N+1. A loop over items that only pauses after a failure still is."""
    retry = re.search(r"\bcatch\b", body) is not None and re.search(r"\b(?:return|break)\b", body) is not None
    poll = re.search(r"\bwhile\s*\(", body) is not None and _PACING.search(body) is not None
    return retry or poll


def _py_sleeps(node: ast.AST) -> bool:
    return any(isinstance(n, ast.Call) and _PY_SLEEP.search(dotted(n.func)) for n in ast.walk(node))


def _py_loop_waits_on_purpose(loop: ast.AST) -> bool:
    nodes = list(ast.walk(loop))
    retry = any(isinstance(n, ast.Try) for n in nodes) and any(isinstance(n, (ast.Return, ast.Break)) for n in nodes)
    poll = any(isinstance(n, ast.While) and _py_sleeps(n) for n in nodes)
    return retry or poll


def _await_in_loop(ctx: FileContext):
    """One finding per loop: the first await inside a loop over items. Retry and poll loops are fine."""
    if ctx.lang == "ts":
        code = ctx.src.code
        for head, b_start, b_end in js_loop_bodies(code):
            header = code[head:b_start]
            if not header.startswith("for") or re.match(r"for\s+await\b", header) or _RETRY.search(ctx.text[head:b_start]):
                continue
            m = re.search(r"\bawait\s+(?!new\b)([\w$.]+)", code[b_start:b_end])
            if not m or _js_loop_waits_on_purpose(code[b_start:b_end]) or _says_sequential(ctx, ctx.src.line_of(head), ctx.src.line_of(b_end - 1)):
                continue
            off = b_start + m.start()
            callee = m.group(1)
            n1 = bool(_DB_CALL.search(callee))
            msg = (f"`await {callee}` runs once per loop item, one after another. That's an N+1: batch it into one query or call."
                   if n1 else f"`await {callee}` inside a loop waits for each item in turn. If the items are independent, run them together.")
            yield finding_at(ctx, "await-in-loop", off, off + len(m.group(0)), msg)
    elif (tree := py_tree(ctx)) is not None:
        for loop in py_loops(tree):
            if not isinstance(loop, ast.For) or _RETRY.search(ast.unparse(loop.target) + ast.unparse(loop.iter)):
                continue
            if _py_loop_waits_on_purpose(loop) or _says_sequential(ctx, loop.lineno, loop.end_lineno):
                continue
            for node in ast.walk(loop):
                hit = None
                if isinstance(node, ast.Await):
                    callee = dotted(node.value.func) if isinstance(node.value, ast.Call) else ""
                    n1 = bool(_DB_CALL.search(callee))
                    hit = (callee, (f"`await {callee}` runs once per loop item, one after another. That's an N+1: batch it into one query or call."
                                    if n1 else f"`await {callee}` inside a loop waits for each item in turn. If the items are independent, run them together."))
                elif isinstance(node, ast.Call) and re.match(r"(session|db|cursor|conn|connection)\.(execute|query|get|scalar|scalars)$", dotted(node.func)):
                    callee = dotted(node.func)
                    hit = (callee, f"`{callee}` runs once per loop item. That's an N+1: fetch everything in one query.")
                if hit:
                    yield Finding("await-in-loop", node.lineno, word_span(ctx.lines[node.lineno - 1], hit[0] or "await"), hit[1])
                    break


_JS_REGEX_CTOR = re.compile(r"\bnew RegExp\(\s*[\"'`]")
_PY_RE_CALL = re.compile(r"^re\.(?:compile|search|match|fullmatch|sub|subn|findall|finditer|split)$")


def _regex_in_function(ctx: FileContext):
    if ctx.lang == "ts":
        code, raw = ctx.src.code, ctx.text
        loops = js_loop_bodies(code)
        seen: set[int] = set()
        for fn in js_functions(ctx):
            if not fn.braced:
                continue
            for m in _JS_REGEX_CTOR.finditer(raw, fn.body_start, fn.body_end):
                if ctx.src.mask[m.start()] != "c" or m.start() in seen:
                    continue
                seen.add(m.start())
                yield finding_at(ctx, "regex-in-function", m.start(), m.start() + 10,
                                 "Builds the same regex on every call. Compile it once at module level.")
        mask = ctx.src.mask
        for _, b_start, b_end in loops:
            i = b_start
            while i < b_end:
                if mask[i] == "r" and (i == 0 or mask[i - 1] != "r"):
                    j = i
                    while j < b_end and mask[j] == "r":
                        j += 1
                    if i not in seen:
                        seen.add(i)
                        yield finding_at(ctx, "regex-in-function", i, j, "A regex literal inside a loop. Hoist it to a module-level constant so it's built once.")
                    i = j
                i += 1
    elif (tree := py_tree(ctx)) is not None:
        seen_lines: set[int] = set()
        loop_nodes = {id(n) for loop in py_loops(tree) for n in ast.walk(loop)}
        for fn in py_functions(tree):
            for node in ast.walk(fn):
                if not (isinstance(node, ast.Call) and _PY_RE_CALL.match(dotted(node.func))):
                    continue
                literal = bool(node.args) and isinstance(node.args[0], ast.Constant)
                name = dotted(node.func)
                if node.lineno in seen_lines:
                    continue
                if name == "re.compile" or (literal and id(node) in loop_nodes):
                    seen_lines.add(node.lineno)
                    yield Finding("regex-in-function", node.lineno, word_span(ctx.lines[node.lineno - 1], name),
                                  f"`{name}` inside a function compiles (or looks up) the pattern on every call. Compile it once at module level.")


def _lookup_in_loop(ctx: FileContext):
    if ctx.lang != "ts":
        return
    code = ctx.src.code
    seen: set[int] = set()
    for head, b_start, b_end in js_loop_bodies(code):
        for m in re.finditer(r"\b([\w$]+)\.(find|findIndex|includes|indexOf|filter|some)\(", code[b_start:b_end]):
            off = b_start + m.start()
            line = ctx.src.line_of(off)
            if line in seen or m.group(1) in ("str", "s", "text", "line", "name", "path", "url", "Object", "Array"):
                continue
            seen.add(line)
            yield finding_at(ctx, "lookup-in-loop", off, off + len(m.group(0)) - 1,
                             f"`{m.group(1)}.{m.group(2)}()` scans the whole array on every pass of the loop. Build a Set or Map once before the loop.")


def _blocking_in_async(ctx: FileContext):
    tree = py_tree(ctx)
    if tree is None:
        return
    blocking = re.compile(r"^(?:time\.sleep|requests\.\w+|urllib\.request\.urlopen|subprocess\.(?:run|call|check_output|check_call)|open|input)$")
    for fn in ast.walk(tree):
        if not isinstance(fn, ast.AsyncFunctionDef):
            continue
        for node in ast.walk(fn):
            if isinstance(node, ast.Call) and blocking.match(dotted(node.func)):
                name = dotted(node.func)
                yield Finding("blocking-in-async", node.lineno, word_span(ctx.lines[node.lineno - 1], name),
                              f"`{name}` blocks the event loop inside `async def {fn.name}`. Every other task waits.")


_GLOBAL_FETCH = re.compile(r"(?<![\w$.])fetch\(")


def _fetch_without_timeout(ctx: FileContext):
    if ctx.lang != "ts" or ctx.is_test:
        return
    code = ctx.src.code
    for m in _GLOBAL_FETCH.finditer(code):
        call = call_text(code, m.end() - 1)
        if code[m.end() - 1 + len(call):].lstrip().startswith(("{", ":")):  # `async fetch(request) {` defines a handler
            continue
        raw_call = ctx.text[m.end() - 1 : m.end() - 1 + len(call)]
        if "signal" not in raw_call and "timeout" not in raw_call.lower():
            yield finding_at(ctx, "fetch-without-timeout", m.start(), m.end() - 1, "`fetch` without a `signal` waits as long as the server likes. Pass `AbortSignal.timeout(ms)`.")


# Tests ----------------------------------------------------------------------------------------

_JS_TEST = re.compile(r"\b(?:it|test)\s*\(\s*[\"'`]")
_ASSERTS = re.compile(r"\b(?:expect|assert\w*|should|toThrow|rejects|resolves|t\.(?:is|deepEqual|truthy|falsy|throws|equal))\b|\bexpect\.\w+")


def _no_assertion(ctx: FileContext):
    if not ctx.is_test:
        return
    if ctx.lang == "ts":
        code = ctx.src.code
        for m in _JS_TEST.finditer(code):
            open_paren = code.find("(", m.start())
            call = call_text(code, open_paren)
            brace = re.search(r"=>\s*\{|function\s*\([^)]*\)\s*\{", call)
            if not brace:
                continue
            body = call[brace.end():]
            if not _ASSERTS.search(body) and not re.search(r"\b(?:check|verify)\w*\(", body):
                yield finding_at(ctx, "no-assertion", m.start(), m.start() + len(m.group(0).rstrip("\"'`( ")),
                                 "This test never asserts anything. It passes as long as nothing throws.", ctx.src.line_of(open_paren + len(call) - 1))
    elif (tree := py_tree(ctx)) is not None:
        for fn in py_functions(tree):
            if not fn.name.startswith("test"):
                continue
            has = any(isinstance(n, ast.Assert) for n in ast.walk(fn)) or any(
                isinstance(n, ast.Call) and re.search(r"(raises|assert|warns|expect|check|verify)", dotted(n.func), re.I) for n in ast.walk(fn)
            ) or any(isinstance(n, ast.With) and "raises" in ast.unparse(n) for n in ast.walk(fn))
            if not has:
                yield _fn_finding(ctx, "no-assertion", fn.lineno, fn.end_lineno, fn.name, f"`{fn.name}` never asserts anything. It passes as long as nothing raises.")


def _subject_name(path: str) -> str:
    name = path.rsplit("/", 1)[-1]
    name = re.sub(r"\.(test|spec|e2e)\.[cm]?[jt]sx?$", "", name)
    name = re.sub(r"^test_|_test\.py$|\.py$", "", name)
    return name


def _mock_of_subject(ctx: FileContext):
    if not ctx.is_test:
        return
    subject = _subject_name(ctx.path)
    if not subject:
        return
    pats = [
        re.compile(r"\b(?:vi|jest)\.mock\(\s*[\"'`](?P<mod>[^\"'`]+)[\"'`]"),
        re.compile(r"\b(?:patch|mock\.patch|patch\.object|monkeypatch\.setattr)\(\s*[\"'](?P<mod>[\w.]+)[\"']"),
    ]
    for pat in pats:
        for m in pat.finditer(ctx.text):
            mod = m.group("mod")
            parts = re.split(r"[/.]", mod)
            base = mod.rsplit("/", 1)[-1].split(".")[0] if "/" in mod else None
            hit = base == subject if base is not None else subject in parts[:-1]
            if hit:
                yield finding_at(ctx, "mock-of-subject", m.start(), m.end(), f"Mocks `{mod}`, the module this test file is named after. The test no longer runs the code it claims to test.")


# Comments -------------------------------------------------------------------------------------

_LINE_COMMENT = re.compile(r"^\s*(?://|#)\s*(?P<text>[^\n]+?)\s*$")


def _restating_comment(ctx: FileContext):
    if ctx.lang not in ("ts", "py", "c"):
        return
    lines = ctx.lines
    for idx in range(len(lines) - 1):
        raw = lines[idx]
        m = _LINE_COMMENT.match(raw)
        if not m or ctx.src.lines("comment")[idx].strip() == "":
            continue
        nxt = lines[idx + 1]
        if not nxt.strip() or _LINE_COMMENT.match(nxt):
            continue
        words = [w for w in _words(m.group("text")) if w not in STOP and len(w) > 1]
        if not 1 <= len(words) <= 6 or re.search(r"\b(because|since|so that|why|note|todo|must|never|always|avoid|otherwise|unless|until)\b", m.group("text"), re.I):
            continue
        code_words = set(_words(ctx.src.lines("code")[idx + 1]))
        stems = {w.rstrip("s") for w in code_words} | {w[:-3] for w in code_words if w.endswith("ing")}
        if all(w in code_words or w.rstrip("s") in stems or (w.endswith("ing") and w[:-3] in stems) or (w.endswith("ed") and w[:-2] in stems) for w in words):
            start = len(raw) - len(raw.lstrip())
            yield Finding("restating-comment", idx + 1, [(start, len(raw.rstrip()))], "This comment repeats the next line in words. It adds reading, not information.")


def _obvious_docstring(ctx: FileContext):
    tree = py_tree(ctx)
    if tree is None:
        return
    for fn in py_functions(tree):
        if not fn.body or not (isinstance(fn.body[0], ast.Expr) and isinstance(fn.body[0].value, ast.Constant) and isinstance(fn.body[0].value.value, str)):
            continue
        doc = fn.body[0].value.value.strip()
        if "\n" in doc.strip():
            continue
        words = [w for w in _words(doc) if w not in STOP | {"function", "method", "returns", "return", "given", "helper", "the"}]
        names = set(_words(fn.name)) | {a for arg in fn.args.args for a in _words(arg.arg)}
        stems = {n.rstrip("s") for n in names}
        if words and all(w in names or w.rstrip("s") in stems for w in words):
            line = fn.body[0].lineno
            text = ctx.lines[line - 1]
            yield Finding("obvious-docstring", line, [(len(text) - len(text.lstrip()), len(text.rstrip()))], f"The docstring restates the name `{fn.name}`. Say what a reader can't see: units, edge cases, why.")


# Control flow ---------------------------------------------------------------------------------

_JS_EXIT = re.compile(r"^\s*(?:return|throw|continue|break)\b.*$")


def _unreachable_and_else(ctx: FileContext):
    if ctx.lang == "ts":
        code_lines = ctx.src.lines("code")
        for idx in range(1, len(code_lines)):
            line = code_lines[idx]
            prev_idx = idx - 1
            while prev_idx >= 0 and not code_lines[prev_idx].strip():
                prev_idx -= 1
            if prev_idx < 0:
                continue
            prev = code_lines[prev_idx]
            if re.match(r"^\s*\}\s*else\s*\{", line) and _JS_EXIT.match(prev) and prev.rstrip().endswith(";"):
                col = line.find("else")
                yield Finding("else-after-return", idx + 1, [(col, col + 4)], "`else` after a `return`. The early exit already handles the other case; drop the `else` and unindent.")
            elif (_JS_EXIT.match(prev) and prev.rstrip().endswith(";") and line.strip()
                  and not re.match(r"^\s*(?:\}|case\b|default\b|//|\)|]|function\b|export\b|async\b|const\s+\w+\s*=\s*(?:async\s*)?\()", line)
                  and len(line) - len(line.lstrip()) == len(prev) - len(prev.lstrip())):
                start = len(line) - len(line.lstrip())
                yield Finding("unreachable-code", idx + 1, [(start, len(line.rstrip()))], "This line comes right after a `return`/`throw` in the same block, so it never runs.")
    elif (tree := py_tree(ctx)) is not None:
        for node in ast.walk(tree):
            for field in ("body", "orelse", "finalbody"):
                body = getattr(node, field, None)
                if not isinstance(body, list):
                    continue
                for a, b in zip(body, body[1:]):
                    if isinstance(a, (ast.Return, ast.Raise, ast.Continue, ast.Break)):
                        text = ctx.lines[b.lineno - 1]
                        yield Finding("unreachable-code", b.lineno, [(len(text) - len(text.lstrip()), len(text.rstrip()))], "This line comes right after a `return`/`raise` in the same block, so it never runs.")
                        break
            if isinstance(node, ast.If) and node.orelse and node.body and isinstance(node.body[-1], (ast.Return, ast.Raise)):
                if len(node.orelse) == 1 and isinstance(node.orelse[0], ast.If):
                    continue
                else_line = node.orelse[0].lineno - 1
                while else_line > node.body[-1].lineno and not ctx.lines[else_line - 1].strip().startswith("else"):
                    else_line -= 1
                text = ctx.lines[else_line - 1]
                if text.strip().startswith("else"):
                    col = text.find("else")
                    yield Finding("else-after-return", else_line, [(col, col + 4)], "`else` after a `return`. The early exit already handles the other case; drop the `else` and unindent.")


def _mutable_default(ctx: FileContext):
    tree = py_tree(ctx)
    if tree is None:
        return
    for fn in py_functions(tree):
        for d in fn.args.defaults + [d for d in fn.args.kw_defaults if d is not None]:
            if isinstance(d, (ast.List, ast.Dict, ast.Set)) or (isinstance(d, ast.Call) and dotted(d.func) in ("list", "dict", "set", "defaultdict")):
                text = ctx.lines[d.lineno - 1]
                yield Finding("mutable-default", d.lineno, [(d.col_offset, d.end_col_offset if d.end_lineno == d.lineno else len(text))],
                              f"A mutable default in `{fn.name}`. It's created once and shared by every call, so one call's changes leak into the next.")


_STATUS_CONTEXT = re.compile(r"\bstatus(?:Code)?\b|\bcode\b|\.close\(|\bwriteHead\(|\bsendStatus\(|\bResponse\(", re.I)


# HTTP statuses, the WebSocket close codes RFC 6455 defines, and the range it leaves to applications.
_PROTOCOL_CODES = (range(100, 600), range(1000, 1016), range(4000, 5000))
_YEAR = re.compile(r"(19|20)\d\d$")


def _is_protocol_code(value: str) -> bool:
    n = int(value.replace("_", ""))
    return any(n in r for r in _PROTOCOL_CODES)


_COMMON_NUMBERS = {"100", "1000", "1024", "200", "201", "204", "301", "302", "304", "400", "401", "403", "404", "409", "422", "429", "500", "502", "503", "504", "255", "360", "365", "000"}
_CONST_LINE = re.compile(r"^\s*(?:export\s+)?(?:(?:const|final|static|let|var|readonly|private|public)\s+)*_?[A-Z][A-Z0-9_]*\s*(?::\s*[\w<>\[\], |]+)?\s*=")
_DIRECTIVE_LINE = re.compile(r"^\s*(?:@|import|from|#)")
_SETTING_LINE = re.compile(r"^\s*[\w$\"']+\s*[:=]\s*-?[\d_.]+\s*,?\s*(?://.*)?$")
_NUMBER = re.compile(r"(?<![\w.$#])\d{3,}(?:_\d{3})*(?![\w.])")


def _magic_number(ctx: FileContext):
    # A stylesheet value already sits on a named property (`font-weight: 560`), so it isn't unnamed.
    if ctx.lang not in ("ts", "py", "c") or ctx.is_test or ctx.path.endswith((".css", ".scss")):
        return
    for idx, line in enumerate(ctx.src.lines("code")):
        if not line.strip() or _CONST_LINE.match(line) or _DIRECTIVE_LINE.match(line) or _SETTING_LINE.match(line):
            continue
        status_line = _STATUS_CONTEXT.search(line) is not None
        spans = [(m.start(), m.end()) for m in _NUMBER.finditer(line)
                 if m.group(0).replace("_", "") not in _COMMON_NUMBERS and not _YEAR.match(m.group(0)) and not (status_line and _is_protocol_code(m.group(0)))]
        if spans:
            value = line[spans[0][0]:spans[0][1]]
            yield Finding("magic-number", idx + 1, spans, f"`{value}` is a bare number. Name it, with its unit, so the next reader knows what it means.")


def _first_party(ctx: FileContext, node: ast.ImportFrom | ast.Import) -> str | None:
    """The module a function-level import reads, when it is part of this project: a relative import, or one
    whose top package is a folder on this file's path."""
    folders = set(ctx.path.split("/")[:-1])
    if isinstance(node, ast.ImportFrom):
        if node.level:
            return "." * node.level + (node.module or "")
        mods = [node.module or ""]
    else:
        mods = [a.name for a in node.names]
    return next((m for m in mods if m.split(".")[0] in folders), None)


def _import_in_function(ctx: FileContext):
    """A command module imports its subcommands' code lazily to start fast, so it is skipped."""
    tree = py_tree(ctx)
    if tree is None or re.search(SCRIPT_PATHS, ctx.path) or PY_COMMAND.search(ctx.text):
        return
    for fn in py_functions(tree):
        for node in ast.walk(fn):
            if isinstance(node, (ast.Import, ast.ImportFrom)) and (mod := _first_party(ctx, node)):
                text = ctx.lines[node.lineno - 1]
                yield Finding("import-in-function", node.lineno, [(len(text) - len(text.lstrip()), len(text.rstrip()))],
                              f"Imports `{mod}` inside `{fn.name}`. A project import inside a function usually works around an import cycle.")


# React ----------------------------------------------------------------------------------------


def _effect_rules(ctx: FileContext):
    if ctx.lang != "ts":
        return
    code = ctx.src.code
    for m in re.finditer(r"\buseEffect\(", code):
        call = call_text(code, m.end() - 1)
        inner = call[1:-1]
        depth, commas = 0, 0
        for ch in inner:
            if ch in "([{":
                depth += 1
            elif ch in ")]}":
                depth -= 1
            elif ch == "," and depth == 0:
                commas += 1
        last = ctx.src.line_of(m.end() - 1 + len(call) - 1)
        if commas == 0:
            yield finding_at(ctx, "effect-no-deps", m.start(), m.end() - 1, "`useEffect` with no dependency array runs after every render.", last)
        if re.search(r"(?<![\w$.])fetch\(|\baxios\b|\.get\(|\bapi\.", inner):
            yield finding_at(ctx, "effect-fetch", m.start(), m.end() - 1, "Fetches data inside `useEffect`. That races on fast re-renders and refetches on every mount.", last)
        body = re.search(r"=>\s*\{(.*)\}\s*(?:,|$)", inner, re.S)
        stmts = _split_statements(body.group(1)) if body else []
        if stmts and all(re.match(r"^set[A-Z][\w$]*\(", s) for s in stmts):
            yield finding_at(ctx, "derived-state-effect", m.start(), m.end() - 1, "This effect only copies values into state. Compute them during render instead.", last)


_COMPONENT = re.compile(r"\bfunction\s+([A-Z][\w$]*)\s*\(|\b(?:const|let)\s+([A-Z][\w$]*)\s*(?::[^=;]+)?=\s*(?:async\s*)?\(")
_RETURNS_JSX = re.compile(r"\breturn\s*\(?\s*<[A-Za-z>]")
_LET = re.compile(r"let\s+([A-Za-z_$][\w$]*)")


def _component_bodies(code: str):
    """(name, body start, body end) for each function or arrow component whose body returns JSX."""
    for m in _COMPONENT.finditer(code):
        i = _skip(code, match_close(code, m.end() - 1))
        if m.group(2):
            if not code.startswith("=>", i):
                continue
            i = _skip(code, i + 2)
        if i < len(code) and code[i] == "{":
            end = match_close(code, i) - 1
            if _RETURNS_JSX.search(code, i, end):
                yield m.group(1) or m.group(2), i + 1, end


def _skip(code: str, i: int) -> int:
    while i < len(code) and code[i] in " \t\r\n":
        i += 1
    if code.startswith(":", i):
        while i < len(code) and code[i] not in "{=":
            i += 1
    return i


def _component_let(ctx: FileContext):
    """A `let` at the top of a component body that is reassigned later: by branches, loops or a handler."""
    if ctx.lang != "ts":
        return
    code = ctx.src.code
    for name, start, end in _component_bodies(code):
        depth = 0
        for i in range(start, end):
            ch = code[i]
            if ch in "([{":
                depth += 1
            elif ch in ")]}":
                depth -= 1
            elif depth == 0 and code.startswith("let", i) and not (code[i - 1].isalnum() or code[i - 1] in "_$"):
                m = _LET.match(code, i)
                if not m:
                    continue
                var = re.escape(m.group(1))
                write = re.compile(rf"(?<![\w$.]){var}\s*(?:[-+*/%]|\*\*|\?\?|\|\||&&)?=(?![=>])|(?<![\w$.]){var}\s*(?:\+\+|--)|(?:\+\+|--)\s*{var}(?![\w$])")
                if write.search(code, m.end(), end):
                    yield finding_at(ctx, "component-let", m.start(), m.end(),
                                     f"`{m.group(1)}` is a `let` in the body of `{name}` and is reassigned below. Each render starts it over, so the branches and handlers that set it hide state bugs.")


RULES: list[Rule] = [
    Rule(
        id="long-function", title="Long function", severity="medium", category="design", research="long-function", languages=("ts", "py"),
        check=_long_function,
        why="Long functions mix several jobs. They're hard to name, test and change without breaking a part you didn't read.",
        fix="Split along the jobs it does. Each piece gets a name that says what it returns.",
        bad="function checkout(cart) {\n  // 140 lines: validate, price, tax, charge, email\n}", good="function checkout(cart) {\n  const order = price(validate(cart));\n  return charge(order).then(sendReceipt);\n}",
        hits=("function big() {\n" + "  step();\n" * 70 + "}\n", ("src/app.py", "def big():\n" + "    step()\n" * 70)),
        clean=(
            "function small() {\n  step();\n}\n",
            "export function createStore(deps) {\n" + "".join(f"  function op{i}() {{\n" + "    step();\n" * 20 + "  }\n" for i in range(5)) + "  return { op0, op1, op2, op3, op4 };\n}\n",
            ("src/app.py", "def make(deps):\n" + "".join(f"    def op{i}():\n" + "        step()\n" * 20 for i in range(5)) + "    return op0\n"),
        ),
    ),
    Rule(
        id="deep-nesting", title="Deep nesting", severity="medium", category="design", research="deep-nesting", languages=("ts", "py"),
        check=_deep_nesting,
        why="Every nested `if` or loop is another condition to keep in mind. Past three or four, readers lose track of which case they're in.",
        fix="Return early for the edge cases, and pull inner loops into named functions.",
        bad="if (a) {\n  for (x of xs) {\n    if (b) {\n      while (c) {\n        if (d) {}\n      }\n    }\n  }\n}", good="if (!a) return;\nfor (const x of xs) handle(x);",
        hits=("function f() {\n  if (a) {\n    for (const x of xs) {\n      if (b) {\n        while (c) {\n          if (d) {\n            go();\n          }\n        }\n      }\n    }\n  }\n}\n",
              ("src/app.py", "def f():\n    if a:\n        for x in xs:\n            if b:\n                while c:\n                    if d:\n                        go()\n")),
        clean=("function f() {\n  if (a) {\n    go();\n  }\n}\n",),
    ),
    Rule(
        id="many-params", title="Too many parameters", severity="low", category="design", research="many-params", languages=("ts", "py"),
        check=_many_params,
        why="Long positional parameter lists are easy to call in the wrong order and hard to extend.",
        fix="Group related values into an object or dataclass, or pass keyword arguments.",
        bad="function send(to, from, subject, body, cc, bcc, replyTo) {}", good="function send(msg: Message) {}",
        hits=("function f(a, b, c, d, e, g) {\n  return a;\n}\n", ("src/app.py", "def f(a, b, c, d, e, g):\n    return a\n")),
        clean=("function f({ a, b, c, d, e, g }) {\n  return a;\n}\n", ("src/app.py", "def f(a, *, b, c, d, e, g):\n    return a\n")),
    ),
    Rule(
        id="many-positional-params", title="Eight or more positional parameters", severity="medium", category="design", research="many-params", languages=("py",),
        check=_many_params,
        why="With eight positional slots, a call reads as a row of bare values. Swap two of the same type and the code still runs, with the wrong numbers.",
        fix="Put a `*` after the first one or two parameters so the rest must be passed by name, or group them in a dataclass.",
        bad="def plan(a, b, c, d, e, f, g, h): ...", good="def plan(a, b, *, c, d, e, f, g, h): ...", example_lang="py",
        hits=(("src/app.py", "def plan(a, b, c, d, e, f, g, h):\n    return a\n"),),
        clean=(("src/app.py", "def plan(a, b, *, c, d, e, f, g, h):\n    return a\n"), ("src/app.py", "def plan(a, b, c, d, e, f):\n    return a\n")),
    ),
    Rule(
        id="long-file", title="Long file grew", severity="low", category="design", research="long-function", languages=("ts", "py", "c"),
        check=_long_file,
        why="Very long files usually hold several modules. Every addition makes the split harder.",
        fix="Move the part you're adding (and its neighbors) into its own module.",
        bad="// orders.ts: 1,800 lines", good="// orders/pricing.ts, orders/tax.ts, orders/receipts.ts",
        hits=("const a = 1;\n" * 700,), clean=("const a = 1;\n" * 20,),
    ),
    Rule(
        id="pass-through", title="Pass-through wrapper", severity="medium", category="design", research="pass-through", languages=("ts", "py"),
        check=_pass_through,
        why="A function that only forwards its arguments adds a name to learn and a hop to follow, and hides nothing. Ousterhout calls this a shallow module.",
        fix="Delete it and call the inner function. Keep a wrapper only when it adds a real decision or hides a detail.",
        bad="export function getUser(id) {\n  return db.getUser(id);\n}", good="// callers use db.getUser(id) directly",
        hits=("export function getUser(id) {\n  return db.getUser(id);\n}\n", "const load = (a, b) => fetchAll(a, b);\n", ("src/app.py", "def get_user(uid):\n    return db.get_user(uid)\n")),
        clean=(
            "export function getUser(id) {\n  return db.getUser(id, { cache: true });\n}\n", ("src/app.py", "def get_user(uid):\n    return db.get_user(str(uid))\n"),
            "function wait(signal) {\n  const onStop = () => resolveDone();\n  signal.addEventListener('abort', onStop);\n}\n",
            "export function makeClock({ now = () => Date.now() } = {}) {\n  return { at: now };\n}\n",
        ),
    ),
    Rule(
        id="empty-catch", title="Empty catch", severity="high", category="errors", research="swallowed-error", languages=("ts", "py"),
        check=_catch_rules,
        why="An empty catch makes every failure look like success. The bug surfaces later and far away, with no trace of the cause.",
        fix="Let the error propagate, or handle the specific error you expect and rethrow the rest.",
        bad="try {\n  await save(order);\n} catch {}", good="await save(order);",
        hits=("try {\n  go();\n} catch (e) {}\n", ("src/app.py", "try:\n    go()\nexcept ValueError:\n    pass\n")),
        clean=("try {\n  go();\n} catch (e) {\n  throw new Error('save failed', { cause: e });\n}\n",),
    ),
    Rule(
        id="log-and-continue", title="Logs the error and carries on", severity="medium", category="errors", research="swallowed-error", languages=("ts", "py"),
        check=_catch_rules,
        why="Logging an error and continuing means the caller thinks it worked. The log line is the only witness, and nobody reads it in time.",
        fix="Rethrow after logging, or return a result the caller has to check.",
        bad="try {\n  await charge(card);\n} catch (e) {\n  console.error(e);\n}", good="await charge(card); // the caller shows the decline",
        hits=("try {\n  go();\n} catch (e) {\n  console.error(e);\n}\n", ("src/app.py", "try:\n    go()\nexcept ValueError as e:\n    logger.warning(e)\n")),
        clean=("try {\n  go();\n} catch (e) {\n  console.error(e);\n  throw e;\n}\n",),
    ),
    Rule(
        id="catch-returns-empty", title="Error turned into an empty value", severity="medium", category="errors", research="defensive-code", languages=("ts", "py"),
        check=_catch_rules,
        why="Returning `null` or `[]` from a catch makes 'it failed' look like 'there was nothing'. The UI shows an empty list instead of an error.",
        fix="Let it throw, or return an explicit error result the caller must handle.",
        bad="try {\n  return await listOrders();\n} catch {\n  return [];\n}", good="return await listOrders();",
        hits=(
            "try {\n  return go();\n} catch (e) {\n  return [];\n}\n", ("src/app.py", "try:\n    return go()\nexcept KeyError:\n    return None\n"),
            ("src/app.py", 'def rows(path):\n    """A missing file reads as no rows."""\n    try:\n        return load(path)\n    except OSError:\n        return []\n'),
        ),
        clean=(
            "try {\n  return go();\n} catch (e) {\n  throw e;\n}\n",
            ("src/app.py", 'def rows(path):\n    """The rows of the file; a missing file reads as no rows."""\n    try:\n        return load(path)\n    except FileNotFoundError:\n        return []\n'),
        ),
    ),
    Rule(
        id="error-discarded", title="Error caught and ignored", severity="low", category="errors", research="swallowed-error", languages=("ts",),
        check=_catch_rules,
        why="A catch that never reads the error handles every failure the same way, including the ones you didn't expect.",
        fix="Check the error type and rethrow anything you didn't mean to handle.",
        bad="try {\n  parse(s);\n} catch {\n  useDefault();\n}", good="try {\n  parse(s);\n} catch (e) {\n  if (!(e instanceof SyntaxError)) throw e;\n  useDefault();\n}",
        hits=("try {\n  go();\n} catch {\n  fallback();\n}\n",), clean=("try {\n  go();\n} catch (e) {\n  if (e instanceof X) fallback(e);\n  else throw e;\n}\n",),
    ),
    Rule(
        id="bare-except", title="Bare except", severity="high", category="errors", research="broad-except", languages=("py",),
        check=_catch_rules, example_lang="py",
        why="`except:` catches everything, including Ctrl-C and `sys.exit`, so the program can't even be stopped cleanly.",
        fix="Catch the specific exceptions you expect.",
        bad="try:\n    load()\nexcept:\n    pass", good="try:\n    load()\nexcept FileNotFoundError:\n    return DEFAULTS",
        hits=("try:\n    go()\nexcept:\n    retry()\n",), clean=("try:\n    go()\nexcept OSError:\n    retry()\n",),
    ),
    Rule(
        id="broad-except", title="except Exception", severity="medium", category="errors", research="broad-except", languages=("py",),
        check=_catch_rules, example_lang="py",
        why="Catching `Exception` treats a typo, a None and a network error the same way. Bugs get handled as if they were expected failures.",
        fix="Catch the exceptions this block can actually raise, or re-raise after cleanup.",
        bad="try:\n    sync()\nexcept Exception:\n    retry()", good="try:\n    sync()\nexcept (TimeoutError, ConnectionError):\n    retry()",
        hits=("try:\n    go()\nexcept Exception:\n    retry()\n",), clean=("try:\n    go()\nexcept Exception:\n    cleanup()\n    raise\n",),
    ),
    Rule(
        id="raise-without-from", title="Re-raise loses the cause", severity="low", category="errors", research="broad-except", languages=("py",),
        check=_raise_without_from, example_lang="py",
        why="Raising a new exception inside `except` without `from` buries the original error in 'During handling…' noise.",
        fix="`raise NewError(...) from err` (or `from None` when hiding it is the point).",
        bad="except KeyError:\n    raise ConfigError('missing key')", good="except KeyError as err:\n    raise ConfigError('missing key') from err",
        hits=("try:\n    go()\nexcept KeyError:\n    raise ValueError('x')\n",), clean=("try:\n    go()\nexcept KeyError as e:\n    raise ValueError('x') from e\n",),
    ),
    Rule(
        id="sequential-awaits", title="Awaits that could run together", severity="medium", category="perf", research="sequential-awaits", languages=("ts", "py"),
        check=_sequential_awaits,
        why="Each await waits for the one before. When the second call doesn't need the first one's result, the latency adds up for nothing.",
        fix="Start both, then await both: `await Promise.all([a(), b()])` or `asyncio.gather(a(), b())`.",
        bad="const user = await getUser(id);\nconst orders = await getOrders(id);", good="const [user, orders] = await Promise.all([getUser(id), getOrders(id)]);",
        hits=("async function f(id) {\n  const user = await getUser(id);\n  const orders = await getOrders(id);\n  return [user, orders];\n}\n",
              ("src/app.py", "async def f(i):\n    a = await get_a(i)\n    b = await get_b(i)\n    return a, b\n")),
        clean=("async function f(id) {\n  const user = await getUser(id);\n  const orders = await getOrders(user.id);\n  return orders;\n}\n",
               "async function f() {\n  await stepOne();\n  await stepTwo();\n}\n",
               "async function sweep(id) {\n  // sequential on purpose: the second read sees the first write\n  const a = await db.clearRoots(id);\n  const b = await db.clearFolders(id);\n  return [a, b];\n}\n"),
    ),
    Rule(
        id="await-in-loop", title="Await inside a loop (N+1)", severity="medium", category="perf", research="n-plus-one", languages=("ts", "py"),
        check=_await_in_loop,
        why="One round trip per item makes the loop as slow as the list is long. With a database call inside, it's the classic N+1 query.",
        fix="Fetch everything in one batched call (`WHERE id IN (...)`), or run independent calls together with a concurrency cap.",
        bad="for (const id of ids) {\n  users.push(await db.user.find(id));\n}", good="const users = await db.user.findMany({ where: { id: { in: ids } } });",
        hits=("async function f(ids) {\n  for (const id of ids) {\n    await db.get(id);\n  }\n}\n", ("src/app.py", "async def f(ids):\n    for i in ids:\n        await db.get(i)\n")),
        clean=("async function f(ids) {\n  await db.getMany(ids);\n}\n", "async function f(s) {\n  for await (const c of s) {\n    use(c);\n  }\n}\n",
               "async function f() {\n  for (let attempt = 0; attempt < 3; attempt++) {\n    await fetchIt();\n  }\n}\n",
               "async function send(msg) {\n  for (let i = 0; i < 5; i++) {\n    try {\n      return await post(msg);\n    } catch {\n      await delay(250 * 2 ** i);\n    }\n  }\n}\n",
               "async function sweep(rows) {\n  // one at a time, to bound the load on the database\n  for (const row of rows) {\n    await db.clear(row.id);\n  }\n}\n",
               ("src/app.py", "async def drain(jobs):\n    for job in jobs:\n        while not await job.done():\n            await asyncio.sleep(POLL_S)\n")),
    ),
    Rule(
        id="regex-in-function", title="Regex built on every call", severity="low", category="perf", research="regex-in-function", languages=("ts", "py"),
        check=_regex_in_function,
        why="Compiling a regex costs far more than running it. Inside a function or loop, that cost repeats on every call.",
        fix="Compile it once as a module-level constant.",
        bad="function isSlug(s) {\n  return new RegExp('^[a-z-]+$').test(s);\n}", good="const SLUG = /^[a-z-]+$/;\nfunction isSlug(s) {\n  return SLUG.test(s);\n}",
        hits=("function f(s) {\n  return new RegExp('a+').test(s);\n}\n", "for (const s of xs) {\n  if (/a+b/.test(s)) n++;\n}\n", ("src/app.py", "import re\ndef f(s):\n    return re.compile('a+').match(s)\n")),
        clean=("const A = /a+/;\nfunction f(s) {\n  return A.test(s);\n}\n", ("src/app.py", "import re\nA = re.compile('a+')\ndef f(s):\n    return A.match(s)\n")),
    ),
    Rule(
        id="lookup-in-loop", title="Array scan inside a loop", severity="low", category="perf", research="lookup-in-loop", languages=("ts",),
        check=_lookup_in_loop,
        why="`.find` or `.includes` inside a loop scans the array once per item: O(n²). Unnoticeable at 50 items, a freeze at 50,000.",
        fix="Build a `Set` or `Map` once before the loop and look up in O(1).",
        bad="for (const o of orders) {\n  const u = users.find((u) => u.id === o.userId);\n}", good="const byId = new Map(users.map((u) => [u.id, u]));\nfor (const o of orders) {\n  const u = byId.get(o.userId);\n}",
        hits=("for (const o of orders) {\n  const u = users.find((u) => u.id === o.userId);\n}\n",), clean=("const byId = new Map();\nfor (const o of orders) {\n  const u = byId.get(o.userId);\n}\n",),
    ),
    Rule(
        id="blocking-in-async", title="Blocking call in async code", severity="medium", category="async", research="sync-io", languages=("py",),
        check=_blocking_in_async, example_lang="py",
        why="A blocking call inside `async def` freezes the event loop: every other request waits for this one.",
        fix="Use the async client (`httpx.AsyncClient`, `asyncio.sleep`, `aiofiles`) or `await asyncio.to_thread(...)`.",
        bad="async def fetch(u):\n    return requests.get(u, timeout=5)", good="async def fetch(u):\n    async with httpx.AsyncClient() as c:\n        return await c.get(u, timeout=5)",
        hits=("import time\nasync def f():\n    time.sleep(1)\n",), clean=("import asyncio\nasync def f():\n    await asyncio.sleep(1)\n",),
    ),
    Rule(
        id="fetch-without-timeout", title="fetch without a timeout", severity="low", category="errors", research="missing-timeout", languages=("ts",), scope="prod",
        check=_fetch_without_timeout,
        why="`fetch` has no default timeout. A hung upstream holds the request, the connection and the user until something else gives up.",
        fix="Pass `signal: AbortSignal.timeout(ms)`.",
        bad="const res = await fetch(url);", good="const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });",
        hits=("const r = await fetch(url);",),
        clean=("const r = await fetch(url, { signal: AbortSignal.timeout(5000) });",
               "export default {\n  async fetch(request: Request) {\n    return handle(request);\n  },\n};", "return env.ASSETS.fetch(request);"),
    ),
    Rule(
        id="no-assertion", title="Test without an assertion", severity="medium", category="tests", research="no-assertion", languages=("ts", "py"), scope="test",
        check=_no_assertion,
        why="A test with no assertion only checks that nothing throws. It stays green when the code returns the wrong answer.",
        fix="Assert on the result, the state change, or the error you expect.",
        bad='it("computes tax", () => {\n  computeTax(order);\n});', good='it("computes tax", () => {\n  expect(computeTax(order)).toBe(8.25);\n});',
        hits=('it("works", () => {\n  run();\n});\n', ("tests/test_a.py", "def test_a():\n    run()\n")),
        clean=('it("works", () => {\n  expect(run()).toBe(1);\n});\n', ("tests/test_a.py", "def test_a():\n    with pytest.raises(ValueError):\n        run()\n")),
    ),
    Rule(
        id="mock-of-subject", title="Mocks the code under test", severity="high", category="tests", research="mock-heavy", languages=("ts", "py"), scope="test",
        check=_mock_of_subject,
        why="When a test mocks the module it's named after, it tests the mock. It will pass while the real code is broken.",
        fix="Mock only the edges (network, clock) or use real collaborators; never the subject itself.",
        bad='// billing.test.ts\nvi.mock("./billing");', good='// billing.test.ts\nvi.mock("./payments-client");',
        hits=(("src/billing.test.ts", 'vi.mock("./billing");\nit("a", () => { expect(1).toBe(1); });\n'), ("tests/test_billing.py", "@patch('app.billing.charge')\ndef test_a(m):\n    assert m\n")),
        clean=(("src/billing.test.ts", 'vi.mock("./payments-client");\nit("a", () => { expect(1).toBe(1); });\n'),),
    ),
    Rule(
        id="restating-comment", title="Comment repeats the code", severity="low", category="slop", research="restating-comment", languages=("ts", "py", "c"),
        check=_restating_comment,
        why="`// increment counter` above `counter++` doubles the reading and goes stale when the code changes. It's the most common AI comment.",
        fix="Delete it. Write comments for what the code can't say: why, constraints, links.",
        bad="// Get the user\nconst user = getUser(id);", good="const user = getUser(id);",
        hits=("// Get the user\nconst user = getUser(id);\n", ("src/app.py", "# return the user\nreturn user\n")),
        clean=("// Cached: lookups repeat within one request\nconst user = getUser(id);\n",),
    ),
    Rule(
        id="obvious-docstring", title="Docstring restates the name", severity="low", category="slop", research="restating-comment", languages=("py",),
        check=_obvious_docstring, example_lang="py",
        why="'Get the user.' on `get_user` tells nothing new. Docstrings earn their place with units, edge cases and failure modes.",
        fix="Delete it, or say what the name can't.",
        bad='def get_user(user_id):\n    """Get the user."""', good='def get_user(user_id):\n    """Return the user, or raise NotFound. Reads the replica."""',
        hits=('def get_user(user_id):\n    """Gets the user."""\n    return 1\n',), clean=('def get_user(user_id):\n    """Read from the replica; may lag by a second."""\n    return 1\n',),
    ),
    Rule(
        id="else-after-return", title="else after return", severity="low", category="design", research="else-after-return", languages=("ts", "py"),
        check=_unreachable_and_else,
        why="When the `if` branch returns, the `else` only adds indentation. Early returns keep the main path flat.",
        fix="Drop the `else` and dedent its body.",
        bad="if (!user) {\n  return null;\n} else {\n  return user.name;\n}", good="if (!user) return null;\nreturn user.name;",
        hits=("function f(u) {\n  if (!u) {\n    return null;\n  } else {\n    return u.name;\n  }\n}\n", ("src/app.py", "def f(u):\n    if not u:\n        return None\n    else:\n        return u.name\n")),
        clean=("function f(u) {\n  if (!u) return null;\n  return u.name;\n}\n",),
    ),
    Rule(
        id="unreachable-code", title="Unreachable code", severity="medium", category="design", research="dead-code", languages=("ts", "py"),
        check=_unreachable_and_else,
        why="Code after a `return` never runs. It misleads readers and usually means a merge or edit went wrong.",
        fix="Delete it, or move it before the return if it was meant to run.",
        bad="return total;\nlog(total);", good="log(total);\nreturn total;",
        hits=("function f() {\n  return 1;\n  go();\n}\n", ("src/app.py", "def f():\n    return 1\n    go()\n")),
        clean=("function f() {\n  go();\n  return 1;\n}\n",),
    ),
    Rule(
        id="mutable-default", title="Mutable default argument", severity="high", category="errors", research="mutable-default", languages=("py",),
        check=_mutable_default, example_lang="py",
        why="Python evaluates defaults once. A list or dict default is shared by every call, so state leaks between calls.",
        fix="Default to `None` and create the value inside the function.",
        bad="def add(item, items=[]):\n    items.append(item)", good="def add(item, items=None):\n    items = [] if items is None else items",
        hits=("def f(x=[]):\n    return x\n", "def f(*, x={}):\n    return x\n"), clean=("def f(x=None):\n    return x\n",),
    ),
    Rule(
        id="magic-number", title="Unnamed number", severity="low", category="hygiene", research="magic-number", languages=("ts", "py", "c"), scope="prod",
        check=_magic_number,
        why="`86400000` or `3500` means nothing at the call site. When it changes, someone has to find every copy.",
        fix="Name it with its unit: `const DAY_MS = 86_400_000`.",
        bad="setTimeout(retry, 3500);", good="const RETRY_DELAY_MS = 3_500;\nsetTimeout(retry, RETRY_DELAY_MS);",
        hits=("setTimeout(retry, 3500);", "if (size > 8192) return res.status(400).end();"),
        clean=("const RETRY_MS = 3500;\nsetTimeout(retry, RETRY_MS);", "res.status(404);", "if (req.method !== 'POST') return res.status(405).end();",
               "return new Response(null, { status: 413 });", "ws.close(1001, 'going away');", ("src/app.py", "_RANGES = (range(100, 600), range(4000, 5000))\n"), "const o = {\n  compactionThreshold: 200_000,\n};", ("src/a.css", ".t { font-weight: 560; z-index: 1200; }\n")),
    ),
    Rule(
        id="import-in-function", title="Import inside a function", severity="low", category="design", research="unjustified-lazy-import", languages=("py",), scope="prod",
        check=_import_in_function, example_lang="py",
        why="A project module imported inside a function hides a dependency from the top of the file, and it usually means two modules import each other. The cycle is still there; it now fails only on the path that runs the import.",
        fix="Move the shared code into a module both can import at the top, or pass the dependency in.",
        bad="def run():\n    from pkg.loop import step\n    return step()", good="from pkg.steps import step\n\ndef run():\n    return step()",
        hits=(("src/pkg/steps.py", "def run():\n    from pkg.loop import step\n    return step()\n"), ("src/pkg/steps.py", "def run():\n    from .loop import step\n    return step()\n")),
        clean=(("src/pkg/steps.py", "def run():\n    import torch\n    return torch.zeros(1)\n"), ("src/pkg/steps.py", "from pkg.loop import step\n\ndef run():\n    return step()\n"),
               ("src/pkg/main.py", "import argparse\n\ndef run():\n    from pkg.loop import step\n    return step()\n")),
    ),
    Rule(
        id="effect-no-deps", title="useEffect without dependencies", severity="medium", category="react", research="react-effects", languages=("ts",),
        check=_effect_rules,
        why="An effect with no dependency array runs after every render. It's a common source of loops and wasted work.",
        fix="List the values it reads, or `[]` to run once.",
        bad="useEffect(() => { track(page); });", good="useEffect(() => { track(page); }, [page]);",
        hits=("useEffect(() => {\n  track(page);\n});\n",), clean=("useEffect(() => {\n  track(page);\n}, [page]);\n",),
    ),
    Rule(
        id="effect-fetch", title="Data fetching in useEffect", severity="medium", category="react", research="react-effects", languages=("ts",),
        check=_effect_rules,
        why="Fetching in an effect races when props change quickly, double-fetches in Strict Mode and has no cache.",
        fix="Use the framework's data loading (server components, loaders) or a query library.",
        bad="useEffect(() => {\n  fetch(`/api/u/${id}`).then(setUser);\n}, [id]);", good="const { data: user } = useQuery(['user', id], () => getUser(id));",
        hits=("useEffect(() => {\n  fetch(url).then(setUser);\n}, [url]);\n",), clean=("useEffect(() => {\n  track(page);\n}, [page]);\n",),
    ),
    Rule(
        id="derived-state-effect", title="Effect that copies into state", severity="low", category="react", research="react-effects", languages=("ts",),
        check=_effect_rules,
        why="Setting state from an effect to mirror props or other state costs an extra render and drifts out of sync.",
        fix="Compute the value during render (`const full = first + ' ' + last`), with `useMemo` if it's expensive.",
        bad="useEffect(() => {\n  setFull(first + ' ' + last);\n}, [first, last]);", good="const full = first + ' ' + last;",
        hits=("useEffect(() => {\n  setFull(a + b);\n}, [a, b]);\n",), clean=("const full = a + b;\n",),
    ),
    Rule(
        id="component-let", title="Reassigned let in a component", severity="medium", category="react", research="component-let", languages=("ts",),
        check=_component_let,
        why="A component runs top to bottom on every render, so a `let` there starts over each time. Values built by reassigning it in branches are hard to follow, and writes from handlers are lost on the next render.",
        fix="Compute the value with `const` and one expression or a small helper. Keep values that must survive a render in state or a ref.",
        bad="function Badge({ status }) {\n  let label = 'Unknown';\n  if (status === 'ok') label = 'Healthy';\n  else if (status === 'warn') label = 'Degraded';\n  return <span>{label}</span>;\n}",
        good="const LABELS = { ok: 'Healthy', warn: 'Degraded' };\n\nfunction Badge({ status }) {\n  return <span>{LABELS[status] ?? 'Unknown'}</span>;\n}",
        hits=(
            ("src/badge.tsx", "export function Badge({ status }) {\n  let label = 'Unknown';\n  if (status === 'ok') label = 'Healthy';\n  else if (status === 'warn') label = 'Degraded';\n  return <span>{label}</span>;\n}\n"),
            ("src/counter.tsx", "const Counter = () => {\n  let count = 0;\n  return <button onClick={() => count++}>{count}</button>;\n};\n"),
            ("src/list.tsx", "export const List = ({ items }: Props) => {\n  let total = 0;\n  for (const item of items) {\n    total += item.price;\n  }\n  return <p>{total}</p>;\n};\n"),
        ),
        clean=(
            ("src/badge.tsx", "export function Badge({ status }) {\n  const label = status === 'ok' ? 'Healthy' : 'Unknown';\n  return <span>{label}</span>;\n}\n"),
            ("src/form.tsx", "export function Form() {\n  function onSubmit() {\n    let tries = 0;\n    tries++;\n    send(tries);\n  }\n  return <form onSubmit={onSubmit} />;\n}\n"),
            ("src/total.ts", "export function total(xs) {\n  let t = 0;\n  for (const x of xs) t += x;\n  return t;\n}\n"),
            ("src/view.tsx", "export function View({ rows }) {\n  let shown = rows.slice(0, 5);\n  return <ul>{shown.map((r) => <li key={r.id}>{r.name}</li>)}</ul>;\n}\n"),
            ("src/hook.ts", "export function Helper(xs) {\n  let n = 0;\n  n += xs.length;\n  return n;\n}\n"),
        ),
    ),
]


RULES_BY_ID = {r.id: r for r in RULES}
