"""Writes the viewer the Mac app loads: app.js, app.css with font files, and an index.html template with the icons inlined.

Usage: python3 scripts/viewer.py <out dir>. The app fills in {{title}} and /*MANIFEST*/null, then streams changes in.
"""

import json
import shutil
import sys
from pathlib import Path

SITE = Path(__file__).resolve().parents[2] / "src" / "redline" / "site"
out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
(out / "fonts").mkdir(exist_ok=True)

FONTS = json.loads((SITE / "fonts" / "fonts.json").read_text())


def faces(group: str) -> str:
    return "\n".join(f'@font-face {{ font-family: "{fam}"; src: url("fonts/{name}") format("woff2"); font-weight: {weight}; font-style: {style}; font-display: block; }}'
                     for fam, name, style, weight in FONTS[group])


css = faces("core")
# The faces a reader can pick in Display; the viewer loads this file only on a pick.
(out / "fonts.css").write_text(faces("extra"))
for _, name, _, _ in FONTS["core"] + FONTS["extra"]:
    shutil.copy(SITE / "fonts" / name, out / "fonts" / name)
shutil.copy(SITE / "fonts" / "OFL.txt", out / "fonts" / "OFL.txt")
shutil.copytree(SITE / "fonts" / "licenses", out / "fonts" / "licenses", dirs_exist_ok=True)
loader = (SITE / "loader.css").read_text()
(out / "app.css").write_text((SITE / "app.css").read_text().replace("/*FONTS*/", css).replace("/*LOADER*/", loader))
# The app's own pages (starting up, errors) show the same loader.
(out / "loader.css").write_text(loader)
shutil.copy(SITE / "app.js", out / "app.js")

sprite = (SITE / "icons.svg").read_text().replace("<svg ", '<svg style="display:none" aria-hidden="true" ', 1)
page = (SITE / "index.html").read_text().replace("<!--ICONS-->", sprite)
assert "/*MANIFEST*/null" in page and "{{title}}" in page
(out / "index.html").write_text(page)
