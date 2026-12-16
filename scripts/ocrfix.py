"""Repair of recognised text from faint typewritten scans (the historical guidelines, 1960s-1980s).

The machine mixes letters that look alike in that typeface: ס/ט/ם/מ/פ, ל/צ/ע, ב/כ, ה/ח/ת, ו/ז/ן/י, ד/ר/ך, ש/ט. A word that appears nowhere in
the clean texts is replaced by a known word that differs only in such letters, when one candidate is clearly the most common.
Nothing else is touched, and the site marks these texts as recognised from a scan."""
import glob, json, os, re
from collections import Counter

GROUPS = ["סטםמפ", "לצע", "בכנ", "החתם", "וזןיג", "דרךף", "שטמ", "עצ", "גנ", "אצ", "פט", "םס", "הת", "יו"]
NEAR = {}
for g in GROUPS:
    for a in g: NEAR.setdefault(a, set()).update(set(g) - {a})
FIN = set("םןךףץ")


class Fixer:
    def __init__(self, folder, norm):
        C = Counter()
        for p in glob.glob(os.path.join(folder, "*.json")):
            with open(p, encoding="utf-8") as fh: r = json.load(fh)
            if not r["info"].get("ocr"): C.update(re.findall(r"[א-ת]{2,}", norm(r["text"])))
        self.C = {w: n for w, n in C.items() if n >= 3}
        self.n = self.known = self.fixed = 0; self.memo = {}

    def best(self, w):
        if w in self.memo: return self.memo[w]
        C, cand = self.C, {}
        one = set()
        for i, a in enumerate(w):
            for b in NEAR.get(a, ()):
                if b in FIN and i < len(w) - 1: continue
                one.add(w[:i] + b + w[i + 1:])
        for x in one:
            if x in C: cand[x] = C[x]
        if not cand and len(w) >= 4:
            for x in one:
                for i, a in enumerate(x):
                    for b in NEAR.get(a, ()):
                        if b in FIN and i < len(x) - 1: continue
                        y = x[:i] + b + x[i + 1:]
                        if y in C and y != w: cand[y] = C[y] * .25
        out = w
        if cand:
            s = sorted(cand.items(), key=lambda z: -z[1])
            if s[0][1] >= (8 if len(w) > 3 else 60) and (len(s) == 1 or s[0][1] >= 2.5 * s[1][1]): out = s[0][0]
        self.memo[w] = out
        return out

    def __call__(self, t):
        def f(m):
            w = m[0]; self.n += 1
            if w in self.C: self.known += 1; return w
            b = self.best(w); self.fixed += b != w
            return b
        return re.sub(r"(?<![א-ת\"'])[א-ת]{3,}(?![א-ת\"'])", f, t)

    def report(self):
        return {"words": self.n, "known": self.known, "repaired": self.fixed}
