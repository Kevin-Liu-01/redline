"""Rules for the marks of generated UI: unmotivated decoration, template palettes and copy that sells instead of says.

Source: "LLM UI Smells & How to Avoid Them" (gist by birep). Class names live in strings, so most patterns read the raw line.
"""

from __future__ import annotations

import re

from .base import Pattern as P
from .base import Rule

I = re.I
UI = ("ts", "c", "text")  # .tsx/.jsx/.vue/.svelte, .css/.scss, .html
MARKUP = r"\.(?:[jt]sx|vue|svelte|html?|astro|mdx)$"

RULES: list[Rule] = [
    Rule(
        id="ui-template-purple", title="Template purple", severity="low", category="ui", research="ui-template-purple", languages=UI,
        patterns=(P(r"#(?:6366f1|8b5cf6|7c3aed|a855f7|4f46e5|9333ea)\b|\b(?:bg|from|via|to|text|ring|border)-(?:indigo|violet|purple)-[4-7]00\b", where="any", flags=I),),
        message="`{match}` is the default indigo-violet of template kits. Nothing about the product chose it.",
        why="Indigo and violet are the most over-represented accents in UI templates, so they read as 'generated' before anyone reads a word.",
        fix="Pick one accent that belongs to the product, keep everything else neutral, and put the color in a token.",
        bad='<button className="bg-indigo-500 text-white">Save</button>', good='<button className="bg-accent text-on-accent">Save</button>',
        hits=('<a className="bg-indigo-500">x</a>', ("src/app.css", ".btn { background: #6366f1; }\n")), clean=('<a className="bg-accent">x</a>',),
    ),
    Rule(
        id="ui-diagonal-gradient", title="Decorative gradient", severity="low", category="ui", research="ui-template-purple", languages=UI,
        patterns=(P(r"(?<!repeating-)linear-gradient\(\s*135deg|\bbg-gradient-to-(?:br|tr|bl|tl)\b|\bbg-clip-text\b[^\"'`]*\btext-transparent\b|\btext-transparent\b[^\"'`]*\bbg-clip-text\b", where="any"),),
        message="A diagonal or text gradient ({match}) where a flat color would say the same thing.",
        why="135-degree gradients and gradient text are template defaults. They add visual noise and lower contrast without showing any state.",
        fix="Use a flat, confident color. Keep gradients for things that really change continuously, like a progress fill or a heat map.",
        bad='<h1 className="bg-gradient-to-br from-pink-500 to-violet-600 bg-clip-text text-transparent">', good='<h1 className="text-ink">',
        hits=('<div className="bg-gradient-to-br from-a to-b" />', ("src/a.css", ".hero { background: linear-gradient(135deg, #f0f, #0ff); }\n")),
        clean=('<div className="bg-surface" />', ("src/a.css", ".empty { background: repeating-linear-gradient(135deg, transparent 0 5px, var(--line) 5px 6px); }\n")),
    ),
    Rule(
        id="ui-aurora-blob", title="Glow blob", severity="low", category="ui", research="ui-template-purple", languages=UI,
        patterns=(P(r"\bblur-(?:2xl|3xl)\b|\bblur-\[\d{2,}px\]|filter:\s*blur\(\s*(?:[3-9]\d|\d{3,})px\s*\)", where="any"),),
        message="A heavily blurred shape ({match}): the ambient glow orb of template landing pages.",
        why="Big blurred blobs behind content are decoration with no meaning. They also cost paint time on every frame they are visible.",
        fix="Delete it. If the page needs a ground, make it carry real content or structure.",
        bad='<div className="absolute -z-10 h-96 w-96 rounded-full bg-purple-500 blur-3xl" />', good="(no element)",
        hits=('<div className="h-96 w-96 rounded-full blur-3xl" />',), clean=('<img className="blur-sm" />',),
    ),
    Rule(
        id="ui-glass", title="Glassmorphism", severity="low", category="ui", research="ui-template-purple", languages=UI,
        patterns=(P(r"\bbackdrop-blur(?:-(?:md|lg|xl|2xl|3xl))?\b(?=[^\"'`]*\bbg-white/\d+)|\bbg-white/\d+\b(?=[^\"'`]*\bbackdrop-blur)|backdrop-filter:\s*blur\(\s*(?:1[6-9]|[2-9]\d)px", where="any"),),
        message="Frosted glass ({match}) on a panel that holds no content behind it worth seeing.",
        why="Glass panels lower text contrast, depend on whatever happens to be behind them, and cost GPU time. They are a style, not a signal.",
        fix="Use a solid surface. Keep blur for an overlay that must show context underneath, like a sticky header over scrolling content.",
        bad='<div className="bg-white/10 backdrop-blur-xl">', good='<div className="bg-surface">',
        hits=('<div className="bg-white/10 backdrop-blur-xl" />', ("src/a.css", ".card { backdrop-filter: blur(24px); }\n")), clean=('<header className="backdrop-blur-sm" />',),
    ),
    Rule(
        id="ui-pulse-badge", title="Pulsing status that never changes", severity="medium", category="ui", research="ui-pulse-badge", languages=UI,
        patterns=(P(r"\banimate-(?:pulse|ping)\b|animation:\s*[^;]*\bpulse\b", where="any"),),
        message="A pulsing element ({match}). Pulses should mean 'something is happening right now'.",
        why="A pulsing dot or badge on a steady state (LIVE, ACTIVE, ONLINE) is fake telemetry. People stop trusting status marks that always move.",
        fix="Show a badge only for a state that is unusual or changing, and animate it only while a real process runs. Skeletons may pulse while content loads.",
        bad='<span className="h-2 w-2 rounded-full bg-green-500 animate-ping" /> LIVE', good="(no badge; show one only when disconnected)",
        hits=('<span className="animate-ping" />',), clean=('<span className="text-muted">Saved</span>',),
    ),
    Rule(
        id="ui-eyebrow", title="Mono eyebrow label", severity="low", category="ui", research="ui-eyebrow", languages=UI,
        patterns=(
            P(r"\bclass(?:Name)?=[\"'`{](?=[^\"'`]*\buppercase\b)(?=[^\"'`]*\btracking-(?:wide|wider|widest|\[))(?=[^\"'`]*\b(?:font-mono|text-xs|text-\[1[01]px\]))[^\"'`]*", where="any"),
            P(r">\s*(?:0[1-9]|//)\s*(?:[—–/]|//|—)\s*[A-Z][A-Z ]{2,}<", where="any", path=MARKUP),
        ),
        message="A tiny tracked uppercase label above a heading. The heading already says what the section is.",
        why="Mono eyebrows and numbered labels (`01 // OVERVIEW`) make containers look technical without telling the reader anything.",
        fix="Delete the eyebrow. If a section needs context, write one plain sentence under the heading.",
        bad='<p className="font-mono text-xs uppercase tracking-widest">01 — Overview</p>\n<h2>Overview</h2>', good="<h2>Overview</h2>",
        hits=('<p className="font-mono text-xs uppercase tracking-widest">x</p>', ("src/a.tsx", "<p>01 — OVERVIEW</p>\n")), clean=('<p className="text-sm text-muted">x</p>',),
    ),
    Rule(
        id="ui-hype-copy", title="Sales verbs in the interface", severity="medium", category="ui", research="ui-hype-copy", languages=UI,
        patterns=(P(r"(?:>|[\"'`]\s*)[^<>{}\"'`]*\b(?:Elevate|Supercharge|Unleash|Empower|Unlock|Revolutioni[sz]e|Next[- ]gen(?:eration)?|Effortless(?:ly)?|Seamless(?:ly)?|Cutting[- ]edge|Game[- ]chang(?:er|ing)|Skyrocket)\b", where="any", path=MARKUP),),
        message="Interface copy that sells instead of saying what happens ({match}).",
        why="'Supercharge your workflow' tells a person nothing about what the button does. Models write it when they don't know what a screen is for.",
        fix="Name the task in plain words: 'Assign bugs, track progress, ship updates.'",
        bad="<h1>Supercharge your team's velocity</h1>", good="<h1>Assign bugs and track progress</h1>",
        hits=(("src/page.tsx", "<h1>Supercharge your team</h1>\n"), ("src/page.tsx", 'const t = "Unlock Seamless workflows";\n')),
        clean=(("src/page.tsx", "<h1>Assign bugs and track progress</h1>\n"), ("src/page.tsx", "<p>Whole files unlock the whole-file view.</p>\n")),
    ),
    Rule(
        id="ui-not-just", title="It's not just X, it's Y", severity="low", category="ui", research="ui-hype-copy", languages=("ts", "text"),
        patterns=(P(r"\b(?:it'?s|this is|we'?re)\s+not\s+(?:just\s+)?an?\s+[\w-]+(?:\s[\w-]+)?\s*(?:[—–,;:-]|\.)\s*(?:it'?s|this is|we'?re)\b", where="any", flags=I),),
        message="The 'not just a X, it's a Y' formula. It builds up a claim instead of stating a fact.",
        why="This contrast pattern is one of the most recognizable tells of generated marketing copy, and it says nothing a reader can check.",
        fix="State what it does: 'A dashboard of open incidents, sorted by impact.'",
        bad="It's not just a dashboard, it's your command center.", good="Open incidents, sorted by impact.",
        hits=("const t = \"It's not just a dashboard — it's your command center\";",), clean=('const t = "Open incidents, sorted by impact";',),
    ),
    Rule(
        id="ui-stack-leak", title="Build details in user copy", severity="low", category="ui", research="ui-stack-leak", languages=UI,
        patterns=(P(r"(?:>|[\"'`])[^<>{}\"'`]*\b(?:built with (?:next\.?js|react|hugo|tailwind|astro|svelte)|powered by (?:ai|gpt|openai|claude|react|next\.?js)|100% client[- ]side|processed locally in your browser|written from (?:neovim|vim))\b", where="any", flags=I, path=MARKUP),),
        message="User-facing text about how the product was built ({match}).",
        why="The prompt or the stack leaks into the page: readers care about their task, not the framework or where the code was typed.",
        fix="Delete it, or say what it means for the reader ('Files never leave your computer') where that truly matters.",
        bad="<footer>Built with Next.js and Tailwind</footer>", good="<footer>© 2026 Acme</footer>",
        hits=(("src/footer.tsx", "<footer>Built with Next.js</footer>\n"),), clean=(("src/footer.tsx", "<footer>Contact</footer>\n"),),
    ),
    Rule(
        id="ui-tasteful-default", title="The tasteful-AI look", severity="low", category="ui", research="ui-tasteful-default", languages=UI,
        patterns=(P(r"\b(?:Fraunces|Playfair(?:\s+Display)?|Cormorant(?:\s+Garamond)?|Instrument\s+Serif)\b|#(?:fbf9f5|faf8f5|f5f1ea|f7f3ec)\b", where="any", flags=I),),
        message="`{match}` belongs to the over-corrected 'tasteful AI' kit: cream paper, editorial serif, clay accents.",
        why="Avoiding template purple has its own average: oatmeal backgrounds, Fraunces or Playfair, terracotta. It reads as generated just as fast.",
        fix="Choose type and color from the product's own medium and audience, not from the anti-template template.",
        bad="font-family: 'Fraunces', serif; background: #FBF9F5;", good="font-family: var(--font-ui); background: var(--bg);",
        hits=(("src/a.css", "h1 { font-family: 'Fraunces', serif; }\n"),), clean=(("src/a.css", "h1 { font-family: var(--font-display); }\n"),),
    ),
    Rule(
        id="ui-steady-badge", title="Badge for a normal state", severity="low", category="ui", research="ui-pulse-badge", languages=UI,
        patterns=(P(r">\s*(?:LIVE|SYNCED|ONLINE|SYSTEM READY|ALL SYSTEMS (?:GO|OPERATIONAL)|VERIFIED|ACTIVE)\s*<", where="any", path=MARKUP),),
        message="A badge for a state that is always true ({match}).",
        why="Badges should mark exceptions. A permanent ACTIVE or VERIFIED pill teaches people to ignore badges, including the one that matters.",
        fix="Remove it, and show a badge only when the state is unusual: Disconnected, Error, Syncing 3 items.",
        bad="<span className=\"badge\">ACTIVE</span>", good="(nothing while active; <span>Disconnected</span> when not)",
        hits=(("src/a.tsx", '<span className="pill">LIVE</span>\n'),), clean=(("src/a.tsx", '<span className="pill">Disconnected</span>\n'),),
    ),
]
