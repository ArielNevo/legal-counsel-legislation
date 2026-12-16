"""The passages that the search by meaning compares with a question.

A passage is (doc_index, start, end): offsets into the document's text. start = -1 marks the card: title, subject, the legal question.
Opinions and guidelines, current and historical, are covered in full, and a guideline is cut where its numbered clauses begin, so a quote
leads to a clause. The other sources are longer and repeat themselves, so each document is represented by its card and by the passages that
reason most; a court position also by the last passages of the ruling that was published with it.
Offsets count characters of the Basic Multilingual Plane, so Python and JavaScript agree."""
import re

TARGET, MAXLEN = 1150, 1500
FULL, KEEP = {"op", "gl", "hi"}, {"ap": 7, "jl": 8, "su": 4, "me": 4}
ARG = re.compile(r"לעמדת|עמדת היוע|סבור|לדעתנו|לדעתי|לשיטת|מסקנ|לפיכך|על כן|אשר על כן|לאור|נוכח|אין מקום|יש מקום|אין מניעה|מן הראוי|ראוי|נדרש|רשאי|חובה|אסור|מותר|סמכות|איזון|תכלית|פסיקה|הלכה|נקבע|פרשנות|מטרת|מוצע|זכאי|תנאי|הצורך|מאחר|הואיל|משקל|סביר|המשפט העברי|חז\"ל|רמב\"ם|שולחן ערוך|תמיכה תינתן|אמות מידה")
START = re.compile(r"\n[^\n]{0,14}(?:עמדת היועצ?ץ? המשפטית? לממשלה|טיעון|דיון|סוף דבר|סיכום|מסקנות|עיקרי הטיעון|מטרת ה(?:חוק|תקנות)|עיקרי|תנאי סף|אמות מידה|מטרת התמיכה)[^\n]{0,60}\n")


def split(text, start=0):
    out, cs, ce = [], None, None
    for m in re.finditer(r"[^\n]+", text):
        s, e = m.start(), m.end()
        if e <= start:
            continue
        s = max(s, start)
        if cs is None:
            cs, ce = s, e
        elif e - cs > TARGET:
            out.append((cs, ce))
            cs, ce = s, e
        else:
            ce = e
        while ce - cs > MAXLEN:                         # a very long paragraph: cut at a sentence end, else at a space
            window = text[cs:cs + TARGET]
            cut = max(window.rfind(". "), window.rfind("; "), window.rfind(": "))
            cut = cut + 1 if cut > TARGET * .55 else window.rfind(" ")
            cut = cut if cut > 200 else TARGET
            out.append((cs, cs + cut))
            cs = cs + cut
            while cs < ce and text[cs] == " ":
                cs += 1
    if cs is not None and ce - cs > 0:
        out.append((cs, ce))
    merged = []
    for s, e in out:                                    # a tiny tail joins the passage before it
        if merged and e - s < 160 and e - merged[-1][0] < MAXLEN + 200:
            merged[-1] = (merged[-1][0], e)
        else:
            merged.append((s, e))
    return merged


def key_passages(t, keep, hi=None):
    """the passages that reason, in reading order"""
    hi = hi or len(t); m = [x.start() for x in START.finditer(t, 0, hi)]
    body, best = m[0] if m else hi * .3, []
    for s, e in split(t[:hi]):
        x = t[s:e]; heb = len(re.findall("[א-ת]", x)); digits = len(re.findall(r"\d", x))
        if heb < 200: continue
        best.append((len(ARG.findall(x)) / 4 + 2.2 * heb / len(x) - 5 * digits / len(x) + (1.2 if s >= body else 0), s, e))
    return sorted((s, e) for _, s, e in sorted(best, reverse=True)[:keep])


def by_clause(t, cl):
    """long clauses are cut further, short ones are joined to the next"""
    out, marks = [], [0] + [c for c in cl if c > 0] + [len(t)]
    for a, b in zip(marks, marks[1:]):
        if b - a > MAXLEN: out += [(a + s, a + e) for s, e in split(t[a:b])]
        elif out and (b - out[-1][0] < TARGET * .8): out[-1] = (out[-1][0], b)
        elif t[a:b].strip(): out.append((a, b))
    return out


def build(rows):
    P = []
    for di, r in enumerate(rows):
        P.append((di, -1, -1)); k, t = r["kind"], r["text"]
        if not t: continue
        if k in FULL: P += [(di, s, e) for s, e in (by_clause(t, r["cl"]) if r["cl"] else split(t))]; continue
        cut = r["rul_at"] or len(t); P += [(di, s, e) for s, e in key_passages(t, KEEP[k], cut)]
        if r["rul_at"]: P += [(di, cut + s, cut + e) for s, e in key_passages(t[cut:], 3)]
    return P


def text_of(rows, p):
    di, s, e = p
    r = rows[di]
    if s < 0: return re.sub(r"\s+", " ", r["title"] + ". " + r["head"][:700])
    return r["title"][:110] + ". " + re.sub(r"\s+", " ", r["text"][s:e]).strip()
