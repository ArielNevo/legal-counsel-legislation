"""Files without a usable text layer: every page as a grey PNG for scripts/01d_ocr.mjs.
Most of the historical guidelines were published as very small scans (about 75 dots per inch). Such a page is drawn at its own
resolution and enlarged three times with a smooth filter: on six test pages 59% of the words were known ones, against 50% before."""
import glob, json, os, sys
import pymupdf
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(ROOT, ".cache/ocr/png"); os.makedirs(out, exist_ok=True)
sys.path.insert(0, os.path.join(ROOT, "scripts"))
from extract_text import readable  # noqa: E402


def draw(pg):
    ims = [(i["width"] / max(1, i["bbox"][2] - i["bbox"][0]) * 72, (i["bbox"][2] - i["bbox"][0]) * (i["bbox"][3] - i["bbox"][1])) for i in pg.get_image_info()]
    dpi = max(ims, key=lambda x: x[1])[0] if ims else 0
    small = 40 < dpi < 150
    px = pg.get_pixmap(dpi=round(dpi) if small else 220, colorspace=pymupdf.csGRAY)
    im = Image.frombytes("L", (px.width, px.height), px.samples)
    if small:
        k = 3 if im.width * 3 >= 1000 else 4
        im = im.resize((im.width * k, im.height * k), Image.LANCZOS)
    return im


n = docs = 0
for t in glob.glob(os.path.join(ROOT, ".cache/text/*.json")):
    vid = os.path.basename(t)[:-5]
    with open(t, encoding="utf-8") as fh: r = json.load(fh)
    if os.path.exists(os.path.join(ROOT, "raw/ocr", vid + ".txt")) or (readable(r["text"], r["info"].get("pages") or 1) and not r["info"].get("ocr")): continue
    p = next(iter(glob.glob(os.path.join(ROOT, "raw", "*", vid + ".pdf"))), None)
    if not p: continue
    docs += 1
    try:
        with pymupdf.open(p) as doc:
            for i, pg in enumerate(doc): draw(pg).save(os.path.join(out, f"{vid}__{i:03d}.png")); n += 1
    except Exception as e: print("cannot draw", vid, str(e)[:80])
print(docs, "files", n, "pages")
