"""Prebuild the full-text index the website searches (docs/js/engine.js reads it).

docs/data/index.bin   gzip: header, document lengths, vocabulary, postings (document gaps + frequencies)
docs/data/plen.bin    gzip: for every word, how many bytes its positions take
docs/data/pos.bin     word positions, NOT compressed: an exact phrase fetches only the bytes of its own words (HTTP Range)

Fields: 0 title · 1 head (decision in short, number, parcel, names, tags) · 2 full text.
"""
import gzip, json, os, re, struct
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "docs", "data")
NIQ = re.compile("[֑-ׇ]")
TOKEN = re.compile(r"[א-תa-z0-9]+(?:[\"'][א-ת]+)?")
FINAL = str.maketrans("ךםןףץ", "כמנפצ")


def normalize(s):                       # keep identical to normalize() in engine.js
    return re.sub("[־–]", " ", NIQ.sub("", s or "").replace("״", '"').replace("׳", "'")).lower()


def tokenize(s):
    return [t.replace('"', "").replace("'", "") for t in TOKEN.findall(normalize(s))]


def varint(buf, n):
    while n >= 128:
        buf.append(n & 127 | 128)
        n >>= 7
    buf.append(n)


def main():
    post, lens, n = defaultdict(dict), [], 0          # token -> {doc: [title?, head?, positions]}
    for d, l in enumerate(open(os.path.join(ROOT, "data", "corpus.jsonl"), encoding="utf-8")):
        r = json.loads(l); n = d + 1
        f = [tokenize(r["title"]), tokenize(r["head"]), tokenize(r["text"])]
        lens.append([len(x) for x in f])
        for fi in (0, 1):
            for t in f[fi]:
                post[t].setdefault(d, [0, 0, []])[fi] = 1
        for p, t in enumerate(f[2]):
            post[t].setdefault(d, [0, 0, []])[2].append(p)
    vocab = sorted(post, key=lambda t: (t.translate(FINAL), t))      # sorted by the folded form, for prefix ranges
    # document gaps and frequencies in two separate streams: each compresses better with its own kind
    P, Q, plen, qlen = bytearray(), bytearray(), bytearray(), bytearray()
    for t in vocab:
        a, b, last, m = len(P), len(Q), -1, post[t]
        varint(P, len(m)); ds = sorted(m)
        for d in ds:
            varint(P, d - last - 1); last = d
        for d in ds:
            ti, he, pos = m[d]
            varint(P, len(pos) << 2 | he << 1 | ti)
            pl = 0
            for p in pos:
                varint(Q, p - pl); pl = p
        varint(plen, len(P) - a); varint(qlen, len(Q) - b)
    words = "\n".join(vocab).encode()
    blob = struct.pack("<6I", 0x5AB11, n, len(vocab), len(words), len(plen), len(P)) + b"".join(struct.pack("<3I", *x) for x in lens) + words + bytes(plen) + bytes(P)
    for name, b in (("index.bin", gzip.compress(blob, 9, mtime=0)), ("plen.bin", gzip.compress(bytes(qlen), 9, mtime=0)), ("pos.bin", bytes(Q))):
        with open(os.path.join(OUT, name), "wb") as fh: fh.write(b)
        print(name, round(len(b) / 1e6, 2), "MB")
    print("documents", n, "words", len(vocab), "raw index MB", round(len(blob) / 1e6, 1))


if __name__ == "__main__": main()
