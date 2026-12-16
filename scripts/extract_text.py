"""Extract the clean text of every file once, into .cache/text/<file id>.json (parallel, resumable).
PDF: lines rebuilt from glyph positions (cleantext/pdftext). DOC/DOCX: macOS textutil. XLSX: cells row by row. Scans: raw/ocr/<id>.txt."""
import glob, json, os, re, subprocess, sys
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import cleantext  # noqa: E402
OUT = os.path.join(ROOT, ".cache", "text")
KINDS = ("opinions", "guidelines", "historical", "appearances", "jewish", "supports", "memos")


def readable(t, pages):
    """enough Hebrew text, with its final letters: some old fonts lose them or turn the page into signs"""
    h, f = len(re.findall("[א-ת]", t)), len(re.findall("[םןךףץ](?![א-ת])", t))
    e = len(re.findall("[A-Za-z]", t))
    if e > 600 * max(1, pages or 1) and e > 3 * h: return True            # a document in English
    return h / max(1, pages or 1) > 120 and f >= 0.03 * h


def word(p):
    t = subprocess.run(["/usr/bin/textutil", "-convert", "txt", "-encoding", "UTF-8", "-stdout", p], capture_output=True, timeout=120).stdout.decode("utf-8", "replace")
    t = re.sub("[​-‏‪-‮﻿\x00-\x08\x0e-\x1f]", "", t)
    for a in (" ", "\x0c", "\x0b"): t = t.replace(a, "\n")
    t = re.sub(r'HYPERLINK "[^"]*"', "", t.replace(" ", " "))
    return cleantext.scrub("\n".join(x for x in (re.sub(r"[ \t]+", " ", l).strip() for l in t.split("\n")) if x))


def sheet(p):
    import openpyxl
    wb = openpyxl.load_workbook(p, data_only=True, read_only=True)
    rows = ([str(c).strip() for c in r if c not in (None, "")] for ws in wb for r in ws.iter_rows(values_only=True))
    return "\n".join(" | ".join(r) for r in rows if r)


def second(a):
    """files whose final letters sit in a font without a character table: the letter is found from the words it completes"""
    p, vocab = a; vid = os.path.splitext(os.path.basename(p))[0]; out = os.path.join(OUT, vid + ".json")
    try: t, _, i = cleantext.pdf_clean(p, vocab)
    except Exception: return 0
    if not readable(t, i.get("pages")): return 0
    i["letters_restored"] = True
    with open(out, "w", encoding="utf-8") as fh: json.dump({"text": t, "info": i}, fh, ensure_ascii=False)
    return 1


def one(p):
    vid, ext = os.path.splitext(os.path.basename(p))
    out, ocr = os.path.join(OUT, vid + ".json"), os.path.join(ROOT, "raw", "ocr", vid + ".txt")
    has = os.path.exists(ocr)
    if os.path.exists(out) and os.path.getmtime(out) > max(os.path.getmtime(p), os.path.getmtime(ocr) if has else 0): return 0
    t, i = "", {}
    try:
        with open(p, "rb") as fh: sig = fh.read(4)
        if sig == b"%PDF": t, _, i = cleantext.pdf_clean(p)
        elif ext == ".xlsx": t = sheet(p)
        else: t = word(p)
    except Exception as e:
        i = {"error": str(e)[:160]}
    if has and not readable(t, i.get("pages")): t, _, i = cleantext.ocr_clean(ocr)
    with open(out, "w", encoding="utf-8") as fh: json.dump({"text": t, "info": i}, fh, ensure_ascii=False)
    return 1


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    ps = [p for k in KINDS for p in glob.glob(os.path.join(ROOT, "raw", k, "*.*")) if not p.endswith(".part")]
    with ProcessPoolExecutor(8) as ex: print("files", len(ps), "new", sum(ex.map(one, ps, chunksize=4)))
    R = {}
    for p in glob.glob(os.path.join(OUT, "*.json")):
        with open(p, encoding="utf-8") as fh: R[os.path.basename(p)[:-5]] = json.load(fh)
    bad = [k for k, r in R.items() if not readable(r["text"], r["info"].get("pages"))]
    count = Counter(w for k, r in R.items() if k not in set(bad) and not r["info"].get("ocr") for w in set(re.findall("[א-ת]{2,}", r["text"])))
    vocab, where = {w for w, n in count.items() if n >= 3}, {os.path.splitext(os.path.basename(p))[0]: p for p in ps}
    again = [(where[k], vocab) for k in bad if k in where and where[k].endswith(".pdf") and len(re.findall("[א-ת]", R[k]["text"])) > 300]
    with ProcessPoolExecutor(8) as ex: print("final letters restored", sum(ex.map(second, again)), "of", len(again))
    print("unreadable before that", len(bad), "errors", [(k, r["info"]["error"]) for k, r in R.items() if r["info"].get("error")][:8])
