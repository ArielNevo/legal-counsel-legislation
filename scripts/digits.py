"""The digit a reader sees, not the one the PDF claims.

Many of these files carry fonts whose character table gives wrong digits ("8.05%" for a printed 8.15%). The embedded font
itself still knows which drawing is which character, so digits and number signs are looked up there.
open_named() gives every font object its own name (two fonts called "Arial" number their glyphs differently)."""
import hashlib
import io
import json
import logging
import os
import re

import pymupdf
from fontTools.ttLib import TTFont

logging.getLogger("fontTools").setLevel(logging.ERROR)
KEEP = set(b"0123456789.,:/%-+")
LIB_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "glyph_shapes.json")
LIB = json.load(open(LIB_PATH)) if os.path.exists(LIB_PATH) else {}      # drawing -> character, learned from fonts that keep their list


def shape(glyf, name):
    g = glyf[name]
    if g.numberOfContours <= 0:
        return None
    c, ends, flags = g.getCoordinates(glyf)
    return hashlib.md5(repr((list(c), list(ends))).encode()).hexdigest()[:12]


def font_chars(buf):
    """{glyph id: character} for digits and the signs of numbers, when the font names all ten digits"""
    try:
        f = TTFont(io.BytesIO(buf), lazy=True)
        if "cmap" not in f:
            return by_shape(f)
        order = {g: i for i, g in enumerate(f.getGlyphOrder())}
        votes = {}
        for t in f["cmap"].tables:
            for code, g in t.cmap.items():
                c = code - 0xF000 if 0xF000 <= code <= 0xF0FF else code
                if c in KEEP and g in order:
                    votes.setdefault(order[g], set()).add(chr(c))
        good = {g: next(iter(v)) for g, v in votes.items() if len(v) == 1}
        return good if sum(c.isdigit() for c in good.values()) >= 10 else by_shape(f)
    except Exception:
        return {}


def by_shape(f):
    """fonts without a character list: recognise each digit by its drawing"""
    if "glyf" not in f or not LIB:
        return {}
    glyf, out = f["glyf"], {}
    for i, n in enumerate(f.getGlyphOrder()[:400]):
        c = LIB.get(shape(glyf, n) or "")
        if c:
            out[i] = c
    return out if sum(c.isdigit() for c in out.values()) >= 3 else {}


def learn(path):
    """(drawing, character) pairs of every font that has a character list"""
    doc, out = pymupdf.open(path), set()
    for x in {f[0] for p in doc for f in p.get_fonts(full=True) if f[1] == "ttf"}:
        b = doc.extract_font(x)[3] or b""
        try:
            f = TTFont(io.BytesIO(b), lazy=True)
            if "cmap" not in f or "glyf" not in f:
                continue
            m, order = font_chars(b), f.getGlyphOrder()
            out |= {(shape(f["glyf"], order[g]), c) for g, c in m.items()}
        except Exception:
            continue
    return [o for o in out if o[0]]


def open_named(path):
    doc = pymupdf.open(path)
    fonts, seen = {}, set()
    for p in doc:
        for x, ext, typ, name, *_ in p.get_fonts(full=True):
            if x in seen:
                continue
            seen.add(x)
            m = font_chars(doc.extract_font(x)[3] or b"") if ext in ("ttf", "otf", "cff") else {}
            new = "/" + re.sub(r"[^A-Za-z0-9+,\-]", "", name) + f"-x{x}"
            holder = x
            t, v = doc.xref_get_key(x, "DescendantFonts")
            if t == "xref":
                v = doc.xref_object(int(v.split()[0]))
            r = re.search(r"(\d+) 0 R", v or "") if t in ("xref", "array") else None
            try:
                doc.xref_set_key(x, "BaseFont", new)
                if r:
                    holder = int(r[1]); doc.xref_set_key(holder, "BaseFont", new)
                t, v = doc.xref_get_key(holder, "FontDescriptor")
                if t == "xref":
                    doc.xref_set_key(int(v.split()[0]), "FontName", new)
            except Exception:
                continue
            if m:
                fonts[new[1:]] = m
    return pymupdf.open("pdf", doc.tobytes()), fonts


if __name__ == "__main__":
    import glob
    from collections import Counter, defaultdict
    from concurrent.futures import ProcessPoolExecutor
    root = os.path.dirname(os.path.dirname(LIB_PATH))
    votes = defaultdict(Counter)
    with ProcessPoolExecutor(10) as ex:
        for r in ex.map(learn, glob.glob(os.path.join(root, "raw", "*", "*.pdf")), chunksize=16):
            for h, c in r:
                votes[h][c] += 1
    lib = {h: v.most_common(1)[0][0] for h, v in votes.items() if v.most_common(1)[0][1] >= 0.98 * sum(v.values())}
    json.dump(lib, open(LIB_PATH, "w"), ensure_ascii=False, indent=0)
    print("shapes", len(lib), "ambiguous", len(votes) - len(lib), Counter(lib.values()))
