"""Everything the website reads, from data/docs.jsonl (run after 02_enrich.py).

docs/data/decisions.json  one light record per document (cards and filters)
docs/data/t/<id>.gz       first line: the rest of the fields, as JSON; then the text of the document
docs/data/guides.json · support.json · court.json   what the tabs of guidelines, support tests and court positions show
docs/data/links.json      statute → documents and sections, rulings and guidelines that documents cite
docs/data/stats.json      figures and the "did you know" cards · quality.json  coverage · documents.csv  the whole table
data/corpus.jsonl         the documents in the site's order, for the word index and the passages
"""
import csv, gzip, json, re, shutil, statistics
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

import findings, topics

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs/data"
COLLECTED = "2026-12-16"                                            # the day the lists were read; change it when 01_download.py runs again
KINDS = ["op", "gl", "hi", "ap", "jl", "su", "me"]
NAME = {"op": "חוות דעת", "gl": "הנחיות היועץ המשפטי לממשלה", "hi": "הנחיות היסטוריות", "ap": "עמדות בבתי המשפט", "jl": "משפט עברי", "su": "מבחני תמיכה", "me": "תזכירי חוק וטיוטות תקנות"}
CHAP = {"1": "משפט מינהלי", "2": "חברי הכנסת וחקיקה", "3": "זכויות חוקתיות", "4": "משפט פלילי", "6": "משפט אזרחי", "7": "מיסים", "8": "תכנון ובנייה ושלטון מקומי", "9": "השירות המשפטי הציבורי", "10": "משפט בין־לאומי"}
dump = lambda p, x: p.write_text(json.dumps(x, ensure_ascii=False, separators=(",", ":")), "utf-8")
sq = lambda s: re.sub(r"\s+", " ", s or "").strip()
nf = lambda n: f"{n:,}"


def cut(s, n):
    s = sq(s)
    return s if len(s) <= n else s[:n].rsplit(" ", 1)[0].rstrip(" ,;:-–") + "…"


def clauses(t):
    """numbered clauses of a guideline: [[number, offset, first words]]; only a run that counts 1, 2, 3… is accepted"""
    out, want = [], 1
    toc = [m.end() for m in re.finditer(r"(?m)^[^\n]*(?:\.{6,}|…{2,}|_{8,})[^\n]{0,8}$", t) if m.end() < .4 * len(t)]      # the table of contents repeats the numbers; the clauses start after it
    for m in re.compile(r"(?m)^[ \t]*(\d{1,2})\s*[.)]\s*([^\n]{3,})").finditer(t, toc[-1] if len(toc) > 2 else 0):
        n = int(m[1])
        if n == want or (n == want + 1 and want > 1): out.append([n, m.start(1), cut(m[2], 90)]); want = n + 1
    return out if len(out) >= 3 else []


def days(a, b): return (date.fromisoformat(b) - date.fromisoformat(a)).days


def main():
    R = [json.loads(l) for l in open(ROOT / "data/docs.jsonl", encoding="utf-8")]
    R.sort(key=lambda r: (KINDS.index(r["k"]), r.get("date") or "0000"), reverse=True); R.sort(key=lambda r: KINDS.index(r["k"]))
    LAW, CASE = json.load(open(ROOT / "data/laws.json", encoding="utf-8")), json.load(open(ROOT / "data/cases.json", encoding="utf-8"))
    ix = {r["id"]: i for i, r in enumerate(R)}
    vocab = {g: [] for g in ("fields", "depts", "tags", "offices", "pop", "act", "body", "area", "courts", "mtypes", "chapters", "signers", "laws", "regions", "places")}
    at = {g: {} for g in vocab}

    def code(g, v):
        if v not in at[g]: at[g][v] = len(vocab[g]); vocab[g].append(v)
        return at[g][v]
    for f in topics.FIELDS: code("fields", f)
    PL = json.load(open(ROOT / "data/places.json", encoding="utf-8"))
    for g in PL["reg"]: code("regions", g)
    for p in PL["names"]: code("places", p[0])
    # ---------------- statutes: those that at least two documents cite, the most cited first
    ld = defaultdict(list)
    for i, r in enumerate(R):
        for k, n, s in r.get("laws") or []: ld[k].append((i, n, s))
    order = sorted((k for k in ld if len(ld[k]) >= 2), key=lambda k: -len(ld[k]))
    for k in order: code("laws", LAW[k]["name"])
    lid = {k: n for n, k in enumerate(order)}
    links = {"laws": [{"n": LAW[k]["name"], "y": LAW[k].get("year") or "", "d": [[i, n, list(s.items())[:12]] if s else [i, n] for i, n, s in ld[k]]} for k in order]}
    cd, own = defaultdict(list), {r["case"]: i for i, r in enumerate(R) if r.get("case")}
    for i, r in enumerate(R):
        for c, n in r.get("cases") or []: cd[c].append(i)
    links["cases"] = [[c, CASE.get(c, ""), d, own.get(c, -1)] for c, d in sorted(cd.items(), key=lambda x: -len(x[1])) if len(d) >= 2 or c in own]
    gd = defaultdict(list); gno = {r["no"]: i for i, r in enumerate(R) if r["k"] == "gl" and r.get("no")}
    for i, r in enumerate(R):
        for g in r.get("gl") or []:
            if g in gno and gno[g] != i: gd[g].append(i)
    links["guides"] = [[gno[g], d] for g, d in sorted(gd.items(), key=lambda x: -len(x[1]))]
    cited_by = {gno[g]: d for g, d in gd.items()}

    # ---------------- light records, texts, corpus
    shutil.rmtree(OUT / "t", ignore_errors=True); (OUT / "t").mkdir(parents=True)
    L, corpus, G, S, A, total = [], [], {}, {}, {}, 0
    for i, r in enumerate(R):
        k, t = r["k"], r.get("text") or ""
        assert re.fullmatch(r"[\w.\-]+", r["id"], re.A), r["id"]
        d = {"id": r["id"], "k": k, "t": r["title"], "d": r.get("date") or "", "f": [code("fields", f) for f in r["fields"]], "sum": cut(r.get("q") if k == "ap" else r.get("goal") or r.get("sum") or "", 300)}
        if t: d["n"] = len(t)
        lw = [lid[x[0]] for x in r.get("laws") or [] if x[0] in lid][:8]
        if lw: d["l"] = lw
        if k == "op": d["dp"] = [code("depts", x) for x in r.get("dept") or []]; d["sg"] = [code("signers", x) for x in dict.fromkeys({"גלי בהרב": "גלי בהרב־מיארה", "גלי בהרב-מיארה": "גלי בהרב־מיארה", "גיל-עד נעם": "גיל־עד נעם"}.get(y, y) for y in r.get("signed") or [] if y != "רהפטיג בס")]
        if k in ("gl", "hi") and r.get("no"): d["no"] = r["no"]
        if k == "gl": d["ch"] = code("chapters", CHAP.get((r.get("no") or "1").split(".")[0], "כללי"))
        if k == "hi" and r.get("newer"): d["nw"] = 1
        if k == "ap": d["tg"] = [code("tags", x) for x in r.get("tags") or []]; d["ct"] = code("courts", r["court"]) if r.get("court") else -1; d["rl"] = 2 if r.get("rul_q") else 1 if r.get("rul") else 0
        if k == "jl": d["tg"] = [code("tags", x) for x in r.get("tags") or []]
        if k == "su":
            d["of"] = [code("offices", x) for x in r.get("office") or [] if x]
            for a, b in (("po", "pop"), ("ac", "act"), ("bo", "body"), ("ar", "area")): d[a] = [code(b, x) for x in r.get(b) or []]
            if r.get("amend"): d["am"] = 1
            if r.get("stype") != "מבחני תמיכה": d["st"] = r.get("stype")
            if r.get("years"): d["yr"] = r["years"]
        if k == "me": d["mt"] = code("mtypes", r["mtype"]); d["un"] = r.get("until"); d["nt"] = r.get("notes", 0); d["sh"] = int(bool(r.get("short")))
        pl = PL["docs"].get(r["id"])
        if pl:                                              # rg/pl: regions and places that the text names; rm/pm: those it deals with
            d["pl"] = [x[0] for x in pl["p"]]; d["pm"] = [x[0] for x in pl["p"] if x[1] == 2]; ar = {int(a): b for a, b in pl.get("a", {}).items()}
            d["rg"] = sorted({PL["names"][x][1] for x in d["pl"]} | set(ar)); d["rm"] = sorted({PL["names"][x][1] for x in d["pm"]} | {a for a, b in ar.items() if b == 2}); d["gz"] = pl.get("z")
        L.append({a: b for a, b in d.items() if b not in ("", [], None, -1) or a in ("t", "d")})
        m = {a: r[a] for a in ("url", "concl", "pos", "q", "rul_q", "rul_end", "rul_at", "counsel", "case", "updates", "first", "goal", "target", "terms", "budget", "start", "gazette", "signed_raw", "author", "fields_src", "date_src", "ocr", "other_file", "own_title", "misplaced", "old_no", "sub", "issues", "topic", "gov", "full", "pages", "views", "also") if r.get(a)}
        if r.get("sum") and len(r["sum"]) > 300 or k == "ap": m["sum"] = r.get("sum")
        m["files"] = [[f["u"], f.get("n") or "", int(f.get("r", False)), f.get("e") or ""] for f in r.get("files") or []]
        m["laws"] = [[lid[x[0]] if x[0] in lid else LAW[x[0]]["name"], x[1], list(x[2].items())[:8]] for x in (r.get("laws") or [])[:14]]
        m["cases"] = [[c, CASE.get(c, ""), own.get(c, -1)] for c, _ in (r.get("cases") or [])[:14]]
        m["gl"] = [gno[g] for g in r.get("gl") or [] if g in gno]
        for a in ("older", "newer"): m[a] = [ix[x] for x in r.get(a) or [] if x in ix]
        if i in cited_by: m["by"] = cited_by[i]
        cl = clauses(t) if k in ("gl", "op") else []
        if cl: m["cl"] = cl
        m = {a: b for a, b in m.items() if b not in (None, "", [], {}, False)}
        b = gzip.compress((json.dumps(m, ensure_ascii=False, separators=(",", ":")) + "\n" + t).encode(), 9, mtime=0); total += len(b)
        (OUT / "t" / (r["id"] + ".gz")).write_bytes(b)
        if k == "gl": G[i] = {"first": r.get("first", ""), "up": r.get("updates") or [], "older": m.get("older") or [], "by": len(cited_by.get(i, [])), "cl": len(cl), "is": r.get("issues") or []}
        if k == "su": S[i] = {a: b for a, b in (("target", r.get("target")), ("budget", r.get("budget")), ("first", r.get("first")), ("start", r.get("start")), ("up", (r.get("updates") or [None])[-1]), ("nu", len(r.get("updates") or [])), ("gz", r.get("gazette"))) if b}
        if k == "ap": A[i] = {a: b for a, b in (("pos", r.get("pos")), ("concl", r.get("concl") if not r.get("pos") else ""), ("rq", r.get("rul_q")), ("re", r.get("rul_end")), ("ra", r.get("rul_at"))) if b}
        head = " · ".join(sq(str(x)) for x in [r.get("no"), r.get("case"), r.get("q"), r.get("goal"), r.get("sum"), r.get("concl"), r.get("pos"), r.get("court"), r.get("signed_raw"), r.get("author"), r.get("mtype"), *(r.get("office") or []), *(r.get("dept") or []), *(r.get("tags") or []), *(r.get("topic") or []), *(r.get("issues") or []), *r["fields"]] if x)
        corpus.append({"id": r["id"], "kind": k, "title": r["title"], "head": head, "text": t, "rul_at": r.get("rul_at"), "ocr": bool(r.get("ocr")), "cl": [c[1] for c in cl]})
    dump(OUT / "decisions.json", {"v": vocab, "d": L}); dump(OUT / "links.json", links)
    dump(OUT / "guides.json", G); dump(OUT / "support.json", S); dump(OUT / "court.json", A)
    with open(ROOT / "data/corpus.jsonl", "w", encoding="utf-8") as fh:
        for c in corpus: fh.write(json.dumps(c, ensure_ascii=False) + "\n")

    # ---------------- the map: a flat drawing, 1000 units high; places [region, x, y]
    sc = 1000 / (33.36 - 29.47); X, Y = (lambda x: round((x - 34.24) * .8526 * sc, 1)), (lambda y: round((33.36 - y) * sc, 1))
    dump(OUT / "map.json", {"w": X(35.92), "h": 1000, "shapes": ["".join("M" + "L".join(f"{X(a)},{Y(b)}" for a, b in ring[:-1]) + "Z" for ring in g) for g in json.load(open(ROOT / "data/shapes.json"))], "places": [[p[1], X(p[2]), Y(p[3])] for p in PL["names"]]})

    # ---------------- figures
    by = {k: [r for r in R if r["k"] == k] for k in KINDS}
    yr = lambda r: int(r["date"][:4]) if r.get("date") else 0
    ys = sorted({yr(r) for r in R if yr(r)})
    M = [r for r in by["me"] if r.get("until") and r.get("date") and 0 <= days(r["date"], r["until"]) < 200]
    win = defaultdict(list); sh = defaultdict(lambda: [0, 0])
    for r in M: win[yr(r)].append(days(r["date"], r["until"])); sh[yr(r)][0] += bool(r.get("short")); sh[yr(r)][1] += 1
    recent = range(2018, max(ys) + 1)
    stats = {"n": len(R), "years": [ys[0], ys[-1]], "kinds": {k: len(v) for k, v in by.items()}, "perYear": {k: {str(y): sum(yr(r) == y for r in v) for y in ys if any(yr(r) == y for r in v)} for k, v in by.items()},
             "memoTypes": {str(y): dict(Counter(r["mtype"] for r in by["me"] if yr(r) == y)) for y in ys if y >= 1995}, "window": {str(y): [statistics.median(win[y]), len(win[y])] for y in recent if win[y]}, "short": {str(y): sh[y] for y in recent if sh[y][1]},
             "fields": {f: {k: sum(f in r["fields"] for r in v) for k, v in by.items()} for f in topics.FIELDS}, "offices": Counter(o for r in by["su"] for o in r.get("office") or [] if o).most_common(), "courts": Counter(r["court"] for r in by["ap"] if r.get("court")).most_common(),
             "tags": Counter(t for r in by["ap"] for t in r.get("tags") or [] if t).most_common(12), "built": COLLECTED}
    stats["insights"] = insights(R, by, L, links, vocab, ix, G, yr, sh, win)
    dump(OUT / "stats.json", stats)
    FI = findings.build(R, by, L, vocab, PL, sh, yr, days); dump(OUT / "findings.json", FI)
    for x in FI: print("*", x["t"], "|", x["x"], "|", x["rows"])

    # ---------------- coverage
    E = json.load(open(ROOT / "data/enrich.json", encoding="utf-8"))
    F = {**json.load(open(ROOT / "data/files.json", encoding="utf-8")), **json.load(open(ROOT / "data/files-memos.json", encoding="utf-8"))}
    src = {"op": 84, "gl": 243, "hi": 514, "ap": 290, "jl": 162, "su": 576, "me": 1185}
    show = {"text": "טקסט מלא", "date": "תאריך", "sum": "תקציר", "laws": "חיקוקים שמוזכרים", "cases": "פסקי דין שמוזכרים"}
    quality = {"rows": [{"k": k, "name": NAME[k], "listed": src[k], "n": len(v), "ocr": sum(bool(r.get("ocr")) for r in v), **{a: sum(bool(r.get(a)) for r in v) for a in show}} for k, v in by.items()], "cols": show,
               "other_file": [ix[r["id"]] for r in R if r.get("other_file")], "misplaced": [ix[r["id"]] for r in R if r.get("misplaced")], "own_title": [ix[r["id"]] for r in R if r.get("own_title")], "nofile": [ix[r["id"]] for r in R if not r.get("text")][:400],
               "missing": sorted(i for i, f in F.items() if "file" not in f), "files": sum("file" in f for f in F.values()), "dup": len(E["dup"]), "ocr": E["ocr"], "known_share": round(100 * E["ocr"]["known"] / E["ocr"]["words"]), "built": stats["built"],
               "rules": {"concl": sum(bool(r.get("concl")) for r in R), "pos": sum(bool(r.get("pos")) for r in R), "rul": sum(bool(r.get("rul")) for r in R), "rul_q": sum(bool(r.get("rul_q")) for r in R), "older": sum(bool(r.get("older")) for r in R), "goal": sum(bool(r.get("goal")) for r in R), "src_fields": sum(r["fields_src"] == "source" for r in R)}}
    dump(OUT / "quality.json", quality)
    safe = lambda v: "'" + v if isinstance(v, str) and re.match(r"[=+\-@]", v) else v
    with open(OUT / "documents.csv", "w", encoding="utf-8-sig", newline="") as fh:
        w = csv.writer(fh); w.writerow(["מזהה", "מקור", "כותרת", "תאריך", "מספר הנחיה או תיק", "תחומים", "משרד או מחלקה", "תמצית מהמקור", "מועד אחרון להערות", "אזורים שנזכרים", "מקומות שנזכרים", "עמוד המקור", "קובץ המקור"])
        for r in R: w.writerow([safe(x) for x in [r["id"], NAME[r["k"]], r["title"], r.get("date", ""), r.get("no") or r.get("case") or "", "; ".join(r["fields"]), "; ".join((r.get("office") or []) + (r.get("dept") or [])), cut(r.get("q") or r.get("sum"), 400), r.get("until", ""), "; ".join(vocab["regions"][x] for x in L[ix[r["id"]]].get("rg", [])), "; ".join(vocab["places"][x] for x in L[ix[r["id"]]].get("pl", [])[:30]), r["url"], (r.get("files") or [{}])[0].get("u", "")]])
    print("documents", len(R), "texts MB", round(total / 1e6, 1), {f.name: round(f.stat().st_size / 1e3) for f in OUT.glob("*.*")}, "laws", len(order), "cases", len(links["cases"]), "with clauses", sum("cl" in x and bool(x["cl"]) for x in corpus))
    for x in stats["insights"]: print("-", x["big"], "|", x["text"], "|", x.get("note", ""))


def insights(R, by, L, links, vocab, ix, G, yr, sh, win):
    """the 'did you know' cards: every one is computed here, and leads to the documents it counts"""
    out = []; pct = lambda a, b: f"{round(100 * a / b)}%"
    add = lambda big, text, **k: out.append({"big": str(big), "text": text, **k})
    old = min((r for r in by["hi"] if r.get("date")), key=lambda r: r["date"])
    add(old["date"][:4], f"מהשנה הזאת ההנחיה ההיסטורית הקדומה ביותר במאגר: {old['title']}.", doc=old["id"])
    top = links["laws"][0]; nob = next(x for x in links["laws"] if x["n"].startswith("חוק־יסוד") or x["n"].startswith("חוק יסוד:") or x["n"].startswith("חוק-יסוד"))
    nonsu = Counter(x for l in L if l["k"] != "su" for x in l.get("l", [])); a, n = nonsu.most_common(1)[0]
    add(nf(n), f"מסמכים מזכירים את {vocab['laws'][a]}, החיקוק השכיח במאגר מחוץ למבחני התמיכה.", law=a)
    g, d = links["guides"][0]; add(nf(len(d)), f"מסמכים אחרים במאגר מפנים להנחיה {L[g]['no']}, {L[g]['t']}. היא ההנחיה המצוטטת ביותר.", doc=L[g]["id"])
    up = max(G, key=lambda i: len(G[i]["up"])); add(len(G[up]["up"]), f"עדכונים רשומים בהנחיה {L[up].get('no', '')}, {L[up]['t']}. זה המספר הגבוה ביותר.", doc=L[up]["id"])
    c = sum("תובענות ייצוגיות" in (r.get("tags") or []) for r in by["ap"]); add(pct(c, len(by["ap"])), f"מהעמדות שהוגשו לבתי המשפט ופורסמו עוסקות בתובענות ייצוגיות: {c} מתוך {len(by['ap'])}.", f={"k": ["ap"], "tg": ["תובענות ייצוגיות"]})
    c = sum(r.get("court") == "בית המשפט העליון" for r in by["ap"]); add(nf(c), "מהעמדות הוגשו לבית המשפט העליון. השאר הוגשו לבתי משפט מחוזיים, לבתי הדין לעבודה ולערכאות אחרות.", f={"k": ["ap"], "ct": ["בית המשפט העליון"]})
    c = sum(bool(r.get("rul")) for r in by["ap"]); add(c, "עמדות פורסמו יחד עם פסק הדין, ולכן אפשר לקרוא זו לצד זו את העמדה ואת מה שקבע בית המשפט.", view="court")
    c = sum("משרד הבריאות" in (r.get("office") or []) for r in by["su"]); add(pct(c, len(by["su"])), f"ממבחני התמיכה שפורסמו הם של משרד הבריאות: {c} מתוך {len(by['su'])}.", f={"k": ["su"], "of": ["משרד הבריאות"]})
    c = sum("קופות חולים" in (r.get("body") or []) for r in by["su"]); add(nf(c), "ממבחני התמיכה מיועדים לקופות החולים, ולא לעמותות.", f={"k": ["su"], "bo": ["קופות חולים"]})
    a = sum(v[0] for v in sh.values()); b = sum(v[1] for v in sh.values())
    if b: add(pct(a, b), f"מהתזכירים ומטיוטות התקנות של משרד המשפטים מאז {min(sh)} הופצו בזמן מקוצר, לפי הסימון באתר החקיקה.", view="memos") if min(sh) >= 2018 else None
    last = max(win); add(f"{round(statistics.median(win[last - 1]))} ימים", f"היה פרק הזמן החציוני שניתן לציבור להעיר על תזכיר או על טיוטה בשנת {last - 1}.", view="memos")
    m = max(by["me"], key=lambda r: r.get("notes", 0)); add(nf(m["notes"]), f"הערות נרשמו באתר החקיקה ל{m['title'].split(')(')[0].rstrip()}{')' if ')(' in m['title'] else ''}. זה המספר הגבוה ביותר במאגר.", doc=m["id"])
    c = Counter(r["author"] for r in by["jl"] if r.get("author")); add(len(by["jl"]), "חוות דעת בוחנות שאלות של ימינו במשפט העברי, מפרטיות ועד איכות הסביבה.", f={"k": ["jl"]})
    c = sum(bool(r.get("newer")) for r in by["hi"]); add(nf(c), "הנחיות היסטוריות מקושרות כאן להנחיה העדכנית שבאה במקומן, לפי המספר הישן שמודפס עליה.", view="guides")
    return [x for x in out if x]


if __name__ == "__main__": main()
