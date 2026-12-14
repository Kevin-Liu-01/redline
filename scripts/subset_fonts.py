"""Subset Katagami Sans and Mono to Latin and code symbols as variable WOFF2 files for the site, and the faces a
reader can switch to in the viewer's Display menu.

Run: python scripts/subset_fonts.py /path/to/Katagami
     python scripts/subset_fonts.py --extra /path/to/sources   (a folder holding the EXTRA files and their *-OFL.txt)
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


# The switchable faces, all SIL OFL 1.1: Inter (rsms/inter), Geist and Geist Mono (vercel/geist-font), IBM Plex Mono
# (IBM/plex) and Paper Mono (paper-design/paper-mono). Each license sits beside its font in fonts/licenses/.
EXTRA = ["Inter.woff2", "Geist.woff2", "GeistMono.woff2", "IBMPlexMono.woff2", "IBMPlexMono-SemiBold.woff2", "PaperMono.woff2"]
OUT = Path(__file__).resolve().parent.parent / "src" / "redline" / "site" / "fonts"


def cut(src: Path, dest: Path) -> None:
    opts = subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = ["*"]
    opts.name_IDs = ["*"]
    opts.notdef_outline = True
    font = subset.load_font(str(src), opts)
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=subset.parse_unicodes(UNICODES))
    sub.subset(font)
    subset.save_font(font, str(dest), opts)
    print(dest.name, dest.stat().st_size // 1024, "KB")


def main(root: str) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for src, name in FONTS.items():
        cut(Path(root) / "fonts" / src, OUT / name)
    (OUT / "OFL.txt").write_bytes((Path(root) / "OFL.txt").read_bytes())


def extra(root: str) -> None:
    (OUT / "licenses").mkdir(parents=True, exist_ok=True)
    for name in EXTRA:
        cut(Path(root) / name, OUT / name)
    for lic in sorted(Path(root).glob("*-OFL.txt")):
        (OUT / "licenses" / lic.name).write_bytes(lic.read_bytes())


if __name__ == "__main__":
    if sys.argv[1] == "--extra":
        extra(sys.argv[2])
    else:
        main(sys.argv[1])
