"use strict";
/* redline viewer: whole files with inline diffs, flags as comments, a map rail, and exports. */

const M = window.MANIFEST;
const RULES = Object.fromEntries(M.rules.map((r) => [r.id, r]));
const ITEMS = M.groups.flatMap((g) => g.items.map((it) => ({ ...it, group: g.name })));
const SEVS = ["high", "medium", "low"];
const CTX = 3;
const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const icon = (name, cls = "") => `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const cicon = (cat) => `<svg class="cicon" aria-hidden="true"><use href="#i-c-${cat}"/></svg>`;

/*
 * Syntax colour. Each language is a small grammar: comment and string delimiters, keywords and literals, and a few
 * extras (decorators, $variables, markup tags, keys). A file's new side is scanned once, top to bottom, so block
 * comments and multi-line strings carry from line to line; removed lines are scanned on their own.
 */
const words = (s) => new Set(s.split(" "));
const C_LIKE = { line: ["//"], block: ["/*", "*/"], quotes: "\"'", types: true, calls: true };
const JS_KW = words("break case catch class const continue debugger default delete do else enum export extends finally for from function if import in instanceof interface let new of return switch throw try type typeof var void while with yield async await implements package private protected public readonly static abstract declare namespace module keyof infer satisfies as is get set override");
const JVM_KW = words("abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for if implements import instanceof int interface long native new package private protected public return short static super switch synchronized throw throws transient try void volatile while var val fun when object companion data sealed override open internal lateinit by in is as typealias suspend inline init constructor where func let guard struct extension protocol self mutating weak defer repeat fileprivate operator some any using namespace readonly record async await yield foreach lock out ref params base event delegate get set required late library part show hide mixin");
const GRAMMARS = {
  js: { ...C_LIKE, quotes: "\"'", multi: ["`"], kw: JS_KW, bi: words("true false null undefined this super NaN Infinity"), deco: true, jsx: true },
  py: { line: ["#"], quotes: "\"'", multi: ['"""', "'''"], kw: words("and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case"), bi: words("True False None self cls"), deco: true, types: true, calls: true },
  go: { ...C_LIKE, multi: ["`"], kw: words("break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var"), bi: words("true false nil iota"), tw: words("int int8 int16 int32 int64 uint uint8 uint16 uint32 uint64 uintptr float32 float64 complex64 complex128 string bool byte rune error any") },
  rs: { ...C_LIKE, quotes: "\"", kw: words("as async await break const continue crate dyn else enum extern fn for if impl in let loop match mod move mut pub ref return static struct super trait type unsafe use where while"), bi: words("true false self Self None Some Ok Err"), tw: words("i8 i16 i32 i64 i128 isize u8 u16 u32 u64 u128 usize f32 f64 bool char str"), deco: "#" },
  jvm: { ...C_LIKE, multi: ['"""'], kw: JVM_KW, bi: words("true false null nil this self super Self it"), deco: true },
  c: { ...C_LIKE, pre: true, kw: words("auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while class namespace template typename public private protected virtual override friend operator new delete this using try catch throw constexpr noexcept static_cast dynamic_cast reinterpret_cast const_cast bool explicit mutable decltype"), bi: words("true false nullptr NULL") },
  rb: { line: ["#"], quotes: "\"'", kw: words("alias and begin break case class def defined do else elsif end ensure for if in module next not or redo rescue retry return super then undef unless until when while yield require require_relative attr_accessor attr_reader private protected public lambda proc"), bi: words("true false nil self"), ivar: true, sym: true, types: true, calls: true },
  php: { ...C_LIKE, line: ["//", "#"], vars: true, kw: words("abstract and array as break callable case catch class clone const continue declare default do echo else elseif empty extends final finally fn for foreach function global if implements include instanceof interface isset list match namespace new or print private protected public readonly require require_once return static switch throw trait try unset use var while yield"), bi: words("true false null TRUE FALSE NULL") },
  sh: { line: ["#"], quotes: "\"'", vars: true, kw: words("if then else elif fi for while until do done case esac function in return local export readonly declare unset shift exit break continue source alias set trap eval exec select time") },
  sql: { line: ["--"], block: ["/*", "*/"], quotes: "'\"", ci: true, kw: words("select from where and or not insert into values update set delete create table alter drop index join left right inner outer full cross on as group by order having limit offset union all distinct case when then else end is in exists between like ilike primary key foreign references default constraint unique check returning with recursive asc desc begin commit rollback transaction view trigger function returns language if replace grant revoke to add column rename cascade materialized using lateral filter over partition window"), bi: words("null true false"), tw: words("int integer bigint smallint serial bigserial text varchar char boolean bool timestamp timestamptz date time interval numeric decimal real float uuid json jsonb bytea") },
  lua: { line: ["--"], block: ["--[[", "]]"], quotes: "\"'", kw: words("and break do else elseif end for function goto if in local not or repeat return then until while"), bi: words("true false nil self"), calls: true },
  css: { block: ["/*", "*/"], quotes: "\"'", css: true },
  json: { quotes: "\"", json: true, bi: words("true false null"), line: ["//"], block: ["/*", "*/"] },
  yaml: { line: ["#"], quotes: "\"'", yaml: true, bi: words("true false null yes no on off True False Null") },
  toml: { line: ["#"], quotes: "\"'", multi: ['"""', "'''"], toml: true, bi: words("true false") },
  docker: { line: ["#"], quotes: "\"'", vars: true, ci: true, first: true, kw: words("from run cmd copy add env arg workdir expose entrypoint user volume label healthcheck shell onbuild stopsignal"), bi: words("as") },
  make: { line: ["#"], quotes: "\"'", vars: true, make: true },
  markup: { markup: true },
  md: { md: true },
};
const BY_EXT = {
  js: "js", jsx: "js", ts: "js", tsx: "js", mjs: "js", cjs: "js", mts: "js", cts: "js", svelte: "js",
  py: "py", pyi: "py", go: "go", rs: "rs",
  java: "jvm", kt: "jvm", kts: "jvm", scala: "jvm", swift: "jvm", cs: "jvm", dart: "jvm", groovy: "jvm", gradle: "jvm", proto: "jvm",
  c: "c", h: "c", cc: "c", cpp: "c", cxx: "c", hpp: "c", hh: "c", m: "c", mm: "c",
  rb: "rb", rake: "rb", gemspec: "rb", php: "php", sh: "sh", bash: "sh", zsh: "sh", fish: "sh", env: "sh",
  sql: "sql", lua: "lua", css: "css", scss: "css", sass: "css", less: "css",
  json: "json", jsonc: "json", json5: "json", yml: "yaml", yaml: "yaml", toml: "toml", ini: "toml", cfg: "toml",
  html: "markup", htm: "markup", xml: "markup", svg: "markup", vue: "markup", xhtml: "markup", plist: "markup",
  md: "md", mdx: "md", markdown: "md",
};
const BY_NAME = { Dockerfile: "docker", Containerfile: "docker", Makefile: "make", GNUmakefile: "make", Gemfile: "rb", Rakefile: "rb", ".bashrc": "sh", ".zshrc": "sh", ".profile": "sh", ".env": "sh" };
function grammarOf(path) {
  const name = path.split("/").pop();
  const ext = name.includes(".") ? name.split(".").pop().toLowerCase() : "";
  const id = BY_NAME[name] || (name.startsWith("Dockerfile") ? "docker" : BY_EXT[ext]);
  return id ? GRAMMARS[id] : null;
}

const ID0 = /[A-Za-z_$]/, ID = /[\w$]/;
const NUM_AT = /(?:0[xX][\da-fA-F_]+|0[bB][01_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?)[a-zA-Z%]*/y;
/* Where a JSX tag can open: after these, `<Name` is markup, not a comparison or a type argument. */
const JSX_BEFORE = new Set(["", "(", ",", "=", ":", "?", "&", "|", "{", "}", ">", "[", "!"]);
const MAX_SCAN = 2000;

/* One line's classes, character by character, and the open comment or string it leaves for the next line. */
function scan(text, g, open) {
  const n = text.length, out = new Array(n).fill("");
  if (!g || n > MAX_SCAN) return [out, null];
  if (g.markup) return [scanMarkup(text, out, open), scanMarkup.open];
  if (g.md) return [scanMd(text, out), null];
  let i = 0;
  if (open) {
    const j = text.indexOf(open.end);
    if (j < 0) { out.fill(open.cls); return [out, open]; }
    i = j + open.end.length; out.fill(open.cls, 0, i);
  }
  const first = text.search(/\S/);
  if (g.pre && first >= 0 && text[first] === "#") { out.fill("d", first); return [out, null]; }
  if (g.yaml && first >= 0 && i === 0) {
    const m = /^(\s*(?:- +)?)([^\s#:'"][^:#]*?|"[^"]*"|'[^']*')\s*:(?=\s|$)/.exec(text);
    if (m) { out.fill("key", m[1].length, m[1].length + m[2].length); i = m[0].length; }
  }
  if (g.toml && first >= 0 && i === 0) {
    if (text[first] === "[") { out.fill("t", first); return [out, null]; }
    const m = /^(\s*)([\w.\-"']+)\s*=/.exec(text);
    if (m) { out.fill("key", m[1].length, m[1].length + m[2].length); i = m[0].length; }
  }
  if (g.make && first === 0) {
    const m = /^([\w.\-/ ]+?)\s*(::?=|\?=|\+=|:)/.exec(text);
    if (m) { out.fill(m[2] === ":" ? "f" : "key", 0, m[1].length); i = m[1].length; }
  }
  let prev = "";  // the last non-space character before i, for JSX
  while (i < n) {
    const ch = text[i];
    if (g.block && text.startsWith(g.block[0], i)) {
      const j = text.indexOf(g.block[1], i + g.block[0].length);
      if (j < 0) { out.fill("cm", i); return [out, { end: g.block[1], cls: "cm" }]; }
      out.fill("cm", i, j + g.block[1].length); i = j + g.block[1].length; continue;
    }
    if (g.line && g.line.some((c) => text.startsWith(c, i)) && !(ch === "#" && g.vars && text[i - 1] === "$")) { out.fill("cm", i); break; }
    const q = g.multi?.find((m) => text.startsWith(m, i));
    if (q) {
      let j = i + q.length;
      while (j < n && !text.startsWith(q, j)) j += text[j] === "\\" ? 2 : 1;
      if (j >= n) { out.fill("s", i); return [out, { end: q, cls: "s" }]; }
      out.fill("s", i, j + q.length); i = j + q.length; prev = "s"; continue;
    }
    if (g.quotes?.includes(ch)) {
      let j = i + 1;
      while (j < n && text[j] !== ch) j += text[j] === "\\" ? 2 : 1;
      j = Math.min(n, j + 1);
      const key = g.json && /^\s*:/.test(text.slice(j));
      out.fill(key ? "key" : "s", i, j); i = j; prev = "s"; continue;
    }
    if (g.vars && ch === "$" && (text[i + 1] === "{" || text[i + 1] === "(")) {
      const close = text[i + 1] === "{" ? "}" : ")", j = text.indexOf(close, i + 2);
      const end = j < 0 ? n : j + 1; out.fill("v", i, end); i = end; continue;
    }
    if (g.vars && ch === "$" && /[\w@#?*!-]/.test(text[i + 1] || "")) {
      let j = i + 1; if (/\w/.test(text[j])) while (j < n && /\w/.test(text[j])) j++; else j++;
      out.fill("v", i, j); i = j; continue;
    }
    if (g.ivar && ch === "@" && ID0.test(text[i + 1] || "")) { let j = i + 1; while (j < n && ID.test(text[j])) j++; out.fill("v", i, j); i = j; continue; }
    if (g.sym && ch === ":" && ID0.test(text[i + 1] || "") && text[i - 1] !== ":") { let j = i + 1; while (j < n && /[\w?!]/.test(text[j])) j++; out.fill("n", i, j); i = j; continue; }
    if (g.deco && (ch === "@" || (g.deco === "#" && ch === "#" && text[i + 1] === "[")) && (ID0.test(text[i + 1] || "") || text[i + 1] === "[")) {
      let j = i + 1; while (j < n && /[\w.$[\]]/.test(text[j])) j++; out.fill("d", i, j); i = j; continue;
    }
    if (g.css && ch === "@") { let j = i + 1; while (j < n && /[\w-]/.test(text[j])) j++; out.fill("k", i, j); i = j; continue; }
    if (g.css && ch === "#" && /[\da-fA-F]/.test(text[i + 1] || "") && text.lastIndexOf(":", i) > text.lastIndexOf("{", i)) {
      let j = i + 1; while (j < n && /[\da-fA-F]/.test(text[j])) j++; out.fill("n", i, j); i = j; continue;
    }
    if (g.jsx && ch === "<" && /[A-Za-z/]/.test(text[i + 1] || "") && JSX_BEFORE.has(prev) || (g.jsx && ch === "<" && /^\s*(return\s*)?$/.test(text.slice(0, i)) && /[A-Za-z]/.test(text[i + 1] || ""))) {
      let j = i + 1; if (text[j] === "/") j++;
      const s = j; while (j < n && /[\w.:-]/.test(text[j])) j++;
      out.fill("tg", s, j); i = j; prev = "tg";
      // Attributes up to the tag's end on this line.
      while (i < n && text[i] !== ">") {
        if (text[i] === "{") break;
        if (/[A-Za-z_]/.test(text[i]) && !ID.test(text[i - 1])) { let k = i; while (k < n && /[\w:-]/.test(text[k])) k++; if (text[k] === "=" || /\s|\/|>/.test(text[k] || " ")) out.fill("at", i, k); i = k; continue; }
        if (text[i] === '"' || text[i] === "'") { const qc = text[i]; let k = i + 1; while (k < n && text[k] !== qc) k++; out.fill("s", i, k + 1); i = k + 1; continue; }
        i++;
      }
      continue;
    }
    if (ID0.test(ch) && (i === 0 || !ID.test(text[i - 1]))) {
      let j = i + 1; while (j < n && (ID.test(text[j]) || (g.css && text[j] === "-"))) j++;
      const w = text.slice(i, j), lw = g.ci ? w.toLowerCase() : w;
      let k = j; while (k < n && text[k] === " ") k++;
      let cls = "";
      if (g.css) {
        const before = text.slice(0, i).trimEnd().slice(-1);
        const prop = text[k] === ":" && ("{;(".includes(before || "{") && (before || /^:\s|^:$/.test(text.slice(k))));
        cls = prop ? "at" : text[i - 1] === "." || text[i - 1] === "#" ? "t" : "";
      }
      else if (g.kw?.has(lw) && text[i - 1] !== "." && (!g.first || i === first)) cls = "k";
      else if ((g.bi?.has(lw) || g.bi?.has(w)) && text[i - 1] !== ".") cls = "bi";
      else if (g.tw?.has(lw)) cls = "t";
      else if (g.calls !== false && !g.json && text[k] === "(") cls = "f";
      else if (g.types && /^[A-Z][a-z0-9]/.test(w)) cls = "t";
      else if (g.types && w.length > 1 && /^[A-Z][A-Z0-9_]+$/.test(w)) cls = "bi";
      if (g.css && cls === "t") { out.fill("t", i - 1, j); } else out.fill(cls, i, j);
      i = j; prev = w; continue;
    }
    if (/\d/.test(ch) && (i === 0 || !ID.test(text[i - 1]))) {
      NUM_AT.lastIndex = i; const m = NUM_AT.exec(text);
      if (m) { out.fill("n", i, i + m[0].length); i += m[0].length; prev = "n"; continue; }
    }
    if (ch !== " " && ch !== "\t") prev = ch;
    i++;
  }
  return [out, null];
}
/* HTML, XML, SVG and Vue: tags, attributes, strings and comments. The open comment carries to the next line. */
function scanMarkup(text, out, open) {
  const n = text.length;
  let i = 0;
  scanMarkup.open = null;
  if (open) {
    const j = text.indexOf("-->");
    if (j < 0) { out.fill("cm"); scanMarkup.open = open; return out; }
    out.fill("cm", 0, j + 3); i = j + 3;
  }
  while (i < n) {
    if (text.startsWith("<!--", i)) {
      const j = text.indexOf("-->", i + 4);
      if (j < 0) { out.fill("cm", i); scanMarkup.open = { end: "-->", cls: "cm" }; return out; }
      out.fill("cm", i, j + 3); i = j + 3; continue;
    }
    if (text[i] === "<" && /[A-Za-z/!?]/.test(text[i + 1] || "")) {
      let j = i + 1; if (/[/!?]/.test(text[j])) j++;
      const s = j; while (j < n && /[\w.:-]/.test(text[j])) j++;
      out.fill("tg", s, j); i = j;
      while (i < n && text[i] !== ">") {
        if (/[A-Za-z_:@#]/.test(text[i]) && !/[\w-]/.test(text[i - 1])) { let k = i; while (k < n && /[\w:@#.-]/.test(text[k])) k++; out.fill("at", i, k); i = k; continue; }
        if (text[i] === '"' || text[i] === "'") { const qc = text[i]; let k = i + 1; while (k < n && text[k] !== qc) k++; out.fill("s", i, k + 1); i = k + 1; continue; }
        i++;
      }
      continue;
    }
    if (text[i] === "&") { const m = /^&#?\w+;/.exec(text.slice(i)); if (m) { out.fill("n", i, i + m[0].length); i += m[0].length; continue; } }
    i++;
  }
  return out;
}
/* Markdown: headings, quotes, list markers, fences and inline code. */
function scanMd(text, out) {
  const m = /^(\s*)(#{1,6}\s|>|[-*+]\s|\d+[.)]\s|```|~~~)/.exec(text);
  if (m) {
    if (m[2][0] === "#") { out.fill("k", m[1].length); return out; }
    if (m[2] === ">") { out.fill("cm", m[1].length); return out; }
    if (m[2] === "```" || m[2] === "~~~") { out.fill("cm", m[1].length); return out; }
    out.fill("n", m[1].length, m[1].length + m[2].length);
  }
  for (const c of text.matchAll(/`[^`]+`/g)) out.fill("s", c.index, c.index + c[0].length);
  for (const c of text.matchAll(/\]\(([^)\s]+)\)/g)) out.fill("at", c.index + 2, c.index + 2 + c[1].length);
  return out;
}
/* The new side of a file, scanned once in order so multi-line comments and strings colour every line they cover. */
function fileTokens(f) {
  if (f.toks || !f.lines) return f.toks;
  let open = null;
  f.toks = f.lines.map((line) => { const [t, o] = scan(line, f.hl, open); open = o; return t; });
  return f.toks;
}
/* A line as HTML: syntax classes and flag marks. `n` is its new-side line number, when it has one. */
function lineHTML(text, f, marks, n) {
  if (!text) return "";
  const known = n && f.lines?.[n - 1] === text ? fileTokens(f)?.[n - 1] : null;
  const tok = known || scan(text, f.hl, null)[0];
  const mk = new Array(text.length).fill("");
  for (const [s, e, sev] of marks || []) for (let i = Math.max(0, s); i < Math.min(e, text.length); i++) if (!mk[i] || sev === "high") mk[i] = sev;
  let html = "", i = 0;
  while (i < text.length) {
    let j = i + 1;
    while (j < text.length && tok[j] === tok[i] && mk[j] === mk[i]) j++;
    let seg = esc(text.slice(i, j));
    if (tok[i]) seg = `<span class="${tok[i]}">${seg}</span>`;
    if (mk[i]) seg = `<mark class="hl ${mk[i]}">${seg}</mark>`;
    html += seg; i = j;
  }
  return html;
}

const md = (s) => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>");
/* A flag's message, made scannable: backticked and parenthesised code becomes code, and the words that carry the harm get a marker. */
const CODEISH = /[*=(){}[\]<>$._/\;:'"&]/;
const PAREN = /\(((?:[^()]|\([^()]*\)){2,90})\)/g;
const HARM = /\b(every|each|never|always|any|all|whole|nobody|silently|forever|again|twice|inside a loop|per item|N\+1|XSS|injection|race|leaks?|hangs?|swallows?|lost|wrong|unbounded|untrusted|arbitrary|remote code execution|rewrite the query)\b/gi;
function rich(s) {
  return String(s).split(/(`[^`]+`)/).map((part) => {
    if (part.length > 2 && part.startsWith("`") && part.endsWith("`")) return `<code>${esc(part.slice(1, -1))}</code>`;
    const codes = [];
    let t = part.replace(PAREN, (m, inner) => (CODEISH.test(inner) ? `(\u0000${codes.push(inner) - 1}\u0000)` : m));
    t = esc(t).replace(HARM, '<mark class="kw">$1</mark>');
    return t.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[+i])}</code>`);
  }).join("");
}
const narrow = () => matchMedia("(max-width: 980px)").matches;
/* The comic loader (loader.css): code prints in, the pen strikes line 4, a stamp lands. The site's components/loader.tsx draws the same. */
const LOADER_LINES = [58, 82, 44, 74, 66, 36];
/* A still comic panel for the doc's empty and error states: the same sheet as the loader, a stamp, a caption and a line. */
const sceneHTML = ({ cap, title, body = "", stamp = "", actions = "" }) => `<div class="scene"><div class="scene-art" aria-hidden="true"><div class="rl-sheet still" style="--f:3">${LOADER_LINES.map((w, i) => `<i class="${i === 3 ? "f" : ""}" style="--w:${w}%;--i:${i}"></i>`).join("")}</div>${stamp ? `<b class="scene-stamp ${stamp}">${icon(stamp === "ok" ? "check" : "x")}</b>` : ""}</div>
  <span class="rl-cap"><span>${esc(cap)}</span></span><h2>${title}</h2>${body ? `<p>${body}</p>` : ""}${actions ? `<div class="scene-acts">${actions}</div>` : ""}</div>`;
const loaderHTML = (label, cls = "") => `<div class="rl-load ${cls}" role="status"><div class="rl-sheet" aria-hidden="true" style="--f:3">${LOADER_LINES.map((w, i) => `<i class="${i === 3 ? "f" : ""}" style="--w:${w}%;--i:${i}"></i>`).join("")}<b class="rl-stamp"></b></div><span class="rl-cap"><span>${esc(label)}</span><span class="rl-dots" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span></span></div>`;

/* Hosts that embed the viewer (the web app) load this script on an empty page; it builds its own shell. */
if (!document.getElementById("app")) {
  document.body.insertAdjacentHTML("afterbegin", `<div class="app" id="app"><aside class="side" id="side" aria-label="Changes"></aside>
    <main class="main" id="main"><header class="bar" id="bar"></header><div class="scroller" id="scroller" tabindex="-1"><div class="doc" id="doc"></div></div>
    <canvas class="rail" id="rail" aria-label="Map of changes and flags" role="img"></canvas><div class="peek" id="peek" aria-hidden="true"></div></main><aside class="panel" id="panel" aria-label="Findings"></aside><div class="grip" id="grip-side" role="separator" aria-orientation="vertical" aria-label="Resize the changes sidebar" tabindex="0"></div><div class="grip" id="grip-panel" role="separator" aria-orientation="vertical" aria-label="Resize the findings panel" tabindex="0"></div></div>
    <div class="scrim" id="scrim"></div><dialog class="modal" id="modal"></dialog><div class="toast" id="toast" role="status" aria-live="polite"></div><div class="tip" id="tip" role="tooltip"></div>`);
}
if (window.REDLINE_ICONS) document.body.insertAdjacentHTML("afterbegin", window.REDLINE_ICONS);

/* Embeds (the site's home page) set the starting state in the URL and never read or write this browser's saved state:
   ?embed&view=split|whole|changes&panel=0&tab=rules&rule=<id>&explain=<rule>&export=agent|markdown|github */
const Q = new URLSearchParams(location.search);
const EMBED = Q.has("embed");
/* The Mac app hosts the viewer in a web view: it supplies changes on request, keeps them live, and opens files in the user's editor. */
const HOST = window.webkit?.messageHandlers?.redline || null;
function openInEditor(fileIdx, line) {
  const f = DATA[S.id]?.files[fileIdx];
  if (HOST && f && f.status !== "deleted") HOST.postMessage({ type: "open", id: S.id, path: f.path, line: line || 1 });
}
/* A request the host answers later: the promise settles when it calls redline.reply with this number. */
const CALLS = new Map();
let callN = 0;
function ask(type, body) {
  return new Promise((ok, no) => { const cb = ++callN; CALLS.set(cb, [ok, no]); HOST.postMessage({ type, cb, ...body }); });
}
if (EMBED) document.documentElement.classList.add("embed");
if (HOST) document.documentElement.classList.add("host");

/* Storage: per-viewer conveniences only. */
const store = {
  get(k, d) { if (EMBED) return d; try { const v = localStorage.getItem("rl:" + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { if (EMBED) return; try { localStorage.setItem("rl:" + k, JSON.stringify(v)); } catch { /* private mode */ } },
};

/* Change data arrives as data/<id>.js calling redline.load(...), which also works from file://. */
const DATA = {};
const FAILED = {};
const waiting = {};
window.redline = {
  load(d) { DATA[d.id] = prepare(d); delete FAILED[d.id]; (waiting[d.id] || []).forEach((f) => f(DATA[d.id])); delete waiting[d.id]; },
  /* Host only: a change could not be read. */
  fail(id, msg) { FAILED[id] = msg; (waiting[id] || []).forEach((f) => f(null)); delete waiting[id]; },
  /* Host only: work under way with nothing to show yet, such as reading a repository just added. */
  busy(label) { $("#doc").innerHTML = loaderHTML(label); },
  /* Host only: the answer to ask(). */
  reply(cb, err, value) { const c = CALLS.get(cb); CALLS.delete(cb); if (c) { if (err) c[1](new Error(err)); else c[0](value); } },
  /* Host only: a row's counts once its change is read. */
  row(r) {
    for (const it of [...M.groups.flatMap((g) => g.items), ...ITEMS]) if (it.id === r.id) Object.assign(it, r, { pending: false });
    renderSide(); if (S.id === r.id) renderBar();
  },
  /* Host only: the change list moved (a save, a commit, a new pull request). Changes in `details` replace loaded ones; `stale` ones reload. */
  update({ groups, details = [], stale = [], setup }) {
    M.groups = groups;
    if (setup !== undefined) M.setup = setup;
    ITEMS.length = 0;
    ITEMS.push(...groups.flatMap((g) => g.items.map((it) => ({ ...it, group: g.name }))));
    for (const id of stale) { delete DATA[id]; delete FAILED[id]; }
    for (const d of details) { DATA[d.id] = prepare(d); delete FAILED[d.id]; }
    // The welcome stays up until a repository is added, whatever else arrives.
    if (S.id === null && M.setup) { renderSide(); renderDoc(); return; }
    if (!ITEMS.some((x) => x.id === S.id)) {
      const last = store.get("last", null), next = ITEMS.find((x) => x.id === last) || ITEMS[0];
      if (next) openChange(next.id); else { S.id = null; render(); }
      return;
    }
    if (details.some((d) => d.id === S.id) || stale.includes(S.id)) {
      const sc = $("#scroller"), y = sc.scrollTop;
      renderSide(); renderBar(); renderPanel();
      renderDoc().then(() => { sc.scrollTop = y; renderSide(); renderBar(); renderPanel(); });
    } else { renderSide(); renderBar(); }
  },
};
(window.REDLINE_PRELOAD || []).forEach((d) => window.redline.load(d));
function loadChange(id) {
  return new Promise((resolve) => {
    if (DATA[id]) return resolve(DATA[id]);
    const first = !waiting[id];
    (waiting[id] = waiting[id] || []).push(resolve);
    if (first && HOST) HOST.postMessage({ type: "load", id });
    else if (first) {
      const s = document.createElement("script");
      s.src = `data/${encodeURIComponent(id)}.js?v=${encodeURIComponent(M.built)}`;
      s.onerror = () => { (waiting[id] || []).forEach((f) => f(null)); delete waiting[id]; };
      document.head.appendChild(s);
    }
  });
}

function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

function prepare(d) {
  d.findings = [];
  d.files.forEach((f, fi) => {
    f.idx = fi;
    f.hl = grammarOf(f.path);
    f.diffLines = new Set();  // new-side lines GitHub accepts review comments on
    for (const [, n0, , rows] of f.hunks) { let n = n0; for (const row of rows) if (row[0] !== "-") f.diffLines.add(n++); }
    const seen = {};
    f.findings.forEach(([rule, line, end, spans, msg, added]) => {
      if (!RULES[rule]) return;
      const text = f.lines ? f.lines[line - 1] ?? "" : "";
      const base = `${f.path}|${rule}|${hash(text.trim())}`;
      seen[base] = (seen[base] || 0) + 1;
      d.findings.push({ fid: `${base}|${seen[base]}`, rule, r: RULES[rule], file: f, path: f.path, line, end, spans, msg, added: !!added, text });
    });
  });
  return d;
}

/* State */
const S = {
  id: null, tab: "changes", view: store.get("view", "whole"), comments: store.get("comments", true), panel: store.get("panel", true),
  sideOn: store.get("side", true), sideW: store.get("sideW", null), panelW: store.get("panelW", null),
  showOld: store.get("showOld", false), ruleOff: new Set(store.get("ruleOff", [])), sevOff: new Set(store.get("sevOff", [])),
  dismissed: store.get("dismissed", {}), reviewed: store.get("reviewed", {}), open: new Set(), expanded: new Set(), wasOpen: new Set(),
  folded: new Set(), cur: null, focusRule: null, ruleScope: "hits", dismissing: null,
};
if (["whole", "split", "changes"].includes(Q.get("view"))) S.view = Q.get("view");
if (Q.get("panel") === "0") S.panel = false;
const save = () => {
  store.set("view", S.view); store.set("comments", S.comments); store.set("panel", S.panel); store.set("showOld", S.showOld);
  store.set("side", S.sideOn); store.set("sideW", S.sideW); store.set("panelW", S.panelW);
  store.set("ruleOff", [...S.ruleOff]); store.set("sevOff", [...S.sevOff]); store.set("dismissed", S.dismissed); store.set("reviewed", S.reviewed);
};
const reviewKey = (it) => `${it.id}@${it.key}`;
const isOn = (f) => !S.ruleOff.has(f.rule) && !S.sevOff.has(f.r.severity) && (f.added || S.showOld);
const shown = (f) => isOn(f) && !S.dismissed[f.fid];

/* The redline mark, the same shapes as the site's (components/logo.tsx): an r on a tilted tile, its arm the red line. */
const WORDMARK = '<svg class="wordmark" viewBox="0 0 100.2 28" aria-hidden="true"><path fill="currentColor" d="M0 26H4V17.5C4 15.01 6.01 13 8.5 13H11.6V9H8.5C3.81 9 0 12.81 0 17.5ZM30.6 17.5C30.6 17.21 30.59 16.92 30.56 16.63C30.56 16.62 30.55 16.61 30.55 16.6C30.1 12.33 26.49 9 22.1 9C17.41 9 13.6 12.81 13.6 17.5C13.6 22.19 17.41 26 22.1 26C25.51 26 28.45 23.99 29.8 21.1H24.8C24.05 21.67 23.11 22 22.1 22C20.22 22 18.6 20.84 17.93 19.2H30.43C30.52 18.78 30.57 18.34 30.59 17.9C30.6 17.77 30.6 17.63 30.6 17.5ZM17.69 16.6C18.11 14.55 19.92 13 22.1 13C24.28 13 26.09 14.55 26.51 16.6H17.69ZM45.6 26H49.6V2L45.6 4.2V10.29C44.29 9.47 42.75 9 41.1 9C36.41 9 32.6 12.81 32.6 17.5C32.6 22.19 36.41 26 41.1 26C42.75 26 44.29 25.53 45.6 24.71ZM45.6 17.5C45.6 19.99 43.59 22 41.1 22C38.61 22 36.6 19.99 36.6 17.5C36.6 15.01 38.61 13 41.1 13C43.59 13 45.6 15.01 45.6 17.5ZM51.6 26H55.6V2L51.6 4.2ZM80.6 17.5C80.6 12.81 76.79 9 72.1 9C67.41 9 63.6 12.81 63.6 17.5V26H67.6V17.5C67.6 15.01 69.61 13 72.1 13C74.59 13 76.6 15.01 76.6 17.5V26H80.6ZM99.6 17.5C99.6 17.21 99.59 16.92 99.56 16.63C99.56 16.62 99.55 16.61 99.55 16.6C99.1 12.33 95.49 9 91.1 9C86.41 9 82.6 12.81 82.6 17.5C82.6 22.19 86.41 26 91.1 26C94.51 26 97.45 23.99 98.8 21.1H93.8C93.05 21.67 92.11 22 91.1 22C89.22 22 87.6 20.84 86.93 19.2H99.43C99.52 18.78 99.57 18.34 99.59 17.9C99.6 17.77 99.6 17.63 99.6 17.5ZM86.69 16.6C87.11 14.55 88.92 13 91.1 13C93.28 13 95.09 14.55 95.51 16.6H86.69Z"/><g class="wm-i"><rect x="57.6" y="9" width="4" height="17"/><rect class="wm-dot" x="57" y="1.4" width="5.2" height="5.2"/></g></svg>';
const LOGO = '<svg class="logo-mark" viewBox="0 0 44 32" aria-hidden="true"><rect class="lm-tile" x="2" y="3" width="26" height="26" rx="1.5" transform="rotate(-5 15 16)"/><path class="lm-r" d="M8 26V17A7 7 0 0 1 15 10H18V16H16A2 2 0 0 0 14 18V26Z"/><rect class="lm-line" x="18" y="10" width="25" height="6"/></svg>';

/* Side: inbox of change groups, file tree of the open change, or the rule list. */
function itemCount(it) { let n = 0; for (const [rule, c] of Object.entries(it.counts)) if (RULES[rule] && !S.ruleOff.has(rule) && !S.sevOff.has(RULES[rule].severity)) n += c; return n; }
function renderSide() {
  const side = $("#side");
  const name = M.title === "redline" ? WORDMARK : esc(M.title);
  let h = `<div class="brand">${M.home ? `<a class="mark" href="${esc(M.home)}" aria-label="redline home">${LOGO}${name}</a>` : `<span class="mark">${LOGO}${name}</span>`}
    <button class="ibtn" data-act="skin" data-tip="Skin: ${skinName()}" data-key="s" aria-label="Next skin, now ${skinName()}">${icon("palette")}</button>
    <button class="ibtn" data-act="theme" data-tip="Theme" data-key="t" aria-label="Toggle theme">${icon(isDark() ? "sun" : "moon")}</button></div>
    <div class="tabs" role="tablist" data-seg="tab"><i class="seg-hl"></i><button class="tab ${S.tab === "changes" ? "on" : ""}" data-act="tab" data-tab="changes" role="tab">${icon("git-pull-request", "sm")}Changes</button>
    <button class="tab ${S.tab === "rules" ? "on" : ""}" data-act="tab" data-tab="rules" role="tab">${icon("list-checks", "sm")}Rules</button></div>`;
  if (S.tab === "changes") {
    for (const g of M.groups) {
      const done = g.items.filter((it) => S.reviewed[reviewKey(it)]).length;
      const drop = HOST && g.repo ? `<button class="g-x" data-act="unrepo" data-repo="${esc(g.repo)}" aria-label="Remove ${esc(g.name)}" data-tip="Remove from redline">${icon("x", "sm")}</button>` : "";
      h += `<div class="group"><h2><span>${esc(g.name)}</span>${drop}<span class="num">${done}/${g.items.length}</span></h2>${g.note ? `<p class="g-note">${md(g.note)}</p>` : ""}`;
      for (const it of g.items) {
        const n = itemCount(it), dn = !!S.reviewed[reviewKey(it)], sel = it.id === S.id;
        h += `<div class="item ${sel ? "sel" : ""} ${dn ? "done" : ""}" data-act="open" data-id="${esc(it.id)}" data-tip="${esc(it.title)}">
          <button class="check" data-act="review" data-id="${esc(it.id)}" aria-label="${dn ? "Mark unreviewed" : "Mark reviewed"}">${icon(dn ? "check-circle" : "circle", "sm")}</button>
          <span class="t">${it.number ? `<b>#${it.number}</b>` : ""}${esc(it.title)}</span><span class="count ${n ? "hot" : ""}">${it.pending ? "" : n}</span></div>`;
        if (sel && DATA[it.id]) h += treeHTML(DATA[it.id]);
      }
      h += `</div>`;
    }
  } else {
    const totals = ruleTotals();
    const list = M.rules.filter((r) => S.ruleScope === "all" || totals[r.id]).sort((a, b) => (totals[b.id] || 0) - (totals[a.id] || 0) || a.title.localeCompare(b.title));
    h += `<div class="filters"><div class="seg"><button class="${S.ruleScope === "hits" ? "on" : ""}" data-act="rscope" data-v="hits">With flags</button><button class="${S.ruleScope === "all" ? "on" : ""}" data-act="rscope" data-v="all">All ${M.rules.length}</button></div></div><div class="rules-list">`;
    for (const r of list) {
      h += `<div class="item ${S.focusRule === r.id ? "sel" : ""} ${S.ruleOff.has(r.id) ? "done" : ""}" data-act="rule" data-rule="${r.id}">
        <span class="check"><span class="sev ${r.severity}"></span></span>${cicon(r.category)}<span class="t">${esc(r.title)}</span><span class="count ${totals[r.id] ? "hot" : ""}">${totals[r.id] || 0}</span></div>`;
    }
    h += `</div>`;
  }
  h += `<div class="side-foot">${M.home ? `<a class="sf-new" href="${esc(M.home)}">${icon("plus")}New review</a>` : ""}${HOST ? `<button class="sf-new sf-add" data-act="add">${icon("plus")}Add repository</button>` : ""}
    <div class="sf-row"><button class="sf-keys sf-set ${dispOpen() ? "on" : ""}" data-act="display" aria-label="Settings" aria-expanded="${dispOpen()}">${icon("gear-six")}Settings<kbd>a</kbd></button>
      <button class="sf-keys" data-act="keys" data-tip="Shortcuts" data-key="?" aria-label="Keyboard shortcuts">${icon("keyboard")}</button><span class="sf-ver">v${esc(M.version)}${M.built && M.built !== "demo" ? ` · ${esc(M.built)}` : ""}</span></div></div>`;
  side.innerHTML = h;
  slideSegs(side);
}
function ruleTotals() { const t = {}; for (const it of ITEMS) for (const [k, v] of Object.entries(it.counts)) t[k] = (t[k] || 0) + v; return t; }
function treeHTML(d) {
  let h = `<div class="tree">`;
  for (const f of d.files) {
    const n = d.findings.filter((x) => x.file === f && shown(x)).length;
    const size = Math.max(1, f.add + f.del);
    const pct = Math.min(100, Math.round((n / size) * 400));
    const parts = f.path.split("/"), name = parts.pop();
    h += `<div class="node ${f.generated ? "gen" : ""}" data-act="file" data-f="${f.idx}" data-tip="${esc(f.path)}"><span class="p"><span>${parts.length ? esc(parts.join("/")) + "/" : ""}<b>${esc(name)}</b></span></span>
      <span class="density" data-tip="${n} flags in ${f.add} added lines">${n ? `<i style="width:${Math.max(8, pct)}%"></i>` : ""}</span></div>`;
  }
  return h + `</div>`;
}

/* Header bar */
function renderBar() {
  const bar = $("#bar");
  if (S.tab === "rules") {
    const r = S.focusRule && RULES[S.focusRule];
    bar.innerHTML = `<button class="ibtn menu" data-act="side" aria-label="Changes">${icon("list")}</button><h1><span class="tt">${r ? esc(r.title) : "Rules across every change"}</span></h1>
      <div class="tools"><button class="btn" data-act="export">${icon("export", "sm")}<span class="lbl-wide">Export</span></button></div>`;
    slideSegs(bar);
    return;
  }
  const it = ITEMS.find((x) => x.id === S.id);
  if (!it) { bar.innerHTML = ""; return; }
  const d = DATA[it.id];
  const n = d ? d.findings.filter(shown).length : itemCount(it);
  const dn = !!S.reviewed[reviewKey(it)];
  bar.innerHTML = `<button class="ibtn menu" data-act="side" aria-label="Changes">${icon("list")}</button>
    <h1><span class="tt">${esc(it.title)}</span>${it.url ? `<a href="${esc(it.url)}/files" target="_blank" rel="noopener noreferrer" data-tip="Open on GitHub">${it.number ? "#" + it.number : icon("arrow-square-out", "sm")}</a>` : ""}
      <span class="acts">${it.url ? `<button class="ibtn" data-act="gh-here" data-tip="Open this file on GitHub, at the line you are reading" aria-label="Open this file on GitHub">${icon("github", "sm")}</button>
        <button class="ibtn" data-act="link-here" data-tip="Copy a link to this line on GitHub" aria-label="Copy a link to this line">${icon("copy", "sm")}</button>` : ""}${HOST ? `<button class="ibtn" data-act="edit-here" data-tip="Open in your editor, at the line you are reading" aria-label="Open in editor">${icon("code", "sm")}</button>` : ""}</span></h1>
    <div class="meta"><button class="refs" data-act="copy-branch" data-tip="Copy the branch name">${esc(it.base)} ← ${esc(it.head)}</button><span class="num"><span class="plus">+${it.add}</span> <span class="minus">−${it.del}</span></span><span class="num">${it.files} files</span></div>
    <div class="tools">
      <div class="seg" role="radiogroup" aria-label="View" data-seg="view"><i class="seg-hl"></i>
        <button class="${S.view === "whole" ? "on" : ""}" data-act="view" data-v="whole" data-tip="Whole files" data-key="v">${icon("file-text", "sm")}<span class="lbl-wide">Whole</span></button>
        <button class="${S.view === "split" ? "on" : ""}" data-act="view" data-v="split" data-tip="Side by side" data-key="v">${icon("columns", "sm")}<span class="lbl-wide">Split</span></button>
        <button class="${S.view === "changes" ? "on" : ""}" data-act="view" data-v="changes" data-tip="Changes only" data-key="v">${icon("rows", "sm")}<span class="lbl-wide">Diff</span></button>
      </div>
      <button class="ibtn ${DISPLAY.wrap ? "on" : ""}" data-act="wrap" data-tip="Wrap long lines" data-key="w" aria-label="Wrap long lines" aria-pressed="${DISPLAY.wrap}">${icon("arrow-elbow-down-left")}</button>
      <button class="ibtn ${S.comments ? "on" : ""}" data-act="comments" data-tip="Comments" data-key="c" aria-label="Toggle inline comments" aria-pressed="${S.comments}">${icon("chat-circle-text")}</button>
      <button class="ibtn ${dn ? "on" : ""}" data-act="review" data-id="${esc(it.id)}" data-tip="Reviewed" data-key="x" aria-label="Mark reviewed" aria-pressed="${dn}">${icon(dn ? "check-circle" : "circle")}</button>
      <button class="btn" data-act="panel" data-tip="Findings" data-key="f" aria-pressed="${panelOpen()}"><span class="sev high"></span><span class="num pos">${posText(n)}</span></button>
      ${it.edit && HOST ? `<button class="btn" data-act="commit" data-tip="Commit" data-key="g">${icon("git-commit", "sm")}<span class="lbl-wide">Commit</span></button>` : ""}
      <button class="btn primary" data-act="export" data-tip="Export" data-key="e">${icon("export", "sm")}<span class="lbl-wide">Export</span></button>
    </div>`;
  slideSegs(bar);
}
function panelOpen() { return narrow() ? document.getElementById("app").classList.contains("panel-open") : S.panel; }

/* Settings (the gear at the foot of the sidebar): theme and skin, then display options (row colors, syntax, text size,
   wrapping, faces), applied as attributes on the root. */
const DISPLAY_DEFAULT = { add: "green", flag: "red", syntax: "on", rows: "striped", size: "m", wrap: false, fontHead: "redline", fontText: "katagami", fontCode: "katagami" };
const DISPLAY = { ...DISPLAY_DEFAULT, ...store.get("display", {}) };
const SWATCH = { green: "var(--add-rail)", blue: "#3b82f6", amber: "#e0a106", red: "var(--red)", orange: "#f08a24", violet: "#8b5cf6" };
function applyDisplay() {
  const r = document.documentElement.dataset;
  for (const k of ["add", "flag", "syntax", "rows", "size", "fontHead", "fontText", "fontCode"]) if (DISPLAY[k] === DISPLAY_DEFAULT[k]) delete r[k]; else r[k] = DISPLAY[k];
  if (DISPLAY.wrap) r.wrap = ""; else delete r.wrap;
  if (r.fontHead || r.fontText || r.fontCode) loadFonts();
}
/* The faces beyond Katagami live in fonts.css beside app.css (data URIs in a static build, so file:// works). Only a pick loads them. */
const APP_CSS = /(^|\/)app\.css(\?.*)?$/;
function loadFonts() {
  if (document.getElementById("rl-fonts")) return;
  const css = [...document.querySelectorAll('link[rel="stylesheet"]')].find((l) => APP_CSS.test(l.getAttribute("href") || ""));
  if (!css) return;
  const link = document.createElement("link");
  link.id = "rl-fonts"; link.rel = "stylesheet"; link.href = css.getAttribute("href").replace(APP_CSS, "$1fonts.css");
  document.head.appendChild(link);
}
applyDisplay();
const dispOpen = () => !!document.getElementById("display")?.classList.contains("on");
function displayHTML() {
  const sw = (k, list) => `<div class="sw" role="radiogroup">${list.map((v) => `<button class="${DISPLAY[k] === v ? "on" : ""}" data-act="dset" data-k="${k}" data-v="${v}" role="radio" aria-checked="${DISPLAY[k] === v}" aria-label="${v === "none" ? "No color" : v}" data-tip="${v === "none" ? "No color" : v[0].toUpperCase() + v.slice(1)}" style="--sw:${SWATCH[v] || "transparent"}"></button>`).join("")}</div>`;
  const seg = (k, list) => `<div class="seg mini">${list.map(([v, label]) => `<button class="${String(DISPLAY[k]) === String(v) ? "on" : ""}" data-act="dset" data-k="${k}" data-v="${v}">${label}</button>`).join("")}</div>`;
  const plain = DISPLAY.add === "none" && DISPLAY.flag === "none" && DISPLAY.syntax === "off" && DISPLAY.rows === "plain";
  const pick = (act, cur, list) => `<div class="seg mini">${list.map(([v, label]) => `<button class="${cur === v ? "on" : ""}" data-act="${act}" data-v="${v}">${label}</button>`).join("")}</div>`;
  return `<div class="dp-h">Settings</div>
    <div class="dp-row"><span>Theme</span>${pick("dtheme", isDark() ? "dark" : "light", [["light", "Light"], ["dark", "Dark"]])}</div>
    <div class="dp-row"><span>Skin</span>${pick("dskin", skinName(), SKINS.map((k) => [k, k[0].toUpperCase() + k.slice(1)]))}</div>
    <div class="dp-sub">Display</div>
    <div class="dp-row"><span>Added lines</span>${sw("add", ["green", "blue", "amber", "none"])}</div>
    <div class="dp-row"><span>Flagged lines</span>${sw("flag", ["red", "orange", "violet", "none"])}</div>
    <div class="dp-row"><span>Syntax</span>${seg("syntax", [["on", "Colored"], ["off", "Plain"]])}</div>
    <div class="dp-row"><span>Rows</span>${seg("rows", [["striped", "Striped"], ["plain", "Plain"]])}</div>
    <div class="dp-row"><span>Text size</span>${seg("size", [["s", "S"], ["m", "M"], ["l", "L"], ["xl", "XL"]])}</div>
    <div class="dp-row"><span>Wrap long lines</span>${seg("wrap", [[false, "Off"], [true, "On"]])}</div>
    <div class="dp-row"><span>Headings</span>${seg("fontHead", [["redline", "Redline"], ["inter", "Inter"], ["geist", "Geist"]])}</div>
    <div class="dp-row"><span>Text</span>${seg("fontText", [["katagami", "Katagami"], ["inter", "Inter"], ["geist", "Geist"]])}</div>
    <div class="dp-row"><span>Code</span>${seg("fontCode", [["katagami", "Katagami"], ["geist", "Geist"], ["plex", "Plex"], ["paper", "Paper"]])}</div>
    <div class="dp-foot"><button class="btn ${plain ? "on" : ""}" data-act="dplain">Just the code</button><button class="btn" data-act="dreset">Reset</button></div>`;
}
/* It opens up from the Settings button; with the sidebar hidden, from the bottom left corner. */
function toggleDisplay(open = !dispOpen()) {
  let pop = document.getElementById("display");
  if (!pop) { pop = document.createElement("div"); pop.id = "display"; pop.className = "dpop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "Settings"); document.body.appendChild(pop); }
  if (open) {
    pop.innerHTML = displayHTML();
    const b = document.querySelector(".side [data-act=display]")?.getBoundingClientRect();
    const shown = b && b.width > 0 && b.left >= 0 && b.right <= innerWidth;
    pop.style.top = "auto";
    pop.style.bottom = `${shown ? innerHeight - b.top + 8 : 12}px`;
    pop.style.maxHeight = `${(shown ? b.top - 8 : innerHeight - 12) - 12}px`;
    pop.style.left = `${shown ? Math.max(12, Math.min(innerWidth - 360, b.left)) : 12}px`;
  }
  pop.classList.toggle("on", open);
  document.querySelectorAll(".side [data-act=display]").forEach((x) => { x.classList.toggle("on", open); x.setAttribute("aria-expanded", open); });
}
function setDisplay(next) {
  Object.assign(DISPLAY, next);
  store.set("display", DISPLAY);
  restyle(applyDisplay);
  if (dispOpen()) document.getElementById("display").innerHTML = displayHTML();
  renderBar(); drawRail();
}

/* Where the reader is: the current flag, else the first line showing at the top of the scroller. */
function here() {
  const d = DATA[S.id];
  if (!d) return null;
  const cur = S.cur && d.findings.find((x) => x.fid === S.cur);
  if (cur) return { file: cur.file, line: cur.line };
  const top = $("#scroller").getBoundingClientRect().top + 8;
  const secs = [...document.querySelectorAll("#doc .file")];
  const sec = secs.find((x) => x.getBoundingClientRect().bottom > top) || secs[0];
  if (!sec) return null;
  const row = [...sec.querySelectorAll(".r")].find((r) => r.getBoundingClientRect().bottom > top);
  const nums = row ? [...row.querySelectorAll(".ln")].map((x) => parseInt(x.textContent, 10)).filter((x) => x > 0) : [];
  return { file: d.files[+sec.dataset.f], line: nums[nums.length - 1] || 1 };
}
/* GitHub's files tab anchors a file by the SHA-256 of its path, and a line by R (new side) or L (old side). */
async function githubLink(h) {
  const it = ITEMS.find((x) => x.id === S.id);
  if (!it?.url) return null;
  if (!h?.file) return `${it.url}/files`;
  try {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(h.file.path));
    const hex = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
    return `${it.url}/files#diff-${hex}${h.file.status === "deleted" ? "L" : "R"}${h.line}`;
  } catch { return `${it.url}/files`; }
}
function openURL(u) { if (HOST) HOST.postMessage({ type: "url", url: u }); else window.open(u, "_blank", "noopener"); }
async function copyText(text, msg) {
  if (HOST) HOST.postMessage({ type: "copy", text });
  else try { await navigator.clipboard.writeText(text); } catch { return toast("Could not copy"); }
  toast(msg);
}

/* Code views */
function sevAttr(list) { return list.length ? ` data-sev="${3 - Math.min(...list.map((f) => SEVS.indexOf(f.r.severity)))}"` : ""; }
function marksFor(list) { return list.flatMap((f) => f.spans.map(([s, e]) => [s, e, f.r.severity])); }
function noteHTML(f) {
  const r = f.r, open = S.open.has(f.fid), dis = S.dismissed[f.fid];
  let h = `<div class="nf ${f.added ? "" : "off"}" data-fid="${esc(f.fid)}" id="n-${esc(f.fid)}"><div class="note-h">${cicon(r.category)}
    <div class="note-b"><div class="note-t"><b>${esc(r.title)}</b><span class="note-sev ${r.severity}">${r.severity}</span>${f.added ? "" : `<span class="tag">existing</span>`}</div>
    <p class="note-m">${rich(f.msg)}</p><p class="note-fix"><span>Fix</span>${rich(r.fix)}</p></div>
    <span class="acts">${editable() ? `<button class="ibtn" data-act="ed-open" data-tip="Edit here" aria-label="Edit this line">${icon("pencil-simple", "sm")}</button>${M.host?.agent ? fixHTML(f, true) : ""}` : ""}<button class="ibtn" data-act="explain" data-tip="Why and how to fix" aria-label="Explain" aria-expanded="${open}">${icon("lightbulb", "sm")}</button>
    <button class="ibtn" data-act="mute" data-tip="Hide this rule" aria-label="Hide rule">${icon("eye-slash", "sm")}</button>
    <button class="ibtn" data-act="dismiss" data-tip="Dismiss" data-key="d" aria-label="Dismiss">${icon(dis ? "arrow-counter-clockwise" : "x", "sm")}</button></span></div>`;
  if (open) h += `<div class="more"><div><b>Why.</b> ${rich(r.why)}</div>${r.bad ? `<div class="ex"><pre class="bad">${esc(r.bad)}</pre><pre class="good">${esc(r.good)}</pre></div>` : ""}</div>`;
  if (S.dismissing === f.fid) h += `<form class="dismiss-form" data-fid="${esc(f.fid)}"><input name="reason" placeholder="Reason" aria-label="Reason for dismissing" autocomplete="off"><button class="btn" type="submit">Dismiss</button></form>`;
  return h + `</div>`;
}
function notesAfter(list) {
  if (!S.comments || !list.length) return "";
  const sev = SEVS.find((s) => list.some((f) => f.r.severity === s));
  return `<div class="note ${sev}">${list.map(noteHTML).join("")}</div>`;
}

function wholeFile(f, d) {
  const lines = f.lines, N = lines.length;
  let z = 0;
  const added = new Set(), wasAt = new Map();
  for (const [o0, n0, , rows] of f.hunks) {
    let o = o0, n = n0;
    for (const row of rows) {
      const t = row[0], text = row.slice(1);
      if (t === "+") { added.add(n); n++; } else if (t === "-") { if (!wasAt.has(n)) wasAt.set(n, []); wasAt.get(n).push([o, text]); o++; } else { o++; n++; }
    }
  }
  const byLine = groupByLine(d, f);
  const hot = new Set([...added, ...wasAt.keys(), ...Object.keys(byLine).map(Number)]);
  const keep = new Uint8Array(N + 2);
  for (const n of hot) for (let k = Math.max(1, n - CTX); k <= Math.min(N, n + CTX); k++) keep[k] = 1;
  let h = "";
  let n = 1;
  while (n <= N + 1) {
    if (wasAt.has(n)) h += wasHTML(f, n, wasAt.get(n));
    if (n > N) break;
    if (!keep[n] && !S.expanded.has(`${f.idx}:all`)) {
      let m = n; while (m <= N && !keep[m] && !wasAt.has(m + 1)) m++;
      if (m > N) m = N;
      const len = m - n + 1;
      const key = `${f.idx}:${n}`;
      if (len > 3 && !S.expanded.has(key)) {
        h += `<div class="fold" data-act="unfold" data-key="${key}">${icon("arrows-out-line-vertical", "sm")}<span class="num">${len} unchanged ${len === 1 ? "line" : "lines"}</span></div>`;
        n = m + 1; continue;
      }
    }
    const list = byLine[n] || [];
    const cls = (added.has(n) ? " add" : "") + (list.length ? " flag" : "") + (z++ % 2 ? " z" : "");
    h += `<div class="r${cls}" id="L-${f.idx}-${n}"${sevAttr(list)}><span class="ln num">${n}</span><span class="c">${lineHTML(lines[n - 1], f, marksFor(list), n)}</span></div>`;
    h += notesAfter(list);
    n++;
  }
  return h;
}
function wasHTML(f, at, rows) {
  const key = `${f.idx}:${at}`;
  if (!S.wasOpen.has(key)) {
    const first = rows.find(([, t]) => t.trim()) || rows[0];
    return `<div class="was" data-act="was" data-key="${key}" data-tip="Show the removed lines"><span class="lbl">was</span><span class="num">${rows.length}</span><span class="prev">${esc((first[1] || "").trim())}</span></div>`;
  }
  return `<div data-act="was" data-key="${key}">` + rows.map(([o, t]) => `<div class="r del"><span class="ln num">${o}</span><span class="c">${lineHTML(t, f, [])}</span></div>`).join("") + `</div>`;
}
function groupByLine(d, f) {
  const by = {};
  for (const x of d.findings) if (x.file === f && shown(x)) (by[x.line] = by[x.line] || []).push(x);
  return by;
}
function changesFile(f, d) {
  const byLine = groupByLine(d, f);
  let h = "";
  for (const [o0, n0, section, rows] of f.hunks) {
    h += `<div class="r hunk"><span class="ln"></span><span class="ln"></span><span class="c">@@ −${o0} +${n0} @@ ${esc(section)}</span></div>`;
    let o = o0, n = n0, z = 0;
    for (const row of rows) {
      const t = row[0], text = row.slice(1);
      if (t === "-") { h += `<div class="r del${z++ % 2 ? " z" : ""}"><span class="ln num">${o}</span><span class="ln"></span><span class="c">${lineHTML(text, f, [])}</span></div>`; o++; continue; }
      const list = byLine[n] || [];
      h += `<div class="r${t === "+" ? " add" : ""}${list.length ? " flag" : ""}${z++ % 2 ? " z" : ""}" id="L-${f.idx}-${n}"${sevAttr(list)}><span class="ln num">${t === "+" ? "" : o}</span><span class="ln num">${n}</span><span class="c">${lineHTML(text, f, marksFor(list), n)}</span></div>`;
      h += notesAfter(list);
      if (t !== "+") o++;
      n++;
    }
  }
  return h;
}
function splitFile(f, d) {
  const byLine = groupByLine(d, f);
  let h = "";
  const cell = (cls, num, text, marks, newSide) => `<span class="ln num">${num ?? ""}</span><span class="c ${cls}">${text === null ? "" : lineHTML(text, f, marks, newSide ? num : 0)}</span>`;
  for (const [o0, n0, section, rows] of f.hunks) {
    h += `<div class="r hunk"><span class="ln"></span><span class="c">@@ −${o0} +${n0} @@ ${esc(section)}</span><span class="ln"></span><span class="c"></span></div>`;
    let o = o0, n = n0, i = 0, z = 0;
    while (i < rows.length) {
      if (rows[i][0] === " ") {
        const list = byLine[n] || [];
        h += `<div class="r${z++ % 2 ? " z" : ""}" id="L-${f.idx}-${n}"${sevAttr(list)}>${cell("", o, rows[i].slice(1), [])}${cell(list.length ? "flag" : "", n, rows[i].slice(1), marksFor(list), true)}</div>` + notesAfter(list);
        o++; n++; i++; continue;
      }
      const dels = [], adds = [];
      while (i < rows.length && rows[i][0] === "-") dels.push(rows[i++].slice(1));
      while (i < rows.length && rows[i][0] === "+") adds.push(rows[i++].slice(1));
      for (let k = 0; k < Math.max(dels.length, adds.length); k++) {
        const hasL = k < dels.length, hasR = k < adds.length;
        const list = hasR ? byLine[n] || [] : [];
        h += `<div class="r${z++ % 2 ? " z" : ""}"${hasR ? ` id="L-${f.idx}-${n}"` : ""}${sevAttr(list)}>${hasL ? cell("del", o, dels[k], []) : cell("empty", null, null)}${hasR ? cell(list.length ? "flag" : "add", n, adds[k], marksFor(list), true) : cell("empty", null, null)}</div>` + notesAfter(list);
        if (hasL) o++;
        if (hasR) n++;
      }
    }
  }
  return h;
}
function fileHTML(f, d) {
  const n = d.findings.filter((x) => x.file === f && shown(x)).length;
  const folded = S.folded.has(f.idx) || (f.generated && !S.folded.has(-1 - f.idx));
  const parts = f.path.split("/"), name = parts.pop();
  let tag = f.status !== "modified" ? `<span class="tag">${f.status}</span>` : "";
  if (f.test) tag += `<span class="tag">test</span>`;
  if (f.generated) tag += `<span class="tag">generated</span>`;
  const mode = f.binary ? "binary" : S.view === "whole" && f.lines && f.status !== "deleted" ? "whole" : S.view === "split" && !narrow() ? "split" : "changes";
  let body;
  if (f.binary) body = `<div class="fold">Binary file</div>`;
  else if (!f.hunks.length && mode !== "whole") body = `<div class="fold">${f.old ? "Renamed without changes" : "No line changes"}</div>`;
  else body = mode === "whole" ? wholeFile(f, d) : mode === "split" ? splitFile(f, d) : changesFile(f, d);
  return `<section class="file ${folded ? "folded" : ""}" id="F-${f.idx}" data-f="${f.idx}">
    <div class="fh" data-act="fold" data-f="${f.idx}">${icon("caret-down", "sm chev")}<span class="path">${f.old ? esc(f.old) + " → " : ""}${parts.length ? esc(parts.join("/")) + "/" : ""}<b>${esc(name)}</b></span>${tag}
    <span class="stat num">${n ? `<span class="count hot">${n}</span>` : ""}<span class="plus">+${f.add}</span><span>−${f.del}</span></span>${editable() && f.status !== "deleted" ? `<button class="ibtn fh-edit" data-act="ed-open" data-f="${f.idx}" aria-label="Edit ${esc(name)}" data-tip="Edit">${icon("pencil-simple")}</button>` : ""}${HOST && f.status !== "deleted" ? `<button class="ibtn fh-edit" data-act="edit" data-f="${f.idx}" aria-label="Open in editor" data-tip="Open in editor">${icon("arrow-square-out")}</button>` : ""}</div>
    <div class="code ${mode}">${body}</div></section>`;
}

async function renderDoc() {
  const doc = $("#doc");
  if (S.tab === "rules") return renderRulesDoc();
  const it = ITEMS.find((x) => x.id === S.id);
  if (!it) {
    doc.innerHTML = HOST ? welcomeHTML() : sceneHTML({ cap: "Nothing here", title: "No changes in this build.", body: "Add pull requests, ranges or folders to <code>redline.config.json</code> and build again." });
    return;
  }
  if (!DATA[it.id]) doc.innerHTML = loaderHTML(`Reading ${it.number ? `#${it.number} ` : ""}${it.title}`);
  const d = DATA[it.id] || (await loadChange(it.id));
  if (!d) {
    doc.innerHTML = sceneHTML({ cap: "Couldn’t read it", stamp: "bad", title: esc(it.number ? `#${it.number} ${it.title}` : it.title),
      body: FAILED[it.id] ? esc(FAILED[it.id]) : `Could not load <code>data/${esc(it.id)}.js</code>.`, actions: HOST ? `<button class="btn" data-act="retry" data-id="${esc(it.id)}">${icon("arrow-counter-clockwise", "sm")}Try again</button>` : "" });
    return;
  }
  if (S.id !== it.id) return;
  doc.innerHTML = d.files.length ? d.files.map((f) => fileHTML(f, d)).join("") : sceneHTML({ cap: "All clear", stamp: "ok", title: "This change has no files." });
  markCurrent();
  drawRail();
}

/* The Mac app's first run: repositories found on this Mac to add in one click, and what the app needs to read changes. */
function welcomeHTML() {
  const w = M.setup || {};
  const repos = (w.suggestions || []).map((r) => `<button class="wl-repo" data-act="addpath" data-path="${esc(r.path)}">
      <span class="wl-name">${esc(r.name)}</span><span class="wl-path">${esc(r.short)}</span><span class="wl-ago">${esc(r.ago)}</span><span class="wl-plus">${icon("plus", "sm")}</span></button>`).join("");
  const gh = { ready: [true, "GitHub", "Signed in. Reviews waiting on you, and your own pull requests, list in the sidebar."],
    signedOut: [false, "GitHub", "Run <code>gh auth login</code> in a terminal to list pull requests."],
    missing: [false, "GitHub CLI", "Run <code>brew install gh</code>, then <code>gh auth login</code>, to list pull requests."] }[w.github] || [false, "GitHub", "Checking…"];
  const checks = [[true, `Python ${esc(w.python || "")}`, "Runs the review engine, the same one as the CLI and the site."], gh,
    w.editor ? [true, esc(w.editor), "Double-click a line to open it there. Change it in File › Open Files In."] : [false, "Editor", "None found, so files open in their default app. Pick one in File › Open Files In."]];
  return `<div class="welcome">
    <h2 class="wl-hero">${M.groups.some((g) => g.repo) ? "Add another <em>repository</em>" : "Welcome to <em>redline</em>"}</h2>
    <p class="wl-lede">Add a repository and redline flags what a senior engineer would in its uncommitted work and every branch ahead of main, redrawing as you save.</p>
    <div class="wl-sheet">
      ${repos ? `<div class="wl-list" aria-label="Repositories on this Mac">${repos}</div>` : `<p class="wl-none">No repositories in the usual folders. Choose one.</p>`}
      <button class="wl-choose" data-act="add">${icon("folder-open", "sm")}Choose a folder…</button>
    </div>
    <ol class="wl-checks">${checks.map(([ok, title, detail], i) => `<li class="${ok ? "ok" : "todo"}"><b class="wl-n">${i + 1}</b><span class="wl-mark">${icon(ok ? "check" : "minus", "sm")}</span><strong>${title}</strong><span>${detail}</span></li>`).join("")}</ol>
  </div>`;
}

async function renderRulesDoc() {
  const doc = $("#doc");
  doc.innerHTML = loaderHTML("Reading every change");
  const all = (await Promise.all(ITEMS.map((it) => loadChange(it.id)))).filter(Boolean);
  if (S.tab !== "rules") return;
  const totals = ruleTotals();
  const rules = S.focusRule ? [RULES[S.focusRule]] : M.rules.filter((r) => totals[r.id]).sort((a, b) => SEVS.indexOf(a.severity) - SEVS.indexOf(b.severity) || totals[b.id] - totals[a.id]);
  let h = `<div class="rules-doc">`;
  for (const r of rules) {
    const hits = [];
    for (const d of all) for (const f of d.findings) if (f.rule === r.id && f.added && !S.dismissed[f.fid]) hits.push([d, f]);
    h += `<article class="rule-card"><h3><span class="sev ${r.severity}"></span>${cicon(r.category)}${esc(r.title)}<span class="id">${r.id}</span><span class="n num">${hits.length}</span></h3>
      <p class="why">${md(r.why)} ${md(r.fix)}</p>${S.focusRule ? `<div class="ex"><pre class="bad">${esc(r.bad)}</pre><pre class="good">${esc(r.good)}</pre></div>` : ""}<div class="hits">`;
    const cap = S.focusRule ? 400 : 6;
    for (const [d, f] of hits.slice(0, cap)) {
      const it = ITEMS.find((x) => x.id === d.id);
      h += `<div class="hit" data-act="jump" data-id="${esc(d.id)}" data-fid="${esc(f.fid)}"><span class="src">${lineHTML(f.text.trim(), f.file, [])}</span><span class="where">${esc(f.path.split("/").pop())}:${f.line}</span>
        <span class="chg">${it.number ? "#" + it.number + " " : ""}${esc(it.title)} · ${esc(f.path)}</span></div>`;
    }
    if (hits.length > cap) h += `<button class="fold" data-act="rule" data-rule="${r.id}">${hits.length - cap} more</button>`;
    h += `</div></article>`;
  }
  if (!rules.length) h += `<div class="empty-state">No flags.</div>`;
  doc.innerHTML = h + `</div>`;
  drawRail();
}

/* Findings panel */
function renderPanel() {
  const panel = $("#panel");
  const d = S.tab === "changes" ? DATA[S.id] : null;
  if (!d) { panel.innerHTML = `<div class="panel-h"><h2>Findings</h2></div>`; return; }
  const all = d.findings;
  const sevCount = (s) => all.filter((f) => f.r.severity === s && (f.added || S.showOld) && !S.ruleOff.has(f.rule) && !S.dismissed[f.fid]).length;
  const oldCount = all.filter((f) => !f.added).length;
  let h = `<div class="panel-h"><h2>Findings</h2><button class="ibtn" data-act="panel" aria-label="Close findings">${icon("x")}</button></div>
    <div class="filters"><div class="chips">${SEVS.map((s) => `<button class="chip ${S.sevOff.has(s) ? "off" : ""}" data-act="sev" data-v="${s}" aria-pressed="${!S.sevOff.has(s)}"><span class="sev ${s}"></span>${s[0].toUpperCase() + s.slice(1)}<span class="n">${sevCount(s)}</span></button>`).join("")}
    ${oldCount ? `<button class="chip ${S.showOld ? "" : "off"}" data-act="old" aria-pressed="${S.showOld}" data-tip="Flags on lines this change did not touch">${icon("clock-counter-clockwise", "sm")}Existing<span class="n">${oldCount}</span></button>` : ""}</div></div>`;
  const byRule = {};
  for (const f of all) if (f.added || S.showOld) (byRule[f.rule] = byRule[f.rule] || []).push(f);
  const ids = Object.keys(byRule).sort((a, b) => SEVS.indexOf(RULES[a].severity) - SEVS.indexOf(RULES[b].severity) || byRule[b].length - byRule[a].length);
  if (ids.length) {
    h += `<div class="section-h"><span>Rules</span>${S.ruleOff.size ? `<button data-act="allrules">Show all</button>` : ""}</div><div class="rules-list">`;
    for (const id of ids) {
      const off = S.ruleOff.has(id);
      h += `<div class="rule-row ${off ? "off" : ""}"><span class="sev ${RULES[id].severity}"></span>${cicon(RULES[id].category)}<span class="t" data-act="rulejump" data-rule="${id}" data-tip="${esc(RULES[id].why)}">${esc(RULES[id].title)}</span><span class="n num">${byRule[id].length}</span>
        <button class="ibtn" data-act="toggle-rule" data-rule="${id}" aria-label="${off ? "Show" : "Hide"} ${esc(RULES[id].title)}" aria-pressed="${!off}">${icon(off ? "eye-slash" : "eye", "sm")}</button></div>`;
    }
    h += `</div>`;
  }
  const visible = all.filter(shown);
  h += `<div class="section-h"><span>Comments</span><span class="num">${visible.length}</span></div>`;
  let lastPath = null;
  for (const f of visible) {
    if (f.path !== lastPath) { h += `<div class="fgroup" data-tip="${esc(f.path)}">${esc(f.path)}</div>`; lastPath = f.path; }
    h += `<div class="finding ${f.added ? "" : "old"} ${S.cur === f.fid ? "cur" : ""}" data-act="goto" data-fid="${esc(f.fid)}"><span class="sev ${f.r.severity}"></span>
      <div class="ft"><span>${esc(f.r.title)}</span><span class="where num">${f.line}</span></div><p>${md(f.msg)}</p></div>`;
  }
  if (!visible.length) h += `<div class="empty-state">${all.length ? "Every finding is filtered or dismissed." : "No findings."}</div>`;
  const dismissed = all.filter((f) => S.dismissed[f.fid]);
  if (dismissed.length) {
    h += `<div class="section-h"><span>Dismissed</span><span class="num">${dismissed.length}</span></div>`;
    for (const f of dismissed) h += `<div class="finding off" data-act="goto" data-fid="${esc(f.fid)}"><span class="sev ${f.r.severity}"></span><div class="ft"><span>${esc(f.r.title)}</span><span class="where num">${f.line}</span></div>
      <p>${esc(S.dismissed[f.fid].reason || "No reason")} · <button data-act="restore" data-fid="${esc(f.fid)}">Restore</button></p></div>`;
  }
  panel.innerHTML = h;
}

/* The redline rail: every change and flag of the open view, scaled to the scroll height. */
function syncView() { document.documentElement.style.setProperty("--view", `${$("#scroller").clientWidth}px`); }

/* Marks are measured once per render into an offscreen layer; scrolling only blits it and moves the viewport box. */
let railQueued = false, railMeasure = false, railLayer = null;
function drawRail(measure = true) {
  railMeasure = railMeasure || measure;
  if (railQueued) return;
  railQueued = true;
  requestAnimationFrame(() => {
    railQueued = false;
    const cv = $("#rail"), sc = $("#scroller"), doc = $("#doc");
    const dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, hgt = cv.clientHeight;
    if (!w || !hgt || hgt > 4096) return;  // the rail is one viewport tall; anything taller means layout is broken
    const css = getComputedStyle(document.documentElement);
    const col = (v) => css.getPropertyValue(v).trim();
    const total = Math.max(doc.scrollHeight, 1), k = hgt / total;
    if (railMeasure || !railLayer || railLayer.width !== w * dpr || railLayer.height !== hgt * dpr) {
      railMeasure = false; railRows = null;
      railLayer = railLayer || document.createElement("canvas");
      railLayer.width = w * dpr; railLayer.height = hgt * dpr;
      const g = railLayer.getContext("2d");
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, hgt);
      g.fillStyle = col("--line");
      g.fillRect(w - 1, 0, 1, hgt);
      const y = (el) => el.offsetTop * k;
      g.fillStyle = col("--ink-3");
      for (const el of doc.querySelectorAll(".file")) g.fillRect(4, Math.floor(y(el)), w - 8, 1);
      g.fillStyle = col("--add-rail");
      for (const el of doc.querySelectorAll(".r.add, .c.add")) { const row = el.closest(".r") || el; g.fillRect(5, y(row), 3, Math.max(1, row.offsetHeight * k)); }
      g.fillStyle = col("--ink-3");
      for (const el of doc.querySelectorAll(".was, .r.del")) g.fillRect(5, y(el), 3, Math.max(1, el.offsetHeight * k));
      g.fillStyle = col("--red");
      for (const el of doc.querySelectorAll(".r.flag, .c.flag, .hit")) {
        const row = el.closest(".r") || el;
        const sev = Number(row.dataset.sev || 2);
        g.globalAlpha = sev === 1 ? 0.5 : 1;
        g.fillRect(sev === 3 ? 9 : 11, y(row), sev === 3 ? w - 11 : w - 13, Math.max(2, row.offsetHeight * k));
      }
      g.globalAlpha = 1;
    }
    cv.width = w * dpr; cv.height = hgt * dpr;
    const g = cv.getContext("2d");
    g.drawImage(railLayer, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = col("--select");
    g.fillRect(0, sc.scrollTop * k, w - 1, Math.max(sc.clientHeight * k, 6));
  });
}
function railScroll(ev) {
  const cv = $("#rail"), sc = $("#scroller");
  const rect = cv.getBoundingClientRect();
  const frac = Math.min(1, Math.max(0, (ev.clientY - rect.top) / rect.height));
  sc.scrollTop = frac * $("#doc").scrollHeight - sc.clientHeight / 2;
}

/* Navigation */
/* Scroll one box (never its ancestors, unlike scrollIntoView) so that el is in view. */
function reveal(el, box) {
  if (!el || !box) return;
  const a = el.getBoundingClientRect(), b = box.getBoundingClientRect();
  if (a.top < b.top + 56 || a.bottom > b.bottom) box.scrollTop += a.top - b.top - box.clientHeight / 3;
}
function visibleFindings() { const d = DATA[S.id]; return d ? d.findings.filter(shown) : []; }
function markCurrent() {
  document.querySelectorAll(".r.cur, .finding.cur").forEach((el) => el.classList.remove("cur"));
  if (!S.cur) return;
  const f = visibleFindings().find((x) => x.fid === S.cur);
  if (!f) return;
  const row = document.getElementById(`L-${f.file.idx}-${f.line}`);
  row?.classList.add("cur");
  document.querySelector(`.finding[data-fid="${CSS.escape(f.fid)}"]`)?.classList.add("cur");
}
async function goto(fid, scroll = true) {
  const d = DATA[S.id];
  const f = d && d.findings.find((x) => x.fid === fid);
  if (!f) return;
  S.cur = fid;
  if (S.folded.has(f.file.idx) || f.file.generated) { S.folded.delete(f.file.idx); S.folded.add(-1 - f.file.idx); }
  let row = document.getElementById(`L-${f.file.idx}-${f.line}`);
  if (!row) {
    S.expanded.add(`${f.file.idx}:all`);
    if (!f.added) S.showOld = true;
    await renderDoc();
    row = document.getElementById(`L-${f.file.idx}-${f.line}`);
  }
  markCurrent();
  renderPanel();
  tickPos();
  if (row) { row.classList.remove("land"); void row.offsetWidth; row.classList.add("land"); }
  if (scroll && row) {
    const sc = $("#scroller");
    sc.scrollTop = row.offsetTop - sc.clientHeight / 3;
    reveal(document.querySelector(`.finding[data-fid="${CSS.escape(fid)}"]`), $("#panel"));
  }
  if (narrow()) closeDrawers();
}
function step(dir) {
  const list = visibleFindings();
  if (!list.length) return;
  const i = list.findIndex((f) => f.fid === S.cur);
  goto(list[(i + dir + list.length) % list.length].fid);
}
function openChange(id, push = true) {
  if (!ITEMS.some((x) => x.id === id)) return;
  S.id = id; S.tab = "changes"; S.cur = null; S.open.clear(); S.expanded.clear(); S.wasOpen.clear(); S.folded.clear();
  if (push) history.replaceState(null, "", `#${encodeURIComponent(id)}`);
  store.set("last", id);
  const sc = $("#scroller");
  sc.scrollTop = 0;
  if (!narrow() && !EMBED && !document.activeElement?.matches("input, textarea, select")) sc.focus({ preventScroll: true });
  render();
  const doc = $("#doc"); doc.classList.remove("enter"); void doc.offsetWidth; doc.classList.add("enter");
  loadChange(id).then(() => { if (S.id === id) { renderSide(); renderBar(); renderPanel(); } });
  if (narrow()) closeDrawers();
}
function moveChange(dir) {
  const i = ITEMS.findIndex((x) => x.id === S.id);
  openChange(ITEMS[(i + dir + ITEMS.length) % ITEMS.length].id);
}
function closeDrawers() { $("#app").classList.remove("side-open", "panel-open"); }

function render() {
  syncView();
  renderSide(); renderBar(); renderPanel(); renderDoc();
  $("#app").classList.toggle("no-panel", !S.panel || S.tab === "rules" || (HOST && !S.id));
}

/* Exports */
const EXPORT = { format: store.get("exportFormat", "agent"), template: store.get("exportTemplate", "fix"), scope: "change" };
async function exportFindings() {
  if (EXPORT.scope === "all" || S.tab === "rules") {
    const all = (await Promise.all(ITEMS.map((it) => loadChange(it.id)))).filter(Boolean);
    return all.flatMap((d) => d.findings.filter(shown).filter((f) => !S.focusRule || S.tab !== "rules" || f.rule === S.focusRule).map((f) => ({ ...f, change: d.id })));
  }
  return visibleFindings().map((f) => ({ ...f, change: S.id }));
}
function groupFiles(list) {
  const out = new Map();
  for (const f of list) { const k = `${f.change}\u0000${f.path}`; if (!out.has(k)) out.set(k, []); out.get(k).push(f); }
  return out;
}
function changeLabel(id) { const it = ITEMS.find((x) => x.id === id); return it ? `${it.number ? "#" + it.number + " " : ""}${it.title} (${it.base}...${it.head})` : id; }
function agentText(list) {
  const tpl = M.templates.find((t) => t.id === EXPORT.template) || M.templates[0];
  let out = `${tpl.body}\n\n## Findings (${list.length})\n`;
  if (M.repo) out += `\nRepository: ${M.repo}`;
  let lastChange = null;
  for (const [k, fs] of groupFiles(list)) {
    const [cid, path] = k.split("\u0000");
    if (cid !== lastChange) { out += `\n\nChange: ${changeLabel(cid)}`; lastChange = cid; }
    out += `\n\n### ${path}\n`;
    for (const f of fs) {
      out += `\n- ${path}:${f.line}${f.end && f.end !== f.line ? "-" + f.end : ""} [${f.rule}, ${f.r.severity}] ${f.r.title}\n  Problem: ${f.msg}\n  Why: ${f.r.why}\n  Fix: ${f.r.fix}\n`;
      if (f.text.trim()) out += `  Code: ${f.text.trim().slice(0, 200)}\n`;
    }
  }
  return out.trim() + "\n";
}
function markdownText(list) {
  let out = `# Review findings\n\n${list.length} findings. Built by redline ${M.version} on ${M.built}.\n`;
  let lastChange = null;
  for (const [k, fs] of groupFiles(list)) {
    const [cid, path] = k.split("\u0000");
    if (cid !== lastChange) { out += `\n## ${changeLabel(cid)}\n`; lastChange = cid; }
    out += `\n### \`${path}\`\n\n`;
    for (const f of fs) out += `- **L${f.line} ${f.r.title}** (${f.r.severity}). ${f.msg} _Fix:_ ${f.r.fix}\n`;
  }
  const ids = new Set(Object.values(DATA).flatMap((d) => d.findings.map((f) => f.fid)));
  const here = Object.entries(S.dismissed).filter(([fid]) => ids.has(fid));
  if (here.length) {
    out += `\n## Dismissed\n\n`;
    for (const [fid, v] of here) { const [p, rule] = fid.split("|"); out += `- \`${p}\` ${RULES[rule]?.title || rule}: ${v.reason || "no reason given"}\n`; }
  }
  return out;
}
function githubText(list) {
  const groups = {};
  for (const f of list.filter((x) => x.added)) (groups[f.change] = groups[f.change] || []).push(f);
  const payloads = Object.entries(groups).map(([cid, fs]) => {
    const it = ITEMS.find((x) => x.id === cid);
    const inline = fs.filter((f) => f.file.diffLines.has(f.line));
    const outside = fs.filter((f) => !f.file.diffLines.has(f.line));
    const body = [`redline found ${fs.length} things to look at.`, ...outside.map((f) => `- \`${f.path}:${f.line}\` **${f.r.title}**. ${f.msg}`)].join("\n");
    return {
      pull_number: it?.number ?? null, commit_id: it?.key ?? null, event: "COMMENT",
      body,
      comments: inline.map((f) => ({ path: f.path, line: f.line, side: "RIGHT", body: `**${f.r.title}** (${f.r.severity}, \`${f.rule}\`)\n\n${f.msg}\n\n**Why.** ${f.r.why}\n\n**Fix.** ${f.r.fix}` })),
    };
  });
  return JSON.stringify(payloads.length === 1 ? payloads[0] : payloads, null, 2) + "\n";
}
async function renderExport() {
  const modal = $("#modal");
  const list = await exportFindings();
  const text = EXPORT.format === "agent" ? agentText(list) : EXPORT.format === "markdown" ? markdownText(list) : githubText(list);
  const it = ITEMS.find((x) => x.id === S.id);
  const ghHint = M.repo && it?.number ? `gh api repos/${M.repo}/pulls/${it.number}/reviews --input review.json` : "Payload for the GitHub pull request review API.";
  modal.innerHTML = `<div class="modal-h"><h2>Export ${list.length} findings</h2><button class="ibtn" data-act="close" aria-label="Close">${icon("x")}</button></div>
    <div class="modal-b">
      <div class="field"><label>Format</label><div class="seg" data-seg="xf"><i class="seg-hl"></i>
        <button class="${EXPORT.format === "agent" ? "on" : ""}" data-act="xf" data-v="agent">${icon("robot", "sm")}Agent prompt</button>
        <button class="${EXPORT.format === "markdown" ? "on" : ""}" data-act="xf" data-v="markdown">${icon("markdown-logo", "sm")}Markdown</button>
        <button class="${EXPORT.format === "github" ? "on" : ""}" data-act="xf" data-v="github">${icon("github", "sm")}GitHub review</button></div></div>
      ${EXPORT.format === "agent" ? `<div class="field"><label for="tpl">Prompt</label><select id="tpl" data-act="xt">${M.templates.map((t) => `<option value="${t.id}" ${t.id === EXPORT.template ? "selected" : ""}>${esc(t.title)}</option>`).join("")}</select></div>` : ""}
      ${S.tab === "changes" ? `<div class="field"><label>Scope</label><div class="seg" data-seg="xs"><i class="seg-hl"></i><button class="${EXPORT.scope === "change" ? "on" : ""}" data-act="xs" data-v="change">This change</button><button class="${EXPORT.scope === "all" ? "on" : ""}" data-act="xs" data-v="all">Every change</button></div></div>` : ""}
      <textarea class="out" readonly spellcheck="false" aria-label="Export text">${esc(text)}</textarea>
    </div>
    <div class="modal-f"><span class="hint">${EXPORT.format === "github" ? `<code>${esc(ghHint)}</code>` : "Filters and dismissals apply."}</span>
      <button class="btn" data-act="download">${icon("download-simple", "sm")}Download</button><button class="btn primary" data-act="copy">${icon("copy", "sm")}Copy</button></div>`;
  modal.dataset.text = text;
  slideSegs(modal);
}
/* An embed opens the dialog without taking focus, so it never pulls the host page's scroll or keyboard. */
function openExport() { const m = $("#modal"); renderExport(); if (!m.open) { if (EMBED) m.setAttribute("open", ""); else m.showModal(); } }
/* One toast at a time, updated in place. An undoable action offers Undo and stays 4 s; hovering holds it. */
let undoFn = null;
function toast(msg, undo = null) {
  const t = $("#toast");
  // An open dialog sits in the top layer, so the toast moves inside it to stay visible.
  const m = $("#modal"), layer = m.open && !m.classList.contains("closing") ? m : document.body;
  if (t.parentNode !== layer) layer.appendChild(t);
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? `<button data-act="undo">Undo <kbd>z</kbd></button>` : ""}`;
  undoFn = undo;
  t.classList.remove("on"); void t.offsetWidth; t.classList.add("on");
  armToast(undo ? 4000 : 1600);
}
function armToast(ms) { clearTimeout(toast.t); toast.t = setTimeout(() => { $("#toast").classList.remove("on"); undoFn = null; }, ms); }
function keysHelp() {
  const m = $("#modal");
  const keys = [["j / k", "Next / previous finding"], ["n / p", "Next / previous change"], ["v", "Whole, split, diff"], ["c", "Inline comments"], ["a", "Settings: theme, skin, display"], ["w", "Wrap long lines"], ["f", "Findings panel"],
    ["o", "Existing flags"], ["x", "Mark reviewed"], ["d", "Dismiss current finding"], ["e", "Export"], ...(HOST ? [["g", "Commit"]] : []), ["r", "Rules view"], ["t", "Theme"], ["s", "Skin"], ["Esc", "Close"]];
  m.innerHTML = `<div class="modal-h"><h2>Keyboard</h2><button class="ibtn" data-act="close" aria-label="Close">${icon("x")}</button></div>
    <div class="modal-b"><div class="keys">${keys.map(([k, v]) => `<kbd>${k}</kbd><span>${v}</span>`).join("")}</div></div><div class="modal-f"></div>`;
  if (!m.open) m.showModal();
}

/* Theme (light or dark) and skin (plain, comic, mono) are independent. The skin is set before first paint by the
   page's head script, from ?skin= or the saved choice; plain means no data-skin at all. */
const SKINS = ["plain", "comic", "mono"];
function skinName() { return document.documentElement.dataset.skin || "plain"; }
/* A new skin or theme recolors every control at once; their colour transitions would all run on top of the repaint,
   so they are off for the frame it lands in. */
function restyle(apply) {
  const root = document.documentElement;
  root.classList.add("restyling");
  apply();
  slideSegs(document, true); // The mono skin sets the text in the code face, which is wider: the pills must fit the new labels.
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("restyling")));
}
function setSkin(next) {
  restyle(() => { if (next === "plain") delete document.documentElement.dataset.skin; else document.documentElement.dataset.skin = next; });
  store.set("skin", next); renderSide(); drawRail(); refreshSettings();
}
function cycleSkin() { const next = SKINS[(SKINS.indexOf(skinName()) + 1) % SKINS.length]; setSkin(next); toast(`Skin: ${next}`); }
function isDark() { const t = document.documentElement.dataset.theme; return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; }
function setTheme(next) { restyle(() => { document.documentElement.dataset.theme = next; }); store.set("theme", next); renderSide(); drawRail(); refreshSettings(); }
function toggleTheme() { setTheme(isDark() ? "light" : "dark"); }
function refreshSettings() { if (dispOpen()) document.getElementById("display").innerHTML = displayHTML(); }

/* ---------------------------------------------------------------------------------------------------------------
   Feel. One easing family (a critically damped spring and a strong ease-out, in app.css), and four habits:
   a highlight that slides between rows and options instead of each one lighting up alone, tooltips that carry
   their key, toasts that can be undone, and a rail that previews what is under the pointer and snaps to flags.
   --------------------------------------------------------------------------------------------------------------- */
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/* Segmented controls: the selected pill slides from where it was, across re-renders. */
const segAt = new Map();
function slideSegs(root = document, snap = false) {
  root.querySelectorAll("[data-seg]").forEach((seg) => {
    const hl = seg.querySelector(":scope > .seg-hl"), on = seg.querySelector(":scope > .on");
    if (!hl) return;
    if (!on) { hl.style.opacity = "0"; return; }
    const to = { x: on.offsetLeft, w: on.offsetWidth }, from = segAt.get(seg.dataset.seg);
    segAt.set(seg.dataset.seg, to);
    const place = (r) => { hl.style.transform = `translateX(${r.x}px)`; hl.style.width = `${r.w}px`; };
    hl.style.opacity = "1";
    // A new pill starts at width 0, so placing it with the transition on would slide it in on every render and page load.
    // It only slides when the selection moved.
    hl.style.transition = "none";
    if (snap || !from || calm() || (from.x === to.x && from.w === to.w)) { place(to); void hl.offsetWidth; hl.style.transition = ""; return; }
    place(from); void hl.offsetWidth; hl.style.transition = ""; place(to);
  });
}

// A font that loads after the pill was measured (the mono skin, a Display pick) changes the button widths: re-measure without sliding.
document.fonts?.addEventListener("loadingdone", () => slideSegs(document, true));

/* Lists: one highlight per list follows the pointer from row to row. Faster for short hops, never over 280 ms. */
const GLIDE_ROWS = ".item, .node, .rule-row, .finding, .hit";
let lastY = 0, dirY = 1;
document.addEventListener("pointermove", (e) => { if (e.clientY !== lastY) dirY = e.clientY > lastY ? 1 : -1; lastY = e.clientY; }, { passive: true });
document.addEventListener("pointerover", (e) => {
  if (e.pointerType !== "mouse" || calm()) return;
  const row = e.target.closest(GLIDE_ROWS), box = row?.closest(".side, .panel, .rules-doc");
  if (!row || !box) return;
  let hl = box.querySelector(":scope .glide");
  const host = box.matches(".rules-doc") ? box : box;
  const fresh = !hl || hl.parentElement !== host;
  if (fresh) { hl = document.createElement("i"); hl.className = "glide"; host.prepend(hl); }
  const hostRect = host.getBoundingClientRect(), r = row.getBoundingClientRect();
  const x = r.left - hostRect.left + host.scrollLeft, y = r.top - hostRect.top + host.scrollTop;
  const prevY = parseFloat(hl.dataset.y || "NaN"), shown = hl.classList.contains("on");
  const ms = shown && !fresh ? Math.min(280, 180 + Math.abs(y - prevY) * 0.25) : 0;
  hl.style.transitionDuration = `${ms}ms, ${ms}ms, ${ms}ms, 100ms`;
  if (!shown || fresh) {  // enter from slightly behind the direction of travel
    hl.style.transitionDuration = "0ms";
    hl.style.transform = `translate(${x}px, ${y - dirY * 8}px) scale(.96)`; hl.style.width = `${r.width}px`; hl.style.height = `${r.height}px`;
    void hl.offsetWidth; hl.style.transitionDuration = "";
  }
  hl.dataset.y = y; hl.classList.add("on");
  hl.style.transform = `translate(${x}px, ${y}px)`; hl.style.width = `${r.width}px`; hl.style.height = `${r.height}px`;
  host.classList.add("gliding");
});
document.addEventListener("pointerout", (e) => {
  const box = e.target.closest?.(".side, .panel, .rules-doc");
  if (!box || box.contains(e.relatedTarget?.closest?.(GLIDE_ROWS) || null)) return;
  box.querySelector(":scope .glide")?.classList.remove("on");
});

/* Tooltips: a label and its key. 250 ms to open; once one is open, neighbours open at once. */
let tipTimer = 0, tipWarm = 0;
function hideTip() { clearTimeout(tipTimer); const t = $("#tip"); if (t?.classList.contains("on")) { t.classList.remove("on"); tipWarm = Date.now(); } }
document.addEventListener("pointerover", (e) => {
  const el = e.target.closest("[data-tip]");
  if (!el || e.pointerType === "touch") return;
  clearTimeout(tipTimer);
  // Names in lists only need a tooltip when they are cut off.
  const clip = el.matches(".item, .node, .fgroup") ? el.querySelector(".t, .p") || el : null;
  if (clip && clip.scrollWidth <= clip.clientWidth) return;
  const show = () => {
    if (!el.isConnected || !el.matches(":hover")) return;
    const t = $("#tip");
    t.innerHTML = `${esc(el.dataset.tip)}${el.dataset.key ? `<kbd>${esc(el.dataset.key)}</kbd>` : ""}`;
    const r = el.getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight;
    const below = r.bottom + 8 + h < innerHeight;
    const left = Math.min(innerWidth - w - 8, Math.max(8, r.left + r.width / 2 - w / 2));
    t.style.left = `${left}px`; t.style.top = `${below ? r.bottom + 8 : r.top - 8 - h}px`;
    t.dataset.side = below ? "below" : "above";
    t.classList.add("on");
  };
  if (Date.now() - tipWarm < 400 || $("#tip").classList.contains("on")) show(); else tipTimer = setTimeout(show, 250);
});
document.addEventListener("pointerout", (e) => { if (e.target.closest?.("[data-tip]") && !e.relatedTarget?.closest?.("[data-tip]")) hideTip(); });
document.addEventListener("pointerdown", hideTip, true);
document.addEventListener("scroll", hideTip, true);

/* Toasts hold while the pointer is on them. */
$("#toast").addEventListener("pointerenter", () => clearTimeout(toast.t));
$("#toast").addEventListener("pointerleave", () => { if ($("#toast").classList.contains("on")) armToast(undoFn ? 2500 : 1200); });

/* The findings count reads "3/12" once you are stepping through them; the figure rolls when it changes. */
function posText(n) {
  const list = visibleFindings(), i = list.findIndex((f) => f.fid === S.cur);
  return i < 0 ? `${n}` : `${i + 1}<span class="of">/${list.length}</span>`;
}
function tickPos() {
  const el = $(".bar .pos");
  if (!el) return;
  el.innerHTML = posText(visibleFindings().length);
  el.classList.remove("tick"); void el.offsetWidth; el.classList.add("tick");
}
function popCheck(id) {
  document.querySelectorAll(`.item[data-id="${CSS.escape(id)}"] .check, .bar [data-act=review]`).forEach((el) => { el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop"); });
}

/*
 * Editing, in the Mac app. A change that is files on disk here (uncommitted work, or the checked-out branch) can be
 * edited in a window, handed one finding at a time to a coding agent, and committed like `git commit`. The review
 * redraws from disk after each save, fix and commit.
 */
function editable() { const it = HOST && ITEMS.find((x) => x.id === S.id); return it?.edit && it.repo ? it : null; }
function showModal(kind) { const m = $("#modal"); m.className = `modal ${kind}`; if (!m.open) m.showModal(); return m; }
function requestClose() {
  const ta = $("#modal .ed-text");
  if (ta && ta.value !== ED.saved && !ED.warned) { ED.warned = true; toast("Unsaved edits. Close again to drop them."); return; }
  closeModal();
}

const ED = { repo: null, path: null, hash: null, saved: "", warned: false, indent: "  " };
async function openEditor(fileIdx, line = 1, fid = null) {
  const it = editable(), f = DATA[S.id]?.files[fileIdx];
  if (!it || !f) return;
  let got;
  try { got = await ask("read", { repo: it.repo, path: f.path }); } catch (err) { toast(err.message); return; }
  const indent = got.text.match(/^(\t| +)\S/m)?.[1];
  Object.assign(ED, { repo: it.repo, path: f.path, hash: got.hash, saved: got.text, warned: false, indent: indent?.[0] === "\t" ? "\t" : indent?.length === 4 ? "    " : "  " });
  const fd = fid && DATA[S.id].findings.find((x) => x.fid === fid);
  const parts = f.path.split("/"), name = parts.pop();
  const m = showModal("editor");
  m.innerHTML = `<div class="modal-h">${icon("pencil-simple")}<h2 class="ed-path">${parts.length ? esc(parts.join("/")) + "/" : ""}<b>${esc(name)}</b><span class="ed-dirty" hidden>Edited</span></h2><button class="ibtn" data-act="close" aria-label="Close">${icon("x")}</button></div>
    ${fd ? `<div class="ed-brief"><span class="sev ${fd.r.severity}"></span><div><p><b>${esc(fd.r.title)}.</b> ${md(fd.msg)}</p><p><b>Fix.</b> ${md(fd.r.fix)}</p></div>${fd.r.good ? `<div class="ex"><pre class="good">${esc(fd.r.good)}</pre></div>` : ""}</div>` : ""}
    <div class="ed"><pre class="ed-ln" aria-hidden="true"></pre><textarea class="ed-text" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="${esc(f.path)}"></textarea></div>
    <div class="modal-f"><span class="hint"><kbd>⌘S</kbd> saves <kbd>Esc</kbd> closes</span>${fd && M.host?.agent ? fixHTML(fd) : ""}<button class="btn primary" data-act="ed-save">${icon("floppy-disk", "sm")}Save</button></div>`;
  const ta = m.querySelector(".ed-text");
  ta.value = got.text;
  edGutter();
  const at = got.text.split("\n").slice(0, Math.max(0, line - 1)).reduce((n, l) => n + l.length + 1, 0);
  ta.focus({ preventScroll: true });
  ta.setSelectionRange(at, at);
  ta.scrollTop = Math.max(0, (line - 6) * parseFloat(getComputedStyle(ta).lineHeight));
  ta.dispatchEvent(new Event("scroll"));
}
function edGutter() {
  const ta = $("#modal .ed-text"), ln = $("#modal .ed-ln");
  if (!ta) return;
  const n = ta.value.split("\n").length;
  if (+ln.dataset.n !== n) { ln.dataset.n = n; ln.textContent = Array.from({ length: n }, (_, i) => i + 1).join("\n"); }
  $("#modal .ed-dirty").hidden = ta.value === ED.saved;
}
async function saveEditor() {
  const ta = $("#modal .ed-text");
  if (!ta) return;
  try {
    const r = await ask("write", { repo: ED.repo, path: ED.path, text: ta.value, hash: ED.hash });
    Object.assign(ED, { hash: r.hash, saved: ta.value, warned: false });
    edGutter();
    toast(`Saved ${ED.path.split("/").pop()}`);
  } catch (err) { toast(err.message); }
}
/* After an agent changed the file under an open editor with no unsaved edits, show what it wrote. */
async function reloadEditor(path) {
  const ta = $("#modal .ed-text");
  if (!ta || ED.path !== path || ta.value !== ED.saved) return;
  try {
    const got = await ask("read", { repo: ED.repo, path });
    const y = ta.scrollTop;
    Object.assign(ED, { hash: got.hash, saved: got.text });
    ta.value = got.text; ta.scrollTop = y; edGutter();
  } catch (err) { toast(err.message); }
}

/* One finding to a coding agent, run headless in the repository with leave to edit files and nothing else. */
const FIXING = new Set(), FIXED = [];
function fixHTML(f, small = false) {
  const busy = FIXING.has(f.fid), who = M.host.agent;
  const label = busy ? `${who} is fixing this` : `Fix with ${who}`;
  return small
    ? `<button class="ibtn ${busy ? "busy" : ""}" data-act="fix" data-fid="${esc(f.fid)}" data-tip="${esc(label)}" aria-label="${esc(label)}" ${busy ? "disabled" : ""}>${icon("magic-wand", "sm")}</button>`
    : `<button class="btn ${busy ? "busy" : ""}" data-act="fix" data-fid="${esc(f.fid)}" ${busy ? "disabled" : ""}>${icon("magic-wand", "sm")}${esc(label)}</button>`;
}
const PROMPT_CODE_CHARS = 300;  // enough of the flagged line to find it, short of a whole minified one
function fixPrompt(f) {
  const where = `${f.path}:${f.line}${f.end && f.end !== f.line ? "-" + f.end : ""}`;
  return `Fix this finding from redline, a code review linter. Change only what the fix needs, keep the file's style, and do not commit.

${where} [${f.rule}] ${f.r.title}
Problem: ${f.msg}
Why: ${f.r.why}
Fix: ${f.r.fix}
${f.text.trim() ? `Code: ${f.text.trim().slice(0, PROMPT_CODE_CHARS)}\n` : ""}${f.r.good ? `\nWhat good code looks like:\n${f.r.good}\n` : ""}`;
}
function redrawFix(fid) {
  const f = DATA[S.id]?.findings.find((x) => x.fid === fid);
  if (!f) return;
  for (const b of document.querySelectorAll(`[data-act=fix][data-fid="${CSS.escape(fid)}"]`)) b.outerHTML = fixHTML(f, b.classList.contains("ibtn"));
}
async function fixFinding(fid) {
  const it = editable(), f = DATA[S.id]?.findings.find((x) => x.fid === fid);
  if (!it || !f || FIXING.has(fid)) return;
  const ta = $("#modal .ed-text");
  if (ta && ED.path === f.path && ta.value !== ED.saved) { toast("Save your edits first, so the agent works on them."); return; }
  FIXING.add(fid); redrawFix(fid);
  toast(`${M.host.agent} is fixing ${f.r.title}`);
  try {
    const r = await ask("fix", { repo: it.repo, prompt: fixPrompt(f) });
    FIXED.push(`${f.r.title} in ${f.path.split("/").pop()}`);
    // In the editor the new text shows in place; anywhere else the agent's account of what it did opens in a window.
    if ($("#modal").open) { toast(`${M.host.agent} fixed ${f.r.title}`); reloadEditor(f.path); }
    else fixedWindow(f, r);
  } catch (err) { toast(err.message); }
  FIXING.delete(fid); redrawFix(fid);
}

function fixedWindow(f, r) {
  const m = showModal("fixed");
  m.innerHTML = `<div class="modal-h">${icon("magic-wand")}<h2>${esc(r.agent)} fixed ${esc(f.r.title)}</h2><button class="ibtn" data-act="close" aria-label="Close">${icon("x")}</button></div>
    <div class="modal-b"><p class="fx-where"><code>${esc(f.path)}</code></p><div class="fx-said">${r.said.trim().split(/\n{2,}/).map((p) => `<p>${md(p).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>")}</p>`).join("")}</div></div>
    <div class="modal-f"><span class="hint">The review redraws with the new code.</span><button class="btn" data-act="close">Done</button><button class="btn primary" data-act="commit">${icon("git-commit", "sm")}Commit</button></div>`;
}

/* Commit: the branch, every changed file with a box to leave it out, and a message. */
const CM = { repo: null, st: null, pick: new Set(), msg: "" };
const GIT_STATE = { M: "modified", A: "added", D: "deleted", R: "renamed", C: "copied", T: "modified", U: "conflict", "?": "new" };
async function openCommit() {
  const it = editable();
  if (!it) return;
  let st;
  try { st = await ask("status", { repo: it.repo }); } catch (err) { toast(err.message); return; }
  const fresh = CM.repo !== it.repo;
  Object.assign(CM, { repo: it.repo, st, pick: new Set(st.files.map((f) => f.path)) });
  if (fresh || !CM.msg) CM.msg = FIXED.length === 1 ? `Fix ${FIXED[0]}` : FIXED.length ? `Fix ${FIXED.length} redline findings\n\n${FIXED.map((x) => `- ${x}`).join("\n")}` : "";
  showModal("commit");
  renderCommit();
  $("#modal .cm-msg")?.focus();
}
function renderCommit() {
  const m = $("#modal"), st = CM.st, n = CM.pick.size, all = st.files.length;
  const msg = m.querySelector(".cm-msg");
  if (msg) CM.msg = msg.value;
  const row = (f) => {
    const parts = f.path.split("/"), name = parts.pop(), state = GIT_STATE[f.y !== " " ? f.y : f.x] || "changed";
    return `<label class="cm-file"><input type="checkbox" data-act="cm-pick" data-path="${esc(f.path)}" ${CM.pick.has(f.path) ? "checked" : ""}>
      <span class="path">${f.old ? esc(f.old) + " → " : ""}${parts.length ? esc(parts.join("/")) + "/" : ""}<b>${esc(name)}</b></span><span class="tag ${state}">${state}</span></label>`;
  };
  m.innerHTML = `<div class="modal-h">${icon("git-commit")}<h2>Commit to <code>${esc(st.branch || "detached HEAD")}</code></h2><button class="ibtn" data-act="close" aria-label="Close">${icon("x")}</button></div>
    <div class="modal-b">
      ${all ? `<div class="cm-files"><label class="cm-all"><input type="checkbox" data-act="cm-all" ${n === all ? "checked" : ""}>${all} changed ${all === 1 ? "file" : "files"}</label>${st.files.map(row).join("")}</div>
      <textarea class="cm-msg" rows="4" placeholder="What this commit does" aria-label="Commit message" spellcheck="true"></textarea>`
      : `<p class="cm-none">Nothing to commit. Every file matches the last commit.</p>`}
      ${st.last ? `<p class="cm-last">Last commit <code>${esc(st.last.sha)}</code> ${esc(st.last.subject)}</p>` : ""}
    </div>
    <div class="modal-f"><span class="hint">${all ? "<kbd>⌘↵</kbd> commits" : ""}</span><button class="btn primary" data-act="cm-do" ${n ? "" : "disabled"}>${icon("git-commit", "sm")}Commit ${n} ${n === 1 ? "file" : "files"}</button></div>`;
  const ta = m.querySelector(".cm-msg");
  if (ta) ta.value = CM.msg;
}
async function doCommit() {
  const ta = $("#modal .cm-msg"), btn = $("#modal [data-act=cm-do]");
  if (!ta || !CM.pick.size) return;
  if (!ta.value.trim()) { toast("Write a commit message first."); ta.focus(); return; }
  const paths = CM.st.files.filter((f) => CM.pick.has(f.path)).flatMap((f) => (f.old ? [f.path, f.old] : [f.path]));
  btn.disabled = true;
  try {
    const r = await ask("commit", { repo: CM.repo, paths, message: ta.value });
    FIXED.length = 0; CM.msg = "";
    closeModal();
    toast(`Committed ${r.done}`);
  } catch (err) { toast(err.message); btn.disabled = false; }
}
$("#modal").addEventListener("input", (e) => { if (e.target.matches(".ed-text")) { ED.warned = false; edGutter(); } });
$("#modal").addEventListener("scroll", (e) => { if (e.target.matches(".ed-text")) $("#modal .ed-ln").scrollTop = e.target.scrollTop; }, true);
$("#modal").addEventListener("keydown", (e) => {
  if (e.metaKey && e.key === "s" && $("#modal .ed-text")) { e.preventDefault(); saveEditor(); }
  else if (e.metaKey && e.key === "Enter" && $("#modal .cm-msg")) { e.preventDefault(); doCommit(); }
  else if (e.key === "Tab" && !e.shiftKey && e.target.matches(".ed-text")) { e.preventDefault(); document.execCommand("insertText", false, ED.indent); }
});

/* The dialog leaves faster than it arrives. */
function closeModal() {
  const m = $("#modal");
  if (!m.open) return;
  // A closed dialog keeps nothing: the toast goes back to the page and the window it showed is gone.
  const done = () => { m.close(); document.body.appendChild($("#toast")); m.innerHTML = ""; m.className = "modal"; };
  if (calm()) { done(); return; }
  m.classList.add("closing");
  setTimeout(done, 120);
}
$("#modal").addEventListener("cancel", (e) => { e.preventDefault(); requestClose(); });

/* Rail preview: what is under the pointer, by file and line, snapped to a flag within a few pixels. */
let railRows = null;
function railIndex() {
  if (railRows) return railRows;
  railRows = [...document.querySelectorAll("#doc .r[id^='L-']")].map((el) => {
    const [, fi, line] = el.id.split("-");
    return { top: el.offsetTop, fi: +fi, line: +line, flag: el.classList.contains("flag") };
  });
  return railRows;
}
function railHit(e) {
  const cv = $("#rail"), rect = cv.getBoundingClientRect(), doc = $("#doc");
  const k = rect.height / Math.max(1, doc.scrollHeight), y = (e.clientY - rect.top) / k;
  const rows = railIndex();
  if (!rows.length) return null;
  let lo = 0, hi = rows.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (rows[mid].top <= y) lo = mid; else hi = mid - 1; }
  let row = rows[lo], snapped = false;
  const reach = 5 / k;
  for (let i = Math.max(0, lo - 40); i < Math.min(rows.length, lo + 40); i++) {
    const r = rows[i];
    if (r.flag && Math.abs(r.top - y) <= reach && (!snapped || Math.abs(r.top - y) < Math.abs(row.top - y))) { row = r; snapped = true; }
  }
  const d = DATA[S.id], file = d?.files[row.fi];
  const fs = snapped && d ? d.findings.filter((f) => shown(f) && f.file.idx === row.fi && f.line === row.line) : [];
  return { y: row.top * k, path: file?.path || "", line: row.line, findings: fs, fid: fs[0]?.fid || null };
}
function railPeek(e) {
  if (e.pointerType === "touch") return;
  const hit = railHit(e), p = $("#peek");
  if (!hit) { p.classList.remove("on"); return; }
  const name = hit.path.split("/").pop();
  p.innerHTML = `<span class="where">${esc(name)}<b>:${hit.line}</b></span>${hit.findings.map((f) => `<span class="pf"><span class="sev ${f.r.severity}"></span>${esc(f.r.title)}</span>`).join("")}`;
  p.classList.toggle("flagged", hit.findings.length > 0);
  p.style.transform = `translateY(${Math.round(hit.y)}px)`;
  p.classList.add("on");
  $("#rail").style.cursor = hit.fid ? "pointer" : "ns-resize";
}

/* Edge fades on the side lists, only where there is more to scroll to. */
function fades(el) { el.classList.toggle("fade-b", el.scrollTop + el.clientHeight < el.scrollHeight - 2); el.classList.toggle("fade-t", el.scrollTop > 2); }
for (const id of ["side", "panel"]) { const el = document.getElementById(id); el.addEventListener("scroll", () => fades(el), { passive: true }); new ResizeObserver(() => fades(el)).observe(el); }

/* Events */
document.addEventListener("click", async (e) => {
  if (dispOpen() && !e.target.closest("#display, [data-act=display]")) toggleDisplay(false);
  const t = e.target.closest("[data-act]");
  if (!t) return;
  const act = t.dataset.act;
  const fidOf = () => t.closest("[data-fid]")?.dataset.fid;
  switch (act) {
    case "open": openChange(t.dataset.id); break;
    case "edit": { e.stopPropagation(); const f = +t.dataset.f; const first = DATA[S.id]?.findings.find((x) => x.file.idx === f && shown(x)); openInEditor(f, first?.line); break; }
    case "review": {
      e.stopPropagation();
      const it = ITEMS.find((x) => x.id === t.dataset.id);
      const k = reviewKey(it);
      const was = !!S.reviewed[k];
      if (was) delete S.reviewed[k]; else S.reviewed[k] = 1;
      save(); renderSide(); renderBar();
      if (!was) { popCheck(it.id); toast("Marked reviewed", () => { delete S.reviewed[k]; save(); renderSide(); renderBar(); }); }
      break;
    }
    case "tab": S.tab = t.dataset.tab; S.focusRule = null; render(); break;
    case "rscope": S.ruleScope = t.dataset.v; renderSide(); break;
    case "rule": S.tab = "rules"; S.focusRule = S.focusRule === t.dataset.rule && t.closest(".side") ? null : t.dataset.rule; render(); $("#scroller").scrollTop = 0; if (narrow()) closeDrawers(); break;
    case "file": {
      const f = +t.dataset.f; S.folded.delete(f); S.folded.add(-1 - f); await renderDoc();
      const el = document.getElementById(`F-${f}`); if (el) $("#scroller").scrollTop = el.offsetTop;
      if (narrow()) closeDrawers(); break;
    }
    case "fold": { const f = +t.dataset.f; const sec = t.closest(".file"); const folded = sec.classList.toggle("folded"); if (folded) { S.folded.add(f); S.folded.delete(-1 - f); } else { S.folded.delete(f); S.folded.add(-1 - f); } drawRail(); break; }
    case "unfold": S.expanded.add(t.dataset.key); renderDoc(); break;
    case "was": if (S.wasOpen.has(t.dataset.key)) S.wasOpen.delete(t.dataset.key); else S.wasOpen.add(t.dataset.key); renderDoc(); break;
    case "view": S.view = t.dataset.v; save(); renderBar(); renderDoc(); break;
    case "comments": S.comments = !S.comments; save(); renderBar(); renderDoc(); break;
    case "panel":
      if (narrow()) $("#app").classList.toggle("panel-open");
      else { S.panel = !S.panel; save(); $("#app").classList.toggle("no-panel", !S.panel); drawRail(); }
      renderBar(); break;
    case "side": $("#app").classList.toggle("side-open"); break;
    case "sev": if (S.sevOff.has(t.dataset.v)) S.sevOff.delete(t.dataset.v); else S.sevOff.add(t.dataset.v); save(); render(); break;
    case "old": S.showOld = !S.showOld; save(); render(); break;
    case "toggle-rule": if (S.ruleOff.has(t.dataset.rule)) S.ruleOff.delete(t.dataset.rule); else S.ruleOff.add(t.dataset.rule); save(); render(); break;
    case "allrules": S.ruleOff.clear(); save(); render(); break;
    case "rulejump": { const f = visibleFindings().find((x) => x.rule === t.dataset.rule); if (f) goto(f.fid); break; }
    case "goto": if (!e.target.closest("[data-act=restore]")) goto(t.dataset.fid); break;
    case "restore": e.stopPropagation(); delete S.dismissed[t.dataset.fid]; save(); render(); break;
    case "explain": { const fid = fidOf(); if (S.open.has(fid)) S.open.delete(fid); else S.open.add(fid); rerenderNote(fid); break; }
    case "mute": { const fid = fidOf(); const f = DATA[S.id]?.findings.find((x) => x.fid === fid); if (f) { S.ruleOff.add(f.rule); save(); render(); toast(`Hid “${f.r.title}”`, () => { S.ruleOff.delete(f.rule); save(); render(); }); } break; }
    case "dismiss": {
      const fid = fidOf();
      if (S.dismissed[fid]) { delete S.dismissed[fid]; save(); render(); break; }
      S.dismissing = S.dismissing === fid ? null : fid; rerenderNote(fid);
      document.querySelector(`.dismiss-form[data-fid="${CSS.escape(fid)}"] input`)?.focus(); break;
    }
    case "jump": { const fid = t.dataset.fid; openChange(t.dataset.id); await loadChange(t.dataset.id); await renderDoc(); goto(fid); break; }
    case "export": openExport(); break;
    case "keys": keysHelp(); break;
    case "add": HOST?.postMessage({ type: "add" }); break;
    case "display": e.stopPropagation(); toggleDisplay(); break;
    case "retry": delete FAILED[t.dataset.id]; renderDoc(); break;
    case "dset": { const k = t.dataset.k, v = t.dataset.v; setDisplay({ [k]: k === "wrap" ? v === "true" : v }); break; }
    case "dtheme": setTheme(t.dataset.v); break;
    case "dskin": setSkin(t.dataset.v); break;
    case "wrap": setDisplay({ wrap: !DISPLAY.wrap }); break;
    case "dplain": setDisplay({ add: "none", flag: "none", syntax: "off", rows: "plain" }); break;
    case "dreset": setDisplay({ ...DISPLAY_DEFAULT }); break;
    case "gh-here": { const u = await githubLink(here()); if (u) openURL(u); break; }
    case "link-here": { const u = await githubLink(here()); if (u) copyText(u, "Link copied"); break; }
    case "edit-here": { const h = here(); if (h) openInEditor(h.file.idx, h.line); break; }
    case "copy-branch": { const it = ITEMS.find((x) => x.id === S.id); if (it) copyText(it.head, `Copied ${it.head}`); break; }
    case "addpath": $("#doc").innerHTML = loaderHTML(`Reading ${t.querySelector(".wl-name")?.textContent || "the repository"}`); HOST?.postMessage({ type: "addpath", path: t.dataset.path }); break;
    case "unrepo": e.stopPropagation(); HOST?.postMessage({ type: "unrepo", repo: t.dataset.repo }); break;
    case "theme": toggleTheme(); break;
    case "skin": cycleSkin(); break;
    case "close": requestClose(); break;
    case "ed-open": {
      e.stopPropagation();
      const f = DATA[S.id]?.findings.find((x) => x.fid === fidOf());
      if (f) openEditor(f.file.idx, f.line, f.fid);
      else openEditor(+t.dataset.f, DATA[S.id]?.findings.find((x) => x.file.idx === +t.dataset.f && shown(x))?.line || 1);
      break;
    }
    case "ed-save": saveEditor(); break;
    case "fix": fixFinding(t.dataset.fid || fidOf()); break;
    case "commit": openCommit(); break;
    case "cm-pick": if (t.checked) CM.pick.add(t.dataset.path); else CM.pick.delete(t.dataset.path); renderCommit(); break;
    case "cm-all": CM.pick = new Set(t.checked ? CM.st.files.map((f) => f.path) : []); renderCommit(); break;
    case "cm-do": doCommit(); break;
    case "xf": EXPORT.format = t.dataset.v; store.set("exportFormat", EXPORT.format); renderExport(); break;
    case "xs": EXPORT.scope = t.dataset.v; renderExport(); break;
    case "copy": {
      try { await navigator.clipboard.writeText($("#modal").dataset.text); } catch { $("textarea.out").select(); document.execCommand("copy"); }
      t.classList.add("done"); t.innerHTML = `${icon("check", "sm")}Copied`;
      setTimeout(() => { if (t.isConnected) { t.classList.remove("done"); t.innerHTML = `${icon("copy", "sm")}Copy`; } }, 1400);
      break;
    }
    case "undo": { const f = undoFn; undoFn = null; $("#toast").classList.remove("on"); f?.(); break; }
    case "download": {
      const ext = EXPORT.format === "github" ? "json" : "md";
      const name = EXPORT.format === "github" ? "review.json" : `redline-${S.id || "rules"}.${ext}`;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([$("#modal").dataset.text], { type: ext === "json" ? "application/json" : "text/markdown" }));
      a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); break;
    }
  }
});
document.addEventListener("change", (e) => { if (e.target.matches("[data-act=xt]")) { EXPORT.template = e.target.value; store.set("exportTemplate", EXPORT.template); renderExport(); } });
document.addEventListener("submit", (e) => {
  const form = e.target.closest(".dismiss-form");
  if (!form) return;
  e.preventDefault();
  S.dismissed[form.dataset.fid] = { reason: form.reason.value.trim(), at: new Date().toISOString().slice(0, 10) };
  const fid = form.dataset.fid;
  S.dismissing = null; save(); render(); toast("Dismissed", () => { delete S.dismissed[fid]; save(); render(); });
});
function rerenderNote(fid) {
  const el = document.getElementById(`n-${fid}`);
  const f = DATA[S.id]?.findings.find((x) => x.fid === fid);
  if (el && f) { el.outerHTML = noteHTML(f); drawRail(); } else renderDoc();
}
$("#scrim").addEventListener("click", closeDrawers);

/*
 * Sidebars. Drag the edge between a sidebar and the code to resize it, drag it nearly shut to close it, and drag
 * it back out to open it again. Double-click an edge to put that sidebar back to its first width. Arrow keys work
 * on a focused edge.
 */
const WIDTHS = { side: { min: 200, max: 520, def: 280 }, panel: { min: 260, max: 640, def: 360 } };
function applyWidths() {
  const st = document.documentElement.style;
  if (S.sideW) st.setProperty("--side", `${S.sideW}px`); else st.removeProperty("--side");
  if (S.panelW) st.setProperty("--panel", `${S.panelW}px`); else st.removeProperty("--panel");
  $("#app").classList.toggle("no-side", !S.sideOn);
  $("#app").classList.toggle("no-panel", !S.panel || S.tab === "rules" || (HOST && !S.id));
}
for (const grip of document.querySelectorAll(".grip")) {
  const which = grip.id === "grip-side" ? "side" : "panel";
  const lim = WIDTHS[which];
  const dir = which === "side" ? 1 : -1;  // dragging right widens the side and narrows the panel
  const isOpen = () => (which === "side" ? S.sideOn : S.panel);
  const setW = (w) => {
    const open = w >= lim.min * 0.55;
    const was = isOpen();
    if (which === "side") { S.sideOn = open; if (open) S.sideW = Math.round(Math.min(lim.max, Math.max(lim.min, w))); }
    else { S.panel = open; if (open) S.panelW = Math.round(Math.min(lim.max, Math.max(lim.min, w))); }
    applyWidths();
    if (was !== open && which === "panel") renderBar();
  };
  const current = () => (isOpen() ? (which === "side" ? $("#side") : $("#panel")).getBoundingClientRect().width : 0);
  let x0 = 0, w0 = 0, raf = 0, nx = 0;
  grip.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    x0 = e.clientX; w0 = current();
    grip.setPointerCapture(e.pointerId); grip.classList.add("on"); document.documentElement.classList.add("resizing");
  });
  grip.addEventListener("pointermove", (e) => {
    if (!grip.classList.contains("on")) return;
    nx = e.clientX;
    raf ||= requestAnimationFrame(() => { raf = 0; setW(w0 + (nx - x0) * dir); });
  });
  const end = () => {
    if (!grip.classList.contains("on")) return;
    grip.classList.remove("on"); grip.blur(); document.documentElement.classList.remove("resizing"); save(); drawRail();
  };
  grip.addEventListener("pointerup", end);
  grip.addEventListener("pointercancel", end);
  grip.addEventListener("dblclick", () => {
    if (which === "side") { S.sideW = null; S.sideOn = true; } else { S.panelW = null; S.panel = true; }
    applyWidths(); renderBar(); save(); drawRail();
  });
  grip.addEventListener("keydown", (e) => {
    const step = e.shiftKey ? 64 : 16;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault(); e.stopPropagation();
      const w = isOpen() ? current() : 0;
      setW(Math.max(isOpen() ? lim.min : lim.def, w + (e.key === "ArrowRight" ? step : -step) * dir)); save(); drawRail();
    } else if (e.key === "Enter") {
      e.preventDefault(); e.stopPropagation();
      setW(isOpen() ? 0 : (which === "side" ? S.sideW : S.panelW) || lim.def); save(); drawRail();
    }
  });
}
applyWidths();
$("#scroller").addEventListener("scroll", () => drawRail(false), { passive: true });
addEventListener("resize", () => { syncView(); drawRail(); });
new ResizeObserver(() => { syncView(); drawRail(); }).observe($("#scroller"));
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { renderSide(); drawRail(); });
{
  const rail = $("#rail");
  let drag = false;
  rail.addEventListener("pointerdown", (e) => {
    const hit = railHit(e);
    if (hit?.fid) { goto(hit.fid); return; }  // a click on a flag lands on that finding exactly
    drag = true; rail.setPointerCapture(e.pointerId); railScroll(e); railPeek(e);
  });
  rail.addEventListener("pointermove", (e) => { if (drag) railScroll(e); railPeek(e); });
  rail.addEventListener("pointerup", () => { drag = false; });
  rail.addEventListener("pointerleave", () => { if (!drag) $("#peek").classList.remove("on"); });
  rail.addEventListener("wheel", (e) => { e.preventDefault(); $("#scroller").scrollBy(e.deltaX, e.deltaY); }, { passive: false });
}
document.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.matches("input, textarea, select")) return;
  const k = e.key;
  hideTip();
  // Holding a key repeats moves (j k n p) but never flips a toggle back and forth.
  if (e.repeat && !"jknp".includes(k)) return;
  if (k === "z" && undoFn) { e.preventDefault(); $("#toast [data-act=undo]")?.click(); return; }
  if (k === "Escape" && dispOpen()) { toggleDisplay(false); return; }
  if ($("#modal").open) return;
  if (k === "Escape") { if (S.dismissing) { const f = S.dismissing; S.dismissing = null; rerenderNote(f); } closeDrawers(); return; }
  const acts = {
    j: () => step(1), k: () => step(-1), n: () => moveChange(1), p: () => moveChange(-1),
    v: () => { const order = ["whole", "split", "changes"]; S.view = order[(order.indexOf(S.view) + 1) % 3]; save(); renderBar(); renderDoc(); },
    c: () => { S.comments = !S.comments; save(); renderBar(); renderDoc(); },
    f: () => document.querySelector("[data-act=panel]")?.click(),
    o: () => { S.showOld = !S.showOld; save(); render(); },
    x: () => document.querySelector(".bar [data-act=review]")?.click(),
    d: () => { if (S.cur) { S.dismissing = S.cur; rerenderNote(S.cur); document.querySelector(".dismiss-form input")?.focus(); } },
    a: () => toggleDisplay(), w: () => setDisplay({ wrap: !DISPLAY.wrap }), e: openExport, r: () => { S.tab = S.tab === "rules" ? "changes" : "rules"; S.focusRule = null; render(); }, t: toggleTheme, s: cycleSkin, "?": keysHelp,
    g: () => document.querySelector(".bar [data-act=commit]")?.click(),
  };
  if (acts[k]) { e.preventDefault(); acts[k](); }
});
addEventListener("hashchange", () => { const id = decodeURIComponent(location.hash.slice(1)); if (id && id !== S.id) openChange(id, false); });

/* Start */
{
  const fromHash = decodeURIComponent(location.hash.slice(1));
  const last = store.get("last", null);
  // A first run in the Mac app opens on the welcome, even when pull requests are already listed.
  const first = HOST && M.setup ? null : ITEMS.find((x) => x.id === fromHash) || ITEMS.find((x) => x.id === last) || ITEMS[0];
  if (first) openChange(first.id, !fromHash && !EMBED); else render();
  if (Q.get("tab") === "rules") { S.tab = "rules"; S.focusRule = RULES[Q.get("rule")] ? Q.get("rule") : null; render(); }
  if (first && Q.has("explain")) loadChange(first.id).then(async () => {
    const f = visibleFindings().find((x) => x.rule === Q.get("explain")) || visibleFindings()[0];
    if (f) { S.open.add(f.fid); await renderDoc(); goto(f.fid); }
  });
  if (["agent", "markdown", "github"].includes(Q.get("export"))) { EXPORT.format = Q.get("export"); loadChange(first?.id).then(openExport); }
}

/* In the Mac app, double-clicking a line opens the file there. Split rows carry the new side's number last. */
if (HOST) document.addEventListener("dblclick", (e) => {
  const row = e.target.closest(".file .r, .file [id^='L-']");
  const sec = row?.closest(".file");
  if (!row || !sec) return;
  const nums = [...row.querySelectorAll(".ln")].map((x) => parseInt(x.textContent, 10)).filter((x) => x > 0);
  openInEditor(+sec.dataset.f, nums[nums.length - 1]);
});

/* The window has no title bar: the header and the brand row move it. Tell the host where they are and which parts are controls. */
if (HOST) {
  const box = (el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; };
  let queued = false;
  const send = () => {
    queued = false;
    const zones = [...document.querySelectorAll("#bar, #side .brand")].map(box);
    const holes = [...document.querySelectorAll("#bar button, #bar a, #bar input, #bar select, #bar label, #side .brand button, #side .brand a, .grip")].map(box);
    HOST.postMessage({ type: "chrome", zones, holes });
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(send); } };
  new MutationObserver(queue).observe(document.getElementById("app"), { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style"] });
  addEventListener("resize", queue);
  document.getElementById("side").addEventListener("scroll", queue, { passive: true });
  queue();
  HOST.postMessage({ type: "ready" });
}
