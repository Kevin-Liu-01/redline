"""Build Redline Display, the drawn face the wordmark is set in, and the wordmark itself.

Every glyph is cut from the wordmark's parts on a grid unit of 30 font units: strokes 4 wide, circular bowls on an
x-height of 17, caps and ascenders at 24, descenders at -7, ascender tops cut on a slant, and stroke ends cut flat.
Writes the web font, a TTF for the social cards, and rewrites the wordmark in the three places that embed it.

    uvx --with fonttools --with skia-pathops --with brotli python scripts/display_font.py
"""

from __future__ import annotations

import math
import re
from pathlib import Path

import pathops
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.misc.timeTools import timestampFromString
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
U = 30  # font units per grid unit
S, H = 4.0, 2.0  # stroke, half stroke
X, CAP, DESC = 17.0, 24.0, -7.0
R = (X - S) / 2  # bowl centerline radius
CY = X / 2  # bowl center
SB = 1.1  # side bearing
SLANT = 2.2  # drop across an ascender's cut top
K = 0.5522847498

Op = pathops.PathOp


# ---------------------------------------------------------------- primitives (grid units, y up)

def poly(*pts) -> pathops.Path:
    p = pathops.Path()
    p.moveTo(*pts[0])
    for q in pts[1:]:
        p.lineTo(*q)
    p.close()
    return p


def rect(x0, y0, x1, y1) -> pathops.Path:
    return poly((x0, y0), (x1, y0), (x1, y1), (x0, y1))


def _arc(p: pathops.Path, cx, cy, r, a0, a1):
    """Append cubic segments along a circle from angle a0 to a1 (degrees), pen already at the a0 point."""
    n = max(1, math.ceil(abs(a1 - a0) / 90))
    step = math.radians(a1 - a0) / n
    t = 4 / 3 * math.tan(step / 4)
    a = math.radians(a0)
    for _ in range(n):
        b = a + step
        x0, y0 = cx + r * math.cos(a), cy + r * math.sin(a)
        x3, y3 = cx + r * math.cos(b), cy + r * math.sin(b)
        p.cubicTo(x0 - t * r * math.sin(a), y0 + t * r * math.cos(a), x3 + t * r * math.sin(b), y3 - t * r * math.cos(b), x3, y3)
        a = b


def disc(cx, cy, r) -> pathops.Path:
    p = pathops.Path()
    p.moveTo(cx + r, cy)
    _arc(p, cx, cy, r, 0, 360)
    p.close()
    return p


def ring(cx, cy, r=R) -> pathops.Path:
    return pathops.op(disc(cx, cy, r + H), disc(cx, cy, r - H), Op.DIFFERENCE)


def sector(cx, cy, r, a0, a1) -> pathops.Path:
    """A stroke of centerline radius r from angle a0 counterclockwise to a1, ends cut along the radius."""
    p = pathops.Path()
    p.moveTo(cx + (r + H) * math.cos(math.radians(a0)), cy + (r + H) * math.sin(math.radians(a0)))
    _arc(p, cx, cy, r + H, a0, a1)
    p.lineTo(cx + (r - H) * math.cos(math.radians(a1)), cy + (r - H) * math.sin(math.radians(a1)))
    _arc(p, cx, cy, r - H, a1, a0)
    p.close()
    return p


def stem(x0, y0, y1, cut=False) -> pathops.Path:
    """A vertical stroke from x0; a cut top drops to the left like the wordmark's d and l."""
    return poly((x0, y0), (x0 + S, y0), (x0 + S, y1), (x0, y1 - SLANT)) if cut else rect(x0, y0, x0 + S, y1)


def diag(x0, y0, x1, y1) -> pathops.Path:
    """A straight stroke between two centerline points, ends cut level, S thick across the stroke."""
    w = S * math.hypot(x1 - x0, y1 - y0) / abs(y1 - y0) / 2
    return poly((x0 - w, y0), (x0 + w, y0), (x1 + w, y1), (x1 - w, y1))


def _offset(p, q, d, inside):
    """The line p-q moved d toward the point inside."""
    nx, ny = q[1] - p[1], p[0] - q[0]
    ln = math.hypot(nx, ny)
    nx, ny = nx / ln, ny / ln
    if (inside[0] - p[0]) * nx + (inside[1] - p[1]) * ny < 0:
        nx, ny = -nx, -ny
    return (p[0] + nx * d, p[1] + ny * d), (q[0] + nx * d, q[1] + ny * d)


def _meet(a, b):
    (x1, y1), (x2, y2) = a
    (x3, y3), (x4, y4) = b
    den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4)
    t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den
    return x1 + t * (x2 - x1), y1 + t * (y2 - y1)


def _at_y(line, y):
    (x1, y1), (x2, y2) = line
    return x1 + (y - y1) * (x2 - x1) / (y2 - y1), y


def chevron(left, apex, right) -> pathops.Path:
    """A pointed V (or upside-down V) whose outer edges run from left and right to apex, S thick."""
    mid = ((left[0] + right[0]) / 2, (left[1] + right[1]) / 2)
    inside = ((mid[0] * 2 + apex[0]) / 3, (mid[1] * 2 + apex[1]) / 3)
    la, ra = _offset(left, apex, S, inside), _offset(right, apex, S, inside)
    tip = _meet(la, ra)
    ext = 1 if left[1] > apex[1] else -1
    outer = poly(left, apex, right)
    inner = poly(_at_y(la, left[1] + ext), tip, _at_y(ra, right[1] + ext))
    return pathops.op(outer, inner, Op.DIFFERENCE)


def U_(*paths) -> pathops.Path:
    out = paths[0]
    for p in paths[1:]:
        out = pathops.op(out, p, Op.UNION)
    return out


def cut(shape, region) -> pathops.Path:
    return pathops.op(shape, region, Op.DIFFERENCE)


def keep(shape, region) -> pathops.Path:
    return pathops.op(shape, region, Op.INTERSECTION)


BIG = 99
NINE_TURN = -33  # where the 9's leg leaves its bowl, in degrees
TWO_TURN = -54.8  # where the 2's diagonal leaves its bowl, so its inner edge lands on the base bar's corner


# ---------------------------------------------------------------- glyphs: (shape, ink width); ink starts at x=0

def bowl(x0=0.0, cy=CY, r=R):
    return ring(x0 + H + r, cy, r)


def e_shape(x0=0.0):
    cx = x0 + H + R
    bar_c, bar = CY - 0.4, 2.6
    body = cut(ring(cx, CY), rect(cx, bar_c - bar / 2 - 1.9, cx + BIG, bar_c))
    return U_(body, keep(rect(cx - R, bar_c - bar / 2, cx + BIG, bar_c + bar / 2), disc(cx, CY, R + H)))


def c_shape(cx, cy, r, gap):
    return cut(ring(cx, cy, r), rect(cx, cy - gap, cx + BIG, cy + gap))


def n_shape(x0, r=R, top=X):
    cy = top - H - r
    return U_(sector(x0 + H + r, cy, r, 0, 180), rect(x0, 0, x0 + S, cy), rect(x0 + 2 * r, 0, x0 + 2 * r + S, cy))


def s_shape(w, top, mid):
    r1, r2 = (top - H - mid) / 2, (mid - H) / 2
    c1, c2 = H + r1, w - H - r2
    return U_(
        sector(c1, mid + r1, r1, 90, 270), sector(c2, H + r2, r2, -90, 90),
        rect(c1, top - S, w - 0.6, top), rect(c1, mid - H, c2, mid + H), rect(0.6, 0, c2, S),
    )


def lower():
    g = {}
    g["a"] = U_(bowl(), rect(13, 0, 17, X)), 17
    g["b"] = U_(bowl(), stem(0, 0, CAP, True)), 17
    g["c"] = c_shape(H + R, CY, R, 3.2), 16.4
    g["d"] = U_(bowl(), stem(13, 0, CAP, True)), 17
    g["e"] = e_shape(), 17
    fx = 2.5
    g["f"] = U_(rect(fx, 0, fx + S, CAP - H - 4.5), sector(fx + H + 4.5, CAP - H - 4.5, 4.5, 90, 180),
                rect(fx + H + 4.5, CAP - S, fx + H + 4.5 + 2.6, CAP), rect(0, X - S, fx + S + 3.6, X)), fx + H + 4.5 + 2.6
    hook = cut(sector(15 - 5, 0, 5, 180, 360), rect(-BIG, -1.4, 10, BIG))
    g["g"] = U_(bowl(), rect(13, 0, 17, X), hook), 17
    g["h"] = U_(stem(0, 0, CAP, True), n_shape(0)), 17
    g["i"] = U_(rect(0, 0, S, X), rect(0, X + 2.4, S, X + 2.4 + S)), S
    jx = 3.5
    g["j"] = U_(rect(jx, -1.5, jx + S, X), sector(jx + H - 3.5, -1.5, 3.5, 180, 360), rect(jx, X + 2.4, jx + S, X + 2.4 + S)), jx + S
    g["k"] = keep(U_(stem(0, 0, CAP, True), diag(3.2, 5, 12.6, X), diag(7.4, 9.2, 13.9, 0)), rect(-1, 0, BIG, CAP)), 16.4
    g["l"] = stem(0, 0, CAP, True), S
    g["m"] = U_(n_shape(0, 5), n_shape(10, 5)), 24
    g["n"] = n_shape(0), 17
    g["o"] = bowl(), 17
    g["p"] = U_(bowl(), rect(0, DESC, S, X)), 17
    g["q"] = U_(bowl(), rect(13, DESC, 17, X)), 17
    g["r"] = U_(rect(0, 0, S, CY), sector(H + R, CY, R, 90, 180), rect(H + R, X - S, H + R + 3.1, X)), H + R + 3.1
    g["s"] = s_shape(13.6, X, 8.7), 13.6
    g["t"] = U_(stem(2.6, 0, 22, True), rect(0, X - S, 11, X)), 11
    g["u"] = U_(sector(H + R, CY, R, 180, 360), rect(0, CY, S, X), rect(13, 0, 17, X)), 17
    g["v"] = chevron((0, X), (8, 0), (16, X)), 16
    g["w"] = U_(chevron((0, X), (6.6, 0), (13.2, X)), chevron((11.4, X), (18, 0), (24.6, X))), 24.6
    g["x"] = keep(U_(diag(2.4, 0, 13.6, X), diag(2.4, X, 13.6, 0)), rect(-1, 0, BIG, X)), 16
    vy = chevron((0, X), (8, 0), (16, X))
    tx, tw = 16 - 8 * (X - DESC) / X, S * math.hypot(8, X) / X
    tail = poly((16, X), (tx, DESC), (tx - tw, DESC), (16 - tw, X))
    g["y"] = cut(U_(vy, tail), rect(-BIG, X, BIG, BIG)), 16
    g["z"] = U_(rect(0, X - S, 13.4, X), rect(0, 0, 14, S), poly((13.4 - 5.6, X - S), (13.4, X - S), (5.6, S), (0, S))), 14
    return g


def upper():
    g = {}
    rc, oc = (CAP - S) / 2, CAP / 2
    g["A"] = U_(chevron((0, 0), (10, CAP), (20, 0)), keep(rect(0, 6, 20, 10), poly((0, 0), (10, CAP), (20, 0)))), 20
    b1, b2, mb = 4.75, 5.25, 12.5
    g["B"] = U_(stem(0, 0, CAP), rect(H, CAP - S, 7.6, CAP), sector(7.6, CAP - H - b1, b1, -90, 90),
                rect(H, mb - H, 8.6, mb + H), sector(8.6, H + b2, b2, -90, 90), rect(H, 0, 8.6, S)), 8.6 + b2 + H
    g["C"] = c_shape(oc, oc, rc, 4.6), oc + math.sqrt((rc + H) ** 2 - 4.6 ** 2)
    g["D"] = U_(stem(0, 0, CAP), rect(H, CAP - S, 6, CAP), rect(H, 0, 6, S), sector(6, oc, rc, -90, 90)), 6 + rc + H
    g["E"] = U_(stem(0, 0, CAP), rect(0, CAP - S, 14, CAP), rect(0, 10, 12.6, 14), rect(0, 0, 14, S)), 14
    g["F"] = U_(stem(0, 0, CAP), rect(0, CAP - S, 14, CAP), rect(0, 10, 12.6, 14)), 14
    gg = cut(ring(oc, oc, rc), rect(oc, 14, BIG, oc + 4.8))
    g["G"] = U_(gg, keep(rect(13, 10, BIG, 14), disc(oc, oc, rc + H))), CAP
    g["H"] = U_(stem(0, 0, CAP), stem(14, 0, CAP), rect(H, 10, 16, 14)), 18
    g["I"] = stem(0, 0, CAP), S
    g["J"] = U_(rect(10, 7, 14, CAP), sector(7, 7, 5, 180, 360)), 14
    g["K"] = keep(U_(stem(0, 0, CAP), diag(3.4, 7.6, 14.4, CAP), diag(8.2, 12, 15.4, 0)), rect(-1, 0, BIG, CAP)), 17.8
    g["L"] = U_(stem(0, 0, CAP), rect(0, 0, 13, S)), 13
    g["M"] = U_(stem(0, 0, CAP), stem(22, 0, CAP), keep(chevron((0, CAP), (13, 2), (26, CAP)), rect(0, 0, 26, CAP))), 26
    nw = S * math.hypot(16, CAP) / CAP
    g["N"] = U_(stem(0, 0, CAP), stem(16, 0, CAP), poly((0, CAP), (nw, CAP), (20, 0), (20 - nw, 0))), 20
    g["O"] = ring(oc, oc, rc), CAP
    pr = 5.5
    g["P"] = U_(stem(0, 0, CAP), rect(H, CAP - S, 8, CAP), sector(8, CAP - H - pr, pr, -90, 90), rect(H, 9, 8, 13)), 8 + pr + H
    g["Q"] = U_(ring(oc, oc, rc), diag(15, 7.2, 21.6, -2.4)), CAP
    g["R"] = U_(g["P"][0], keep(diag(8.6, 11, 14.6, 0), rect(-1, 0, BIG, 11))), 16.8
    g["S"] = s_shape(16, CAP, 12.6), 16
    g["T"] = U_(rect(0, CAP - S, 16, CAP), stem(6, 0, CAP)), 16
    g["U"] = U_(sector(9, 9, 7, 180, 360), rect(0, 9, S, CAP), rect(14, 9, 18, CAP)), 18
    g["V"] = chevron((0, CAP), (10, 0), (20, CAP)), 20
    g["W"] = U_(chevron((0, CAP), (7.4, 0), (14.8, CAP)), chevron((13.2, CAP), (20.6, 0), (28, CAP))), 28
    g["X"] = keep(U_(diag(2.6, 0, 16.4, CAP), diag(2.6, CAP, 16.4, 0)), rect(-1, 0, BIG, CAP)), 19
    g["Y"] = U_(keep(chevron((0, CAP), (10, 8), (20, CAP)), rect(-1, 11, BIG, CAP)), stem(8, 0, 12)), 20
    zw = 4.9
    g["Z"] = U_(rect(0.4, CAP - S, 16.6, CAP), rect(0, 0, 17, S), poly((16.6 - zw, CAP - S), (16.6, CAP - S), (zw, S), (0, S))), 17
    return g


def run_off(cx, cy, r, a, floor=0.0, left=-BIG) -> pathops.Path:
    """A bowl's stroke carried on as a straight line from angle a, clockwise, edges tangent to the bowl inside and out.

    The line ends at the height `floor` and is cut at `left`. The 2's diagonal and the legs of 6 and 9 are drawn this way.
    """
    nx, ny = math.cos(math.radians(a)), math.sin(math.radians(a))
    at = lambda k, t: (cx + k * nx + t * ny, cy + k * ny - t * nx)
    far = 3 * CAP
    return keep(poly(at(r - H, 0), at(r + H, 0), at(r + H, far), at(r - H, far)), rect(left, floor, BIG, BIG))


def figures():
    g = {}
    g["zero"] = U_(sector(8.5, 8.5, R, 180, 360), sector(8.5, 15.5, R, 0, 180), rect(0, 8.5, S, 15.5), rect(13, 8.5, 17, 15.5)), 17
    g["one"] = U_(stem(6, 0, CAP), poly((4.8, CAP), (10, CAP), (5.2, 17.4), (0, 17.4))), 10
    g["two"] = U_(sector(8.5, 15.5, R, TWO_TURN, 168), run_off(8.5, 15.5, R, TWO_TURN, left=0), rect(0, 0, 17, S)), 17
    g["three"] = U_(sector(7.4, 17.6, 4.4, -90, 150), sector(7.4, 7.6, 5.6, -150, 90), rect(4.4, 11.2, 7.4, 15.2)), 15
    g["four"] = U_(poly((10.1, CAP), (15, CAP), (4.9, 9), (0, 9)), rect(0, 5, 17.4, 9), stem(11, 0, CAP)), 17.4
    # The 5's bowl ends where it meets the stem's left edge, and the stem stops on that same cut, so they join flush.
    fc, fr = (8.5, 7.6), 5.6
    end = 180 - math.degrees(math.acos((fc[0] - 3.6) / (fr + H)))
    cut = lambda x: fc[1] + (x - fc[0]) * math.tan(math.radians(end))
    stem5 = pathops.op(poly((3.6, CAP), (7.6, CAP), (7.6, cut(7.6)), (3.6, cut(3.6))), disc(*fc, fr - H), Op.DIFFERENCE)
    g["five"] = U_(sector(*fc, fr, -150, end), stem5, rect(3.6, CAP - S, 15.6, CAP)), 16.1
    g["six"] = U_(ring(8.5, 8.5), run_off(8.5, 15.5, R, NINE_TURN).transform(-1, 0, 0, -1, 17, CAP)), 17
    g["seven"] = U_(rect(0, CAP - S, 16, CAP), poly((11.1, CAP - S), (16, CAP - S), (8.4, 0), (3.5, 0))), 16
    g["eight"] = U_(ring(7, 18, 4), ring(7, 7, 5)), 14
    g["nine"] = U_(ring(8.5, 15.5), run_off(8.5, 15.5, R, NINE_TURN)), 17
    return g


def marks():
    g = {}
    dot = lambda x0=0, y0=0: rect(x0, y0, x0 + S, y0 + S)
    comma = lambda x0=0, y0=0: U_(dot(x0, y0), poly((x0, y0 + 0.4), (x0 + S, y0 + 0.4), (x0 + 1.6, y0 - 4.2), (x0 - 1.2, y0 - 4.2)))
    g["space"] = None, 6.2
    g["period"] = dot(), S
    g["comma"] = comma(), S
    g["colon"] = U_(dot(), dot(0, X - S)), S
    g["semicolon"] = U_(comma(), dot(0, X - S)), S
    g["exclam"] = U_(stem(0, 7, CAP), dot()), S
    g["question"] = U_(sector(6.5, 17.6, 4.4, -90, 165), rect(4.5, 7, 8.5, 13.2), dot(4.5, 0)), 12.9
    g["quotesingle"] = rect(0, 16, S, CAP), S
    g["quotedbl"] = U_(rect(0, 16, S, CAP), rect(6.4, 16, 6.4 + S, CAP)), 6.4 + S
    g["quoteright"] = comma(0, CAP - S), S
    g["quotedblright"] = U_(comma(0, CAP - S), comma(6.4, CAP - S)), 6.4 + S
    g["hyphen"] = rect(0, CY - H, 9, CY + H), 9
    g["endash"] = rect(0, CY - H, 14, CY + H), 14
    g["emdash"] = rect(0, CY - H, 24, CY + H), 24
    g["underscore"] = rect(0, -6, 16, -2), 16
    g["slash"] = diag(2.6, -3, 11.4, CAP + 1), 14
    g["backslash"] = diag(2.6, CAP + 1, 11.4, -3), 14
    pc = 22.4
    paren = keep(ring(pc, 10.4, 20), rect(-BIG, -4.4, 9.6, CAP + 1))
    g["parenleft"] = paren, 9.6
    g["parenright"] = paren, 9.6
    g["bracketleft"] = U_(rect(0, -4.4, S, CAP + 1), rect(0, CAP + 1 - S, 8, CAP + 1), rect(0, -4.4, 8, -4.4 + S)), 8
    g["plus"] = U_(rect(0, CY - H, 15, CY + H), rect(5.5, CY - 7.5, 9.5, CY + 7.5)), 15
    g["equal"] = U_(rect(0, CY + 1.2, 14, CY + 1.2 + S), rect(0, CY - 1.2 - S, 14, CY - 1.2)), 14
    g["grave"] = diag(1.2, CAP, 4.4, CAP - 4.6), 5.6
    g["ellipsis"] = U_(dot(), dot(6.6), dot(13.2)), 13.2 + S
    return g


def mirrored(shape, w):
    p = pathops.Path()
    shape.draw(TransformPen(p.getPen(), (-1, 0, 0, 1, w, 0)))
    return pathops.simplify(p)


CMAP = {**{c: c for c in "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"},
        "0": "zero", "1": "one", "2": "two", "3": "three", "4": "four", "5": "five", "6": "six", "7": "seven",
        "8": "eight", "9": "nine", " ": "space", " ": "space", ".": "period", ",": "comma", ":": "colon",
        ";": "semicolon", "!": "exclam", "?": "question", "'": "quotesingle", '"': "quotedbl", "’": "quoteright",
        "‘": "quoteleft", "”": "quotedblright", "“": "quotedblleft", "-": "hyphen", "–": "endash",
        "—": "emdash", "_": "underscore", "/": "slash", "\\": "backslash", "(": "parenleft", ")": "parenright",
        "[": "bracketleft", "]": "bracketright", "+": "plus", "=": "equal", "`": "grave", "…": "ellipsis"}


def glyphs():
    g = {**lower(), **upper(), **figures(), **marks()}
    g["parenright"] = mirrored(*g["parenleft"]), g["parenleft"][1]
    g["bracketright"] = mirrored(*g["bracketleft"]), g["bracketleft"][1]
    ql = g["quoteright"][0]
    g["quoteleft"] = pathops.simplify(_rot180(ql, S, 40.2)), S
    g["quotedblleft"] = U_(g["quoteleft"][0], _shift(g["quoteleft"][0], 6.4)), 6.4 + S
    return g


def _rot180(shape, w, h):
    p = pathops.Path()
    shape.draw(TransformPen(p.getPen(), (-1, 0, 0, -1, w, h)))
    return p


def _shift(shape, dx):
    p = pathops.Path()
    shape.draw(TransformPen(p.getPen(), (1, 0, 0, 1, dx, 0)))
    return p


# ---------------------------------------------------------------- font

KERN = {("r", "a"): -1.2, ("r", "c"): -1, ("r", "d"): -1, ("r", "e"): -1, ("r", "o"): -1, ("r", "period"): -2.4,
        ("r", "comma"): -2.4, ("T", "a"): -2.2, ("T", "e"): -2.2, ("T", "o"): -2.2, ("T", "period"): -2.4,
        ("V", "a"): -1.4, ("V", "e"): -1.4, ("V", "o"): -1.4, ("A", "V"): -1.6, ("V", "A"): -1.6, ("L", "T"): -2,
        ("f", "period"): -1.6, ("y", "period"): -1.4, ("v", "period"): -1.4, ("F", "period"): -2.4, ("P", "period"): -2.4}


def build(out_dir: Path) -> dict:
    g = glyphs()
    order = [".notdef"] + list(dict.fromkeys(CMAP.values()))
    tt, metrics = {}, {}
    for name in order:
        pen = TTGlyphPen(None)
        if name == ".notdef":
            shape, w = cut(rect(1, 0, 13, CAP), rect(3, 2, 11, CAP - 2)), 14
        else:
            shape, w = g[name]
        if shape is not None:
            shape = pathops.simplify(shape)
            shape.draw(TransformPen(Cu2QuPen(pen, max_err=0.6, reverse_direction=True), (U, 0, 0, U, SB * U, 0)))
            lsb = round((shape.bounds[0] + SB) * U)
        else:
            lsb = 0
        tt[name] = pen.glyph()
        metrics[name] = (round((w + 2 * SB) * U), lsb)

    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap({ord(c): n for c, n in CMAP.items()})
    fb.setupGlyf(tt)
    fb.setupHorizontalMetrics(metrics)
    asc, desc = round(CAP * U) + 120, round(DESC * U) - 90
    fb.setupHorizontalHeader(ascent=asc, descent=desc, lineGap=0)
    fb.setupNameTable({"familyName": "Redline Display", "styleName": "Regular", "uniqueFontIdentifier": "RedlineDisplay-Regular-1.0",
                       "fullName": "Redline Display", "psName": "RedlineDisplay-Regular", "version": "Version 1.000",
                       "copyright": "Copyright 2026 Kevin Liu", "licenseDescription": "MIT License",
                       "licenseInfoURL": "https://opensource.org/license/mit"})
    fb.setupOS2(sTypoAscender=asc, sTypoDescender=desc, sTypoLineGap=0, usWinAscent=asc, usWinDescent=-desc,
                sxHeight=round(X * U), sCapHeight=round(CAP * U), usWeightClass=700, achVendID="RDLN", fsSelection=0x40 | 0x80, version=4)
    fb.setupPost()
    stamp = timestampFromString("Wed Dec 09 00:00:00 2026")
    fb.setupHead(unitsPerEm=1000, created=stamp, modified=stamp)
    fea = "languagesystem DFLT dflt;\nfeature kern {\n" + "".join(f"  pos {a} {b} {round(v * U)};\n" for (a, b), v in KERN.items()) + "} kern;\n"
    fb.addOpenTypeFeatures(fea)
    font = fb.font
    out_dir.mkdir(parents=True, exist_ok=True)
    font.save(ROOT / "lib/og-fonts/RedlineDisplay.ttf")
    font = TTFont(ROOT / "lib/og-fonts/RedlineDisplay.ttf")
    font.flavor = "woff2"
    font.save(out_dir / "RedlineDisplay.woff2")
    return g


# ---------------------------------------------------------------- wordmark

def svg_d(shape, dx) -> str:
    pen = SVGPathPen(None, ntos=lambda v: ("%.2f" % v).rstrip("0").rstrip("."))
    shape.draw(TransformPen(pen, (1, 0, 0, -1, dx, 26)))
    return pen.getCommands()


def wordmark(g) -> dict:
    """The wordmark is 'redline' set in the face with the gaps of a 2-unit pair: ink is one path, the i is red."""
    gap, x, ink = 2.0, 0.0, []
    i_at = None
    for ch in "redline":
        shape, w = g[ch]
        if ch == "i":
            i_at = x
        else:
            ink.append(svg_d(shape, x))
        x += w + gap
    W = round(x - gap + 0.6, 1)
    dot = 5.2
    return {"W": f"{W:g}", "d": "".join(ink), "ix": f"{i_at:g}", "iy": f"{26 - X:g}", "ih": f"{X:g}",
            "dx": f"{i_at - (dot - S) / 2:g}", "dy": f"{26 - X - 2.4 - dot:g}", "dcx": f"{i_at + S / 2:g}", "dcy": f"{26 - X - 2.4 - dot / 2:g}"}


def write_wordmark(m: dict):
    v = f'viewBox="0 0 {m["W"]} 28"'
    app = ROOT / "src/redline/site/app.js"
    s = app.read_text()
    new = (f'<svg class="wordmark" {v} aria-hidden="true"><path fill="currentColor" d="{m["d"]}"/><g class="wm-i">'
           f'<rect x="{m["ix"]}" y="{m["iy"]}" width="4" height="{m["ih"]}"/><rect class="wm-dot" x="{m["dx"]}" y="{m["dy"]}" width="5.2" height="5.2"/></g></svg>')
    s = re.sub(r'<svg class="wordmark" viewBox="[^"]*".*?</svg>', lambda _: new, s)
    app.write_text(s)

    og = ROOT / "lib/og.tsx"
    s = og.read_text()
    w4 = f'{float(m["W"]) * 4:g}'
    new = (f'<svg xmlns="http://www.w3.org/2000/svg" {v} width="{w4}" height="112"><path fill="${{ink}}" d="{m["d"]}"/>'
           f'<rect x="{m["ix"]}" y="{m["iy"]}" width="4" height="{m["ih"]}" fill="${{RED}}"/><rect x="{m["dx"]}" y="{m["dy"]}" width="5.2" height="5.2" '
           f'fill="${{RED}}" transform="rotate(-12 {m["dcx"]} {m["dcy"]})"/></svg>')
    s = re.sub(r'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 [\d.]+ 28".*?</svg>', lambda _: new, s)
    s = re.sub(r"src=\{wordmark\(([^)]*)\)\} width=\{\d+\}", lambda w: f"src={{wordmark({w[1]})}} width={{{round(43 * float(m['W']) / 28)}}}", s)
    og.write_text(s)

    logo = ROOT / "components/logo.tsx"
    s = logo.read_text()
    new = (f'    <svg className={{className}} {v} aria-hidden="true">\n      <path fill="currentColor" d="{m["d"]}" />\n'
           f'      <g className="wm-i">\n        <rect x="{m["ix"]}" y="{m["iy"]}" width="4" height="{m["ih"]}" />\n'
           f'        <rect className="wm-dot" x="{m["dx"]}" y="{m["dy"]}" width="5.2" height="5.2" />\n      </g>\n    </svg>')
    s = re.sub(r"    <svg className=\{className\} viewBox=\"0 0 [\d.]+ 28\".*?    </svg>", lambda _: new, s, flags=re.S)
    logo.write_text(s)

    for css in ("app/globals.css", "src/redline/site/app.css"):
        p = ROOT / css
        p.write_text(re.sub(r"(\.wordmark \{[^}]*aspect-ratio: )[\d.]+ / 28", lambda mm: f"{mm.group(1)}{m['W']} / 28", p.read_text()))


if __name__ == "__main__":
    g = build(ROOT / "src/redline/site/fonts")
    m = wordmark(g)
    write_wordmark(m)
    print(f"Redline Display: {len(CMAP)} characters; wordmark {m['W']} x 28")
