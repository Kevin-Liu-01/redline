"""Build the icon sprite from Phosphor Icons (MIT, https://phosphoricons.com): the bold outline over the duotone tint.

The tint is a second ink, like a two-colour print. It fills with `--icon-tint` (default: the icon's own colour at 22%),
which pages set where an icon should carry red. The GitHub mark is GitHub's own logo, not Phosphor's drawing.

Run: python scripts/build_icons.py /path/to/node_modules/@phosphor-icons/react
The output, src/redline/site/icons.svg, is committed. Each symbol id is the kebab-case icon name.
"""

import re
import sys
from pathlib import Path

ICONS = [
    "GitPullRequest", "Stack", "ListChecks", "FileCode", "FileText", "Folder", "FolderOpen", "CaretRight", "CaretDown",
    "CaretUp", "MagnifyingGlass", "ChatCircleText", "Eye", "EyeSlash", "Export", "Copy", "DownloadSimple", "Check",
    "CheckCircle", "Circle", "X", "Sun", "Moon", "Columns", "Rows", "ArrowsInLineVertical", "ArrowsOutLineVertical",
    "Warning", "Info", "Lightbulb", "Robot", "MarkdownLogo", "Keyboard", "ArrowUp", "ArrowDown",
    "SidebarSimple", "Code", "Prohibit", "ArrowCounterClockwise", "Lightning", "ShieldWarning", "Bug", "TestTube",
    "TreeStructure", "Sparkle", "Broom", "Hourglass", "Atom", "BracketsCurly", "PuzzlePiece", "ArrowSquareOut",
    "Minus", "Plus", "DotsThreeVertical", "List", "Funnel", "ClockCounterClockwise", "Palette",
    "PencilSimple", "GitCommit", "MagicWand", "FloppyDisk", "GearSix", "ArrowElbowDownLeft",
]
# GitHub's mark (the Invertocat), as published by GitHub and mirrored by Simple Icons (CC0).
GITHUB_MARK = ("M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61"
               "C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605"
               "-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405"
               " 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896"
               "-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12")
LICENSE = "Phosphor Icons, MIT License, Copyright (c) 2020 Phosphor Icons. https://github.com/phosphor-icons/core"


def kebab(name: str) -> str:
    return re.sub(r"(?<!^)(?=[A-Z])", "-", name).lower()


def main(pkg: str) -> None:
    defs = Path(pkg) / "dist" / "defs"
    out = [f'<svg xmlns="http://www.w3.org/2000/svg"><!-- {LICENSE} -->']
    tint_style = 'style="fill:var(--icon-tint,currentColor);opacity:var(--icon-tint-o,.22)"'
    for name in ICONS:
        src = (defs / f"{name}.es.js").read_text()
        bold = re.findall(r'd: "([^"]+)"', src.split('"bold"', 1)[1].split('"duotone"', 1)[0])
        tint = re.findall(r'd: "([^"]+)", opacity', src.split('"duotone"', 1)[1].split('"fill"', 1)[0])
        assert bold, name
        body = "".join(f'<path d="{d}" {tint_style}/>' for d in tint) + "".join(f'<path d="{d}"/>' for d in bold)
        out.append(f'<symbol id="i-{kebab(name)}" viewBox="0 0 256 256">{body}</symbol>')
    out.append(f'<symbol id="i-github" viewBox="-1 -1 26 26"><path d="{GITHUB_MARK}"/></symbol>')
    out.append("</svg>")
    target = Path(__file__).resolve().parent.parent / "src" / "redline" / "site" / "icons.svg"
    target.write_text("\n".join(out) + "\n")
    print(target, target.stat().st_size // 1024, "KB,", len(ICONS), "icons")


if __name__ == "__main__":
    main(sys.argv[1])
