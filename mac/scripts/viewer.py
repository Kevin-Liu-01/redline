"""Writes the viewer the Mac app loads: app.js, app.css with font files, and an index.html template with the icons inlined.

Usage: python3 scripts/viewer.py <out dir>. The app fills in {{title}} and /*MANIFEST*/null, then streams changes in.
"""

import shutil
import sys
from pathlib import Path

SITE = Path(__file__).resolve().parents[2] / "src" / "redline" / "site"
out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
(out / "fonts").mkdir(exist_ok=True)

faces = [("Katagami Sans", "KatagamiSans.woff2", "normal"), ("Katagami Sans", "KatagamiSans-Italic.woff2", "italic"), ("Katagami Mono", "KatagamiMono.woff2", "normal"), ("Redline Display", "RedlineDisplay.woff2", "normal")]
css = "\n".join(f'@font-face {{ font-family: "{fam}"; src: url("fonts/{name}") format("woff2"); font-weight: 100 900; font-style: {style}; font-display: block; }}'
                for fam, name, style in faces)
for _, name, _ in faces:
    shutil.copy(SITE / "fonts" / name, out / "fonts" / name)
shutil.copy(SITE / "fonts" / "OFL.txt", out / "fonts" / "OFL.txt")
loader = (SITE / "loader.css").read_text()
(out / "app.css").write_text((SITE / "app.css").read_text().replace("/*FONTS*/", css).replace("/*LOADER*/", loader))
# The app's own pages (starting up, errors) show the same loader.
(out / "loader.css").write_text(loader)
shutil.copy(SITE / "app.js", out / "app.js")

sprite = (SITE / "icons.svg").read_text().replace("<svg ", '<svg style="display:none" aria-hidden="true" ', 1)
page = (SITE / "index.html").read_text().replace("<!--ICONS-->", sprite)
assert "/*MANIFEST*/null" in page and "{{title}}" in page
(out / "index.html").write_text(page)
