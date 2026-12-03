"""Subset Katagami Sans and Mono to Latin and code symbols as variable WOFF2 files for the site.

Run: python scripts/subset_fonts.py /path/to/Katagami
Needs fonttools and brotli (pip install fonttools brotli). The output is committed, so most people
never run this.
"""

import sys
from pathlib import Path

from fontTools import subset

UNICODES = (
    "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+2074,U+20AC,U+2122,"
    "U+2190-21FF,U+2212,U+2215,U+2200-22FF,U+2300-23FF,U+2500-257F,U+25A0-25FF,U+2713,U+2717"
)
FONTS = {
    "sans/KatagamiSans[wght].ttf": "KatagamiSans.woff2",
    "sans/KatagamiSans-Italic[wght].ttf": "KatagamiSans-Italic.woff2",
    "mono/KatagamiMono[wght].ttf": "KatagamiMono.woff2",
}


def main(root: str) -> None:
    out = Path(__file__).resolve().parent.parent / "src" / "redline" / "site" / "fonts"
    out.mkdir(parents=True, exist_ok=True)
    for src, name in FONTS.items():
        opts = subset.Options()
        opts.flavor = "woff2"
        opts.layout_features = ["*"]
        opts.name_IDs = ["*"]
        opts.notdef_outline = True
        font = subset.load_font(str(Path(root) / "fonts" / src), opts)
        sub = subset.Subsetter(opts)
        sub.populate(unicodes=subset.parse_unicodes(UNICODES))
        sub.subset(font)
        subset.save_font(font, str(out / name), opts)
        print(name, (out / name).stat().st_size // 1024, "KB")
    (out / "OFL.txt").write_bytes((Path(root) / "OFL.txt").read_bytes())


if __name__ == "__main__":
    main(sys.argv[1])
