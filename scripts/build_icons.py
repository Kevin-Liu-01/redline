"""Build the icon sprite from Phosphor Icons (MIT, https://phosphoricons.com), regular weight.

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
    "Warning", "Info", "Lightbulb", "Robot", "MarkdownLogo", "GithubLogo", "Keyboard", "ArrowUp", "ArrowDown",
    "SidebarSimple", "Code", "Prohibit", "ArrowCounterClockwise", "Lightning", "ShieldWarning", "Bug", "TestTube",
    "TreeStructure", "Sparkle", "Broom", "Hourglass", "Atom", "BracketsCurly", "PuzzlePiece", "ArrowSquareOut",
    "Minus", "Plus", "DotsThreeVertical", "List", "Funnel", "ClockCounterClockwise",
]
LICENSE = "Phosphor Icons, MIT License, Copyright (c) 2020 Phosphor Icons. https://github.com/phosphor-icons/core"


def kebab(name: str) -> str:
    return re.sub(r"(?<!^)(?=[A-Z])", "-", name).lower()


def main(pkg: str) -> None:
    defs = Path(pkg) / "dist" / "defs"
    out = [f'<svg xmlns="http://www.w3.org/2000/svg"><!-- {LICENSE} -->']
    for name in ICONS:
        src = (defs / f"{name}.es.js").read_text()
        block = src.split('"regular"', 1)[1].split('"thin"', 1)[0]
        paths = re.findall(r'd: "([^"]+)"', block)
        assert paths, name
        body = "".join(f'<path d="{d}"/>' for d in paths)
        out.append(f'<symbol id="i-{kebab(name)}" viewBox="0 0 256 256">{body}</symbol>')
    out.append("</svg>")
    target = Path(__file__).resolve().parent.parent / "src" / "redline" / "site" / "icons.svg"
    target.write_text("\n".join(out) + "\n")
    print(target, target.stat().st_size // 1024, "KB,", len(ICONS), "icons")


if __name__ == "__main__":
    main(sys.argv[1])
