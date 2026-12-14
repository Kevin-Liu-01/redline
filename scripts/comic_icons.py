"""Draws redline's comic icons and writes them into the viewer's sprite (src/redline/site/icons.svg).

Each icon is printed like a comic panel: paper and red fills, a black ink outline, and a black print shadow set off
down and to the right. Colours come from CSS variables so a page can retint them:
--ci-k (ink), --ci-r (red), --ci-p (paper) and --ci-sh (the shadow).

    .venv/bin/python scripts/comic_icons.py
"""

from __future__ import annotations

import re
from pathlib import Path

SPRITE = Path(__file__).resolve().parent.parent / "src" / "redline" / "site" / "icons.svg"
START, END = "<!-- comic:start -->", "<!-- comic:end -->"

K, R, P, SH = "var(--ci-k,#161514)", "var(--ci-r,#e3381f)", "var(--ci-p,#fbfaf6)", "var(--ci-sh,#161514)"
W = 1.9  # outline width on the 32-unit grid
OFF = 1.6  # how far the print shadow sits down and right

# A part is (role, element). Roles: P and R are filled shapes with an ink outline that also cast the shadow;
# p and r are the same without a shadow; K is solid ink; k, kr and kp are open strokes in ink, red and paper.
ICONS: dict[str, list[tuple[str, str]]] = {
    # Rule categories
    "slop": [
        ("P", '<path d="M5 6h21a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H14l-7 5.5V22H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/>'),
        ("r", '<path d="M15.5 8.6l1.7 3.9 3.9 1.7-3.9 1.7-1.7 3.9-1.7-3.9-3.9-1.7 3.9-1.7z"/>'),
        ("K", '<circle cx="22.5" cy="10.5" r="1.3"/>'),
    ],
    "errors": [
        ("R", '<path d="M16 3.5l13 23.5H3z"/>'),
        ("p", '<path d="M14.4 11h3.2l-.6 8.4h-2z"/>'),
        ("p", '<circle cx="16" cy="23" r="1.8"/>'),
        ("k", '<path d="M23.5 15.5l-2.2 2.4 1.8 1.4-2 2.6" stroke-width="1.4"/>'),
    ],
    "types": [
        ("k", '<path d="M7 4.5c-2.5 0-2.5 1.5-2.5 3.5v4.5c0 2-1 3.5-2.5 3.5 1.5 0 2.5 1.5 2.5 3.5V24c0 2 0 3.5 2.5 3.5" stroke-width="2.4"/>'),
        ("k", '<path d="M25 4.5c2.5 0 2.5 1.5 2.5 3.5v4.5c0 2 1 3.5 2.5 3.5-1.5 0-2.5 1.5-2.5 3.5V24c0 2 0 3.5-2.5 3.5" stroke-width="2.4"/>'),
        ("R", '<rect x="9" y="8.5" width="14" height="15" rx="1"/>'),
        ("p", '<path d="M12 11.5h8v3h-2.5v6.5h-3v-6.5H12z" stroke-width="1.2"/>'),
    ],
    "tests": [
        ("P", '<path d="M13 4h6v8.5l7.8 13a2 2 0 0 1-1.7 3H6.9a2 2 0 0 1-1.7-3L13 12.5z"/>'),
        ("r", '<path d="M9.3 19.5h13.4l4.1 6a2 2 0 0 1-1.7 3H6.9a2 2 0 0 1-1.7-3z"/>'),
        ("k", '<path d="M11 4h10" stroke-width="2.4"/>'),
        ("p", '<circle cx="14" cy="23.5" r="1.4" stroke-width="1.1"/>'),
        ("p", '<circle cx="18.5" cy="25.5" r="1" stroke-width="1.1"/>'),
    ],
    "perf": [
        ("k", '<path d="M2.5 11h5M1.5 15.5h4M3 20h4" stroke-width="2"/>'),
        ("R", '<path d="M19 2.5L7.5 17.5h7.5l-2.5 12L25.5 13H18l3-10.5z"/>'),
    ],
    "security": [
        ("R", '<path d="M16 3l11 4v8.5c0 7-5 11.5-11 13.5C10 27 5 22.5 5 15.5V7z"/>'),
        ("p", '<path d="M16 9.5a3.5 3.5 0 0 1 2 6.4l1 5.6h-6l1-5.6a3.5 3.5 0 0 1 2-6.4z"/>'),
    ],
    "design": [
        ("P", '<path d="M4.5 27.5v-23l23 23z"/>'),
        ("r", '<path d="M9 23V15.3l7.7 7.7z"/>'),
        ("k", '<path d="M4.5 9.5h3.5M4.5 14h2.2M4.5 18.5h3.5M9.5 27.5V24M14 27.5v-2.2M18.5 27.5V24" stroke-width="1.5"/>'),
    ],
    "async": [
        ("P", '<path d="M9.5 4.5h13c0 6.5-4.6 8.4-4.6 11.5s4.6 5 4.6 11.5h-13c0-6.5 4.6-8.4 4.6-11.5S9.5 11 9.5 4.5z"/>'),
        ("r", '<path d="M11.8 8.5h8.4c-.8 2.6-3 3.9-4.2 5.4-1.2-1.5-3.4-2.8-4.2-5.4z" stroke-width="1.2"/>'),
        ("r", '<path d="M11.2 26.5c.4-3 2.8-4.8 4.8-5.9 2 1.1 4.4 2.9 4.8 5.9z" stroke-width="1.2"/>'),
        ("k", '<path d="M7 4.5h18M7 27.5h18" stroke-width="2.6"/>'),
    ],
    "react": [
        ("k", '<ellipse cx="16" cy="16" rx="12.5" ry="4.8" stroke-width="2"/>'),
        ("k", '<ellipse cx="16" cy="16" rx="12.5" ry="4.8" transform="rotate(60 16 16)" stroke-width="2"/>'),
        ("k", '<ellipse cx="16" cy="16" rx="12.5" ry="4.8" transform="rotate(-60 16 16)" stroke-width="2"/>'),
        ("R", '<circle cx="16" cy="16" r="3.4"/>'),
    ],
    "ui": [
        ("P", '<rect x="3" y="5" width="25" height="21" rx="1.5"/>'),
        ("r", '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h22A1.5 1.5 0 0 1 28 6.5V10H3z"/>'),
        ("p", '<circle cx="6.5" cy="7.6" r="1" stroke-width="1"/>'),
        ("p", '<circle cx="10" cy="7.6" r="1" stroke-width="1"/>'),
        ("k", '<path d="M7 15h8M7 19h5" stroke-width="1.6"/>'),
        ("K", '<path d="M18 14l11 4.6-4.8 1.6-1.6 4.8z" stroke="var(--ci-p,#fbfaf6)" stroke-width="1.2" stroke-linejoin="round"/>'),
    ],
    "hygiene": [
        ("k", '<path d="M27 3.5L17.5 15" stroke-width="3"/>'),
        ("R", '<path d="M13.5 12.5l7 6.5-4.2 9.5c-3.6-1.2-9.6-7-10.6-10.6z"/>'),
        ("k", '<path d="M13 13.5l6.8 6.4" stroke-width="2.6"/>'),
        ("k", '<path d="M10.5 21.5l4 3.8M8.5 18.8l3 2.8" stroke-width="1.3"/>'),
        ("k", '<path d="M3 28h4M2 24.5h2.5" stroke-width="1.6"/>'),
    ],
    "custom": [
        ("R", '<path d="M5 9.5h6a3.2 3.2 0 1 1 6.4 0h6v6a3.2 3.2 0 1 1 0 6.4v6H5v-6a3.2 3.2 0 1 0 0-6.4z"/>'),
        ("kp", '<path d="M9 24.5l7-7" stroke-width="1.6"/>'),
    ],
    # Site and intake
    "rules": [
        ("P", '<rect x="5.5" y="5" width="21" height="24" rx="1.5"/>'),
        ("K", '<path d="M11.5 3h9v5.5h-9z"/>'),
        ("kr", '<path d="M9.5 14.5l2 2 3.5-3.5M9.5 22l2 2 3.5-3.5" stroke-width="2.2"/>'),
        ("k", '<path d="M18 15h5.5M18 22.5h5.5" stroke-width="2"/>'),
    ],
    "cli": [
        ("K", '<rect x="3" y="5.5" width="26" height="21" rx="1.5"/>'),
        ("kr", '<path d="M8 12.5l4.5 3.5L8 19.5" stroke-width="2.6"/>'),
        ("kp", '<path d="M15.5 20.5h8" stroke-width="2.6"/>'),
    ],
    "api": [
        ("k", '<path d="M12.5 3.5v7M19.5 3.5v7" stroke-width="2.8"/>'),
        ("R", '<path d="M8.5 10.5h15v5.5a7.5 7.5 0 0 1-15 0z"/>'),
        ("k", '<path d="M16 23.5v5.5" stroke-width="2.8"/>'),
        ("kp", '<path d="M12.5 14.5h7" stroke-width="1.5"/>'),
    ],
    "agents": [
        ("k", '<path d="M16 9V5.5" stroke-width="2"/>'),
        ("r", '<circle cx="16" cy="4" r="2"/>'),
        ("K", '<path d="M3 14h3v7H3zM26 14h3v7h-3z"/>'),
        ("P", '<rect x="6" y="9" width="20" height="17" rx="2.5"/>'),
        ("r", '<circle cx="12" cy="16" r="2.4"/>'),
        ("r", '<circle cx="20" cy="16" r="2.4"/>'),
        ("k", '<path d="M12 21.5h8" stroke-width="2"/>'),
    ],
    "fork": [
        ("k", '<path d="M9.5 10v12M22.5 12c0 6-13 4-13 10" stroke-width="2.6"/>'),
        ("P", '<circle cx="9.5" cy="7" r="3.2"/>'),
        ("P", '<circle cx="9.5" cy="25" r="3.2"/>'),
        ("R", '<circle cx="22.5" cy="9" r="3.2"/>'),
    ],
    "download": [
        ("P", '<path d="M3.5 18.5h7l2 3h7l2-3h7v8.5a1.5 1.5 0 0 1-1.5 1.5h-22A1.5 1.5 0 0 1 3.5 27z"/>'),
        ("R", '<path d="M13 2.5h6v8h5l-8 8.5-8-8.5h5z"/>'),
    ],
    "mac": [
        ("P", '<rect x="5" y="5" width="22" height="15.5" rx="1.5"/>'),
        ("K", '<path d="M7.6 7.6h16.8v10.3H7.6z"/>'),
        ("kp", '<path d="M11.6 16.4v-3.1a2.4 2.4 0 0 1 2.4-2.4h1.6" stroke-width="2.1"/>'),
        ("r", '<path d="M15.6 9.7h6.6v2.4h-6.6z" stroke-width=".01"/>'),
        ("P", '<path d="M1.8 21.5h28.4l-2.6 5h-23.2z"/>'),
        ("k", '<path d="M13 24h6" stroke-width="1.6"/>'),
    ],
    "files": [
        ("P", '<path d="M7 3h12l7 7v19H7z"/>'),
        ("k", '<path d="M19 3v7h7" stroke-width="1.9"/>'),
        ("kr", '<path d="M12.5 16.5l-2.5 2.5 2.5 2.5M20.5 16.5l2.5 2.5-2.5 2.5" stroke-width="2.2"/>'),
        ("k", '<path d="M17.5 15.5l-2 7" stroke-width="1.8"/>'),
    ],
    "eye": [
        ("P", '<path d="M2 16c4-7 9-10.5 14-10.5S26 9 30 16c-4 7-9 10.5-14 10.5S6 23 2 16z"/>'),
        ("r", '<circle cx="16" cy="16" r="5.6"/>'),
        ("K", '<circle cx="16" cy="16" r="2.5"/>'),
        ("p", '<circle cx="18.2" cy="13.8" r="1.1" stroke-width=".01"/>'),
    ],
    "key": [
        ("P", '<path d="M15 13.5h14v5h-2.5v3.5h-3.5v-3.5h-2v3.5h-3.5v-3.5H15z"/>'),
        ("R", '<circle cx="10" cy="16" r="7"/>'),
        ("p", '<circle cx="8.5" cy="16" r="2.2"/>'),
    ],
    # Docs sections
    "link": [
        ("k", '<rect x="2.8" y="11.5" width="15" height="9" rx="4.5" transform="rotate(-35 10.3 16)" stroke-width="3.2"/>'),
        ("kr", '<rect x="14.2" y="11.5" width="15" height="9" rx="4.5" transform="rotate(-35 21.7 16)" stroke-width="3.2"/>'),
    ],
    "keys": [
        ("P", '<rect x="3" y="5" width="12" height="12" rx="2"/>'),
        ("R", '<rect x="17" y="5" width="12" height="12" rx="2"/>'),
        ("P", '<rect x="5" y="20" width="22" height="7.5" rx="2"/>'),
        ("k", '<path d="M10.2 8.5v5.6a1.8 1.8 0 0 1-3 1.2" stroke-width="1.9"/>'),
        ("kp", '<path d="M21 8v6.6M25.2 8.8l-4.1 2.9 4.1 2.9" stroke-width="1.9"/>'),
    ],
    "config": [
        ("k", '<path d="M3.5 8.5h25M3.5 16h25M3.5 23.5h25" stroke-width="2.4"/>'),
        ("R", '<rect x="18" y="4.5" width="5.5" height="8" rx="1.2"/>'),
        ("P", '<rect x="7.5" y="12" width="5.5" height="8" rx="1.2"/>'),
        ("P", '<rect x="16" y="19.5" width="5.5" height="8" rx="1.2"/>'),
    ],
    "lock": [
        ("k", '<path d="M10.5 14.5V10a5.5 5.5 0 0 1 11 0v4.5" stroke-width="3"/>'),
        ("R", '<rect x="5.5" y="14" width="21" height="15" rx="2"/>'),
        ("p", '<path d="M16 18.3a2.1 2.1 0 0 1 1.2 3.8l.7 3.4h-3.8l.7-3.4a2.1 2.1 0 0 1 1.2-3.8z" stroke-width="1"/>'),
    ],
}


def style(role: str, shadow: bool = False) -> str:
    if shadow:
        return f'style="fill:{SH};stroke:{SH}" stroke-width="{W}" stroke-linejoin="round"'
    fill = {"P": P, "p": P, "R": R, "r": R, "K": K}.get(role, "none")
    stroke = {"k": K, "kr": R, "kp": P}.get(role, K if role in "PpRr" else None)
    out = f'style="fill:{fill}' + (f';stroke:{stroke}"' if stroke else '"')
    if role in "PpRrkkrkp" and stroke:
        out += " stroke-linejoin=\"round\" stroke-linecap=\"round\""
    return out


def element(role: str, el: str, shadow: bool = False) -> str:
    if shadow:
        el = re.sub(r' stroke-width="[^"]*"', "", el)
    attrs = style(role, shadow)
    if not shadow and role in "PpRr" and "stroke-width" not in el:
        attrs += f' stroke-width="{W}"'
    return re.sub(r"^<(\w+)", lambda m: f"<{m.group(1)} {attrs}", el)


def symbol(name: str, parts: list[tuple[str, str]]) -> str:
    # The print shadow: every outlined shape (and solid ink box) again in shadow ink, set off down and right, under all parts.
    shadows = "".join(element(role, el, shadow=True) for role, el in parts if role in ("P", "R") or (role == "K" and el.startswith("<rect")))
    body = "".join(element(role, el) for role, el in parts)
    return f'<symbol id="i-c-{name}" viewBox="0 0 32 32"><g transform="translate({OFF} {OFF})">{shadows}</g>{body}</symbol>'


def main() -> None:
    sprite = SPRITE.read_text()
    block = "\n".join([START, *(symbol(n, p) for n, p in ICONS.items()), END])
    if START in sprite:
        sprite = sprite[: sprite.index(START)] + block + sprite[sprite.index(END) + len(END):]
    else:
        sprite = sprite.replace("</svg>", block + "\n</svg>")
    SPRITE.write_text(sprite)
    print(f"wrote {len(ICONS)} comic icons into {SPRITE.relative_to(SPRITE.parents[3])}")


if __name__ == "__main__":
    main()
