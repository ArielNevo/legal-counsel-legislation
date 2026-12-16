"""Which places the documents deal with (after 02_enrich.py, before 05_build_site_data.py) → data/places.json

Names and sub-districts: the official list of localities (data.gov.il, Population and Immigration Authority).
Coordinates: Wikidata (CC0), matched by the locality code of the Central Bureau of Statistics.

Most locality names are also words or first names (מתן, לשם, עלי, אריאל, אפרת), so a name counts only
 - after a cue: "עיריית", "מועצה אזורית", "ועדה מקומית", "היישוב", "קיבוץ", "תושבי"…, or
 - on its own, when it is on the short list of names that mean nothing else (BARE).
Names inside a cited ruling ("ע"א 1/80 פלוני נ' עיריית חולון"), street addresses and names of courts do not count.

level 2 = the document deals with the place: named in the title, a party to the proceeding, or (not in court papers, which cite other rulings) at least 3 times; level 1 = mentioned.
"""
import json, re
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw/places"
REG = ["צפון", "חיפה", "מרכז", "תל אביב", "ירושלים", "דרום", "יהודה ושומרון"]
NAFA = {"צפת": 0, "כנרת": 0, "עפולה": 0, "עכו": 0, "נצרת": 0, "גולן": 0, "חיפה": 1, "חדרה": 1, "השרון": 2, "פתח תקווה": 2, "רמלה": 2, "רחובות": 2,
        "תל אביב": 3, "רמת גן": 3, "חולון": 3, "ירושלים": 4, "אשקלון": 5, "באר שבע": 5,
        "ראמאללה": 6, "ירדן )יריחו(": 6, "טול כרם": 6, "חברון": 6, "בית לחם": 6, "ג'נין": 6, "שכם": 6}
# regional councils: name → (region, lon, lat) of the middle of the council's area
COUNCIL = {"שומרון": (6, 35.17, 32.20), "מטה בנימין": (6, 35.27, 31.95), "גוש עציון": (6, 35.13, 31.65), "הר חברון": (6, 35.05, 31.40), "ערבות הירדן": (6, 35.45, 32.08), "בקעת הירדן": (6, 35.45, 32.08), "מגילות ים המלח": (6, 35.44, 31.72)}
ALIAS = {"תל אביב": "תל אביב-יפו", "תל אביב יפו": "תל אביב-יפו", "פתח תקוה": "פתח תקווה", "קריית אתא": "קרית אתא", "נצרת עילית": "נוף הגליל", "קריית גת": "קרית גת", "קריית שמונה": "קרית שמונה",
         "קריית ביאליק": "קרית ביאליק", "קריית מוצקין": "קרית מוצקין", "קריית ים": "קרית ים", "קריית אונו": "קרית אונו", "קריית מלאכי": "קרית מלאכי", "קריית טבעון": "קרית טבעון", "קריית ארבע": "קרית ארבע", "קריית עקרון": "קרית עקרון", "קריית יערים": "קרית יערים",
         "מודיעין": "מודיעין-מכבים-רעות", "מודיעין מכבים רעות": "מודיעין-מכבים-רעות", "יהוד": "יהוד-מונוסון", "יהוד מונוסון": "יהוד-מונוסון", "זכרון יעקב": "זכרון יעקב", "זיכרון יעקב": "זכרון יעקב", "קלנסוה": "קלנסווה", "טורעאן": "טורעאן", "תמרה": "טמרה", "כרכור": "פרדס חנה-כרכור", "פרדס חנה": "פרדס חנה-כרכור"}
BARE = set("""חיפה|באר שבע|רמת גן|ראשון לציון|פתח תקווה|פתח תקוה|נתניה|בני ברק|הרצליה|אשקלון|אשדוד|חולון|טבריה|רעננה|כפר סבא|רמלה|גבעתיים|נתיבות|נהריה|רמת השרון|נס ציונה|בת ים|קרית אתא|קריית אתא|כרמיאל|עפולה|בית שמש|שפרעם|רהט|גבעת שמואל|סח'נין|הוד השרון|קרית גת|קריית גת|כפר כנא|אבו גוש|כפר קרע|באר יעקב|ראש העין|מודיעין עילית|אור יהודה|קצרין|אום אל פחם|קרית שמונה|קריית שמונה|קרית מלאכי|קריית מלאכי|מעלה אדומים|ביתר עילית|קרני שומרון|קרית ארבע|קריית ארבע|גבעת זאב|מעלה אפרים|בית אל|אלון שבות|חשמונאים|בית אריה|אבני חפץ|כרמי צור|נצרת עילית|נוף הגליל|טירת כרמל|טירת הכרמל|מצפה רמון|אופקים|דימונה|אילת|צפת|עכו|נצרת|מגדל העמק|בית שאן|מעלות תרשיחא|זכרון יעקב|זיכרון יעקב|פרדס חנה|קרית ביאליק|קריית ביאליק|קרית מוצקין|קריית מוצקין|קרית אונו|קריית אונו|כוכב יאיר|גן יבנה|אבן יהודה|קלנסווה|קלנסוה|ג'סר א זרקא|עמונה""".split("|"))
STOP = set("שני שעל איתן רחוב מתן מגדל גדיש לשם עלי בשם חבר אורה מלאה יקום מנות אזור ניין סעד בניה עדי רווחה יעד גזר עזר שקף מסלול סופה ברק דור אלון גבולות נחם גנות ברכה גנים מגן מעון מיטב תרום דורות מנוחה רמות אומץ מעגן מורשת כליל טובים חזון משען מצפה אתגר נחלה נווה רעים כרמל יסודות".split())      # words, even after "תושבי" or "מושב"
norm = lambda s: re.sub(r"[־–—]", "-", s).replace("’", "'").replace("׳", "'").replace("״", '"').replace("”", '"')
key = lambda s: re.sub(r"[\s\-]+", " ", norm(s)).strip()


def gazetteer():
    Y = json.load(open(RAW / "yishuvim.json", encoding="utf-8"))["result"]["records"]
    xy = {}
    for b in json.load(open(RAW / "wikidata.json", encoding="utf-8"))["results"]["bindings"]:
        m = re.match(r"Point\(([\d.]+) ([\d.]+)\)", b["c"]["value"])
        if m: xy[b["code"]["value"].lstrip("0")] = (round(float(m[1]), 4), round(float(m[2]), 4))
    P, con = {}, defaultdict(list)
    for y in Y:
        n = norm(re.sub(r"\s*[()][^()]*[()]", "", y["שם_ישוב"])).strip(); nf = y["שם_נפה"].strip(); c = str(y["סמל_ישוב"]).strip().lstrip("0")
        if nf not in NAFA or len(n) < 3: continue
        if n == "תל אביב - יפו": n = "תל אביב-יפו"
        n = re.sub(r"\s*-\s*", "-", n); P.setdefault(key(n), {"n": n, "r": NAFA[nf], "xy": xy.get(c)})
        if (y.get("שם_מועצה") or "").strip() and c in xy: con[norm(y["שם_מועצה"]).strip()].append((NAFA[nf], *xy[c]))
    C = {}
    for n, L in con.items():
        if len(L) < 3: continue
        r = Counter(a for a, *_ in L).most_common(1)[0][0]; L = [a for a in L if a[0] == r]
        C[key(n)] = {"n": "מועצה אזורית " + n, "r": r, "xy": (round(sum(a[1] for a in L) / len(L), 4), round(sum(a[2] for a in L) / len(L), 4)), "c": 1}
    for n, (r, x, y) in COUNCIL.items(): C[key(n)] = {"n": "מועצה אזורית " + ("בקעת הירדן" if n == "ערבות הירדן" else n), "r": r, "xy": (x, y), "c": 1}
    P[key("טייבה")]["xy"] = (35.009, 32.266)      # two localities carry this name; the town is the one in the Sharon
    for a, n in ALIAS.items():
        if key(n) in P: P[key(a)] = P[key(n)]
    return P, C


def alt(names): return "|".join(re.escape(n).replace(r"\ ", r"[ \-]{1,3}") for n in sorted(names, key=len, reverse=True))


def main():
    P, C = gazetteer()
    q = r"(?![א-ת'\"])"
    reg = re.compile(r"(?:מ?ה?מועצ[הת]\s+ה?אזורית|מוא\"ז|מ\.א\.)\s+(?:ה)?(" + alt(C) + ")" + q)
    city = re.compile(r"(?:עיר[י]{1,2}ת|עירי[י]?ית|[הבלמ]?מועצ[הת]\s+ה?מקומית|[הבלמ]?מוע?צת\s+ה?עיר|[הול]{0,2}ועד[הת]\s+ה?מקומית\s+(?:לתכנון\s+(?:ו?ל?בני?י?ה|ולבני[י]?ה)\s*[,–-]?\s*)?|ראש\s+העיר)\s*[:,]?\s*(" + alt(P) + ")" + q)
    place = re.compile(r"(?<![א-ת])(?:[ובלמהכש]{0,3})(?:עיר|י?ישוב|יישוב|קיבוץ|מושב|מושבה|תושבי|התנחלות|מאחז|העיירה|נפת|בסיס|אוניברסיטת|מרינה)\s+\"?(" + alt(P) + ")" + q)
    bare = re.compile(r"(?<![א-ת\"'])(?:ו?[בלמהש]{0,2})(" + alt(b for b in BARE if key(b) in P or key(b) in {key(a) for a in ALIAS}) + ")" + q)
    R = [json.loads(l) for l in open(ROOT / "data/docs.jsonl", encoding="utf-8")]
    # areas named without a locality
    AREA = [(6, r"יהודה[ ,]+ו?ה?שומרון|איו\"ש|(?<![א-ת])יו\"ש|הגדה המערבית|[הב]שומרון(?![א-ת])|גוש עציון|בקעת הירדן"), (0, r"רמת הגולן|[הבלמ]גליל(?![א-ת])|עמק יזרעאל|גבול הצפון|קו העימות"), (5, r"[הבלמ]נגב(?![א-ת])|עוטף עזה|הערבה (?:התיכונה|הדרומית)|ערבה תיכונה")]
    AREA = [(r, re.compile(p)) for r, p in AREA]; gaza = re.compile(r"(?:חבל|רצועת) עזה|גוש קטיף")
    out, names, used, stat = {}, [], {}, Counter()
    CITE = re.compile(r"(?:\d{1,6}[-/]\d{2}(?:[-/]\d{2})?|פרשת|ע?ב?עניין|הלכת)[^;\n]{0,60}$"); ADDR = re.compile(r"(?:רח'|מ?רחוב|מ?שד'|מ?שדרות|ת\.?\"?ד\.?|טל'?|פקס|מיקוד|קומה|מגדל)\s?[^.;]{0,45}$"); AFTER = re.compile(r"[\s,.:|-]*(?:\d{5,7}|מיקוד|טלי?\s?(?:'|פון|:)|ת\.?\"?ד|פקס)")

    def code(p):
        k = p["n"]
        if k not in used: used[k] = len(names); names.append(p)
        return used[k]
    for r in R:
        if r["k"] == "jl": continue      # essays on Jewish law: the towns there are biblical or where a book was printed
        t = norm(r.get("text") or ""); title = norm(r["title"]); n, strong = Counter(), set()

        def hits(text, isTitle):
            seen = set()
            for rx, D, cue in ((reg, C, 1), (city, P, 1), (place, P, 1), (bare, P, 0)):
                for m in rx.finditer(text):
                    if any(s <= m.start(1) < e for s, e in seen): continue
                    p = D.get(key(m[1]))
                    if not p or (rx is place and key(m[1]) in STOP): continue
                    seen.add((m.start(1), m.end(1))); line0 = text.rfind("\n", 0, m.start()) + 1; raw, a, b = text[max(0, m.start() - 70):m.start()].replace("\n", " "), text[max(line0, m.start() - 110):m.start()], text[m.end():m.end() + 60].split("\n")[0]
                    if not isTitle:
                        # a cited ruling: a case number or "נ'" beside the name
                        if re.search(r"נ'\s*[^.;]{0,45}$", a) or re.match(r"[^.;,]{0,25}\sנ'", b) and re.search(r"\d{1,5}[/\-]\d{2}", a): continue
                        if CITE.search(a) or (CITE.search(raw) and not (r["k"] == "ap" and m.start() < 1800)) or ADDR.search(raw) or AFTER.match(text[m.end():m.end() + 30]): continue
                        if p["n"] == "ראשון לציון" and (m[0].startswith("ה") or re.match(r"\s*(?:ל?הרב|לשעבר|ו?הרב)", b)): continue
                        if re.search(r"אזור\s+$", a) and not cue: continue
                        if re.search(r"(?:הוצאת|דיקן)\s[^.;]{0,60}$", raw): continue      # where a book was printed; the list of deans who receive every draft bill
                        if not cue and re.search(r"(?:ה?שופט(?:ת)?|עו\"ד|ד\"ר|פרופ'|גב'|מר)\s+\S+\s*$", raw): continue      # a surname
                        if m[0] == "אילת" and re.match(r"\s+[א-ת]", b): continue      # a first name
                        if r["k"] == "hi" and not cue: continue      # scanned pages of the 1950s–60s: a misread word can look like a town
                        if re.search(r"(?:בית[ -]ה?משפט|בית[ -]ה?דין|ביהמ\"ש|בי\"ד|מחוזי|שלום|פ\"ד|פרקליטות|מחוז|משפחה|ת\"פ|מע\"מ)[^.;]{0,30}$", a[-45:]) and not cue: continue
                        if not cue and (re.search(r"(?:רח'|רחוב|שד'|שדרות|ת\"ד|דרך|טל'?|מיקוד|קומה|בית)\s[^.;]{0,30}$", a[-40:]) or re.match(r"\s*,?\s*(?:\d{5,7}|מיקוד|טל|ת\"ד)", b)): continue
                        if not cue and re.search(r"(?:\((?:מחוזי|שלום|עבודה)?\s*|[,\d]\s*)$", a[-12:]) and re.match(r"\s*\)", b): continue
                        if not cue and re.match(r"[^.;,]{0,25}\sנ'", b): continue
                    i = code(p); n[i] += 3 if isTitle else 1
                    if isTitle: strong.add(i)
                    # a party: the name stands in the heading of a court paper, as the authority itself
                    elif r["k"] == "ap" and cue and m.start() < 1800: strong.add(i); stat["party"] += 1
        hits(title, True); hits(t, False)
        ar = {}
        for g, rx in AREA:
            c = len(rx.findall(t)); s = bool(rx.search(title))
            if c or s: ar[g] = 2 if s or c >= 3 else 1
        rec = {"p": [[i, 2 if i in strong or (r["k"] != "ap" and c >= 3) else 1, c] for i, c in n.most_common()]}
        if ar: rec["a"] = ar
        if gaza.search(title + t): rec["z"] = 1
        if len(rec) > 1 or rec["p"]: out[r["id"]] = rec
    no = [p["n"] for p in names if not p["xy"]]
    json.dump({"reg": REG, "names": [[p["n"], p["r"], *(p["xy"] or (None, None)), p.get("c", 0)] for p in names], "docs": out}, open(ROOT / "data/places.json", "w", encoding="utf-8"), ensure_ascii=False)
    cnt = Counter(); rg = Counter()
    for d in out.values():
        for i, l, c in d["p"]: cnt[names[i]["n"]] += 1
        for g in {names[i]["r"] for i, l, c in d["p"]} | {int(x) for x in d.get("a", {})}: rg[REG[g]] += 1
    print(f"{len(out)} documents with a place · {sum(any(l == 2 for _, l, _ in d['p']) for d in out.values())} deal with one · {len(names)} places, {len(no)} without coordinates {no}")
    print(dict(rg)); print(cnt.most_common(70)); print("J&S:", [(p["n"], cnt[p["n"]]) for p in names if p["r"] == 6])


if __name__ == "__main__": main()
