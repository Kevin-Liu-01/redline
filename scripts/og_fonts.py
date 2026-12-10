"""Cut static Katagami instances for the social cards (app/**/opengraph-image.tsx).

The card renderer (Satori, behind next/og) reads TTF or OTF at fixed weights, not variable WOFF2, so this pins
Katagami Sans at 400 and 620 and Katagami Mono at 500, subsets them to Latin, and writes them to lib/og-fonts/.
The output is committed, so most people never run this.

    uvx --with fonttools python scripts/og_fonts.py /path/to/Katagami
"""

import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

UNICODES = "U+0020-007E,U+00A0-00FF,U+2010-2027,U+2190-2193,U+2212,U+00D7"
CUTS = [
    ("sans/KatagamiSans[wght].ttf", 400, "KatagamiSans-Regular.ttf"),
    ("sans/KatagamiSans[wght].ttf", 620, "KatagamiSans-Semibold.ttf"),
    ("mono/KatagamiMono[wght].ttf", 500, "KatagamiMono-Medium.ttf"),
]


def main(root: str) -> None:
    out = Path(__file__).resolve().parent.parent / "lib" / "og-fonts"
    out.mkdir(parents=True, exist_ok=True)
    for src, weight, name in CUTS:
        font = instancer.instantiateVariableFont(TTFont(Path(root) / "fonts" / src), {"wght": weight})
        opts = subset.Options()
        opts.layout_features = ["kern", "liga"]
        opts.name_IDs = ["*"]
        sub = subset.Subsetter(opts)
        sub.populate(unicodes=subset.parse_unicodes(UNICODES))
        sub.subset(font)
        font.save(out / name)
        print(f"wrote lib/og-fonts/{name} {(out / name).stat().st_size // 1024} KB")


if __name__ == "__main__":
    main(sys.argv[1])
