"""One record per published item, from the source listings and the extracted texts → data/docs.jsonl, data/laws.json, data/cases.json.

Every field says where it came from:  source = the official listing,  text = rules over the document's text,  ocr = recognised scan.
Nothing is written by a language model: summaries, questions and conclusions are sentences copied from the document."""
import importlib, json, os, re, sys
from collections import Counter, defaultdict
from datetime import datetime
from zoneinfo import ZoneInfo
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import cites, ocrfix, topics  # noqa: E402
dl = importlib.import_module("01_download")
sq = cites.sq
TZ = ZoneInfo("Asia/Jerusalem")
PAGES = {"opinions": "legal-opinions-attorney-general", "guidelines": "legal-advisor-guidelines", "historical": "historical-instructions", "appearances": "attorney_general_of_israel_index", "jewish": "legislative-opinion", "supports": "test-servies"}
KIND = {"opinions": "op", "guidelines": "gl", "historical": "hi", "appearances": "ap", "jewish": "jl", "supports": "su", "memos": "me"}
MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"]
MON = "|".join(MONTHS + ["מרס"])
read = lambda p: json.load(open(os.path.join(ROOT, p), encoding="utf-8"))


TODAY = __import__("datetime").date.today().isoformat()


def day(s):
    """the listing keeps local midnight as UTC, so the date is read in Israel's clock"""
    if not s: return None
    d = datetime.fromisoformat(s.replace("Z", "+00:00")).astimezone(TZ).date()
    return d.isoformat() if 1948 <= d.year <= 2027 else None


def dates(t):
    """[(position, YYYY-MM-DD or YYYY-MM)] as printed"""
    out = []
    for m in re.finditer(rf"(?<!\d)(?:(\d{{1,2}})\s*[בל]?-?\s*)?[בל]?({MON})\s*,?\s*((?:19|20)\d\d)(?!\d)", t):
        mo = MONTHS.index("מרץ" if m[2] == "מרס" else m[2]) + 1
        out.append((m.start(), f"{m[3]}-{mo:02d}" + (f"-{int(m[1]):02d}" if m[1] and 1 <= int(m[1]) <= 31 else "")))
    for m in re.finditer(r"(?<![\d./])(\d{1,2})[./](\d{1,2})[./]((?:19|20)\d\d|\d\d)(?![\d./])", t):
        y = int(m[3]); y = y if y > 99 else (2000 + y if y < 40 else 1900 + y)
        if 1 <= int(m[2]) <= 12 and 1 <= int(m[1]) <= 31: out.append((m.start(), f"{y}-{int(m[2]):02d}-{int(m[1]):02d}"))
    return sorted(out)


def norm(t):
    t = re.sub("[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4-\u05c7\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\xad]", "", t or "").replace("ð", "נ").replace("׳׳", '"')
    t = re.sub(r"(?m)^\s*PAGE\s*\d*\s*$|NOTEREF _Ref\d+ \\h\s*|\bPAGE\b(?: \d+)?", "", t)
    t = re.sub(r"DOCPROPERTY\s+\S+\s*(?:\\\*\s*MERGEFORMAT)?", "", t)
    t = re.sub(r"(?<=[א-ת])''(?=[א-ת])", '"', t)
    t = re.sub(r"\)([A-Za-z][^()\n]{1,60})\(", r"(\1)", t)
    # two fonts of the guidelines lost their dash and their final tsadi
    t = re.sub(r"(?<=[םןךףץ])ב(?=\s)", " –", t); t = re.sub(r"(?<=[א-ת\")] )ב(?= [א-ת\"(])", "–", t)
    t = re.sub(r"(?<![א-ת])([ושהכלבמ]{0,3}יוע)(?= ה?משפטי)", r"\1ץ", t)
    return re.sub(r"\n{2,}", "\n", re.sub(r"[ \t]{2,}", " ", t)).strip()


# some files draw a bracket in the direction of reading, so ")תיקון מס' 46(" is written for "(תיקון מס' 46)"
REV = re.compile(r"(?<![(\[])\)(?=[^\s().,;:])([^()\n]{0,160}?)(?<![\s])\((?=[\s.,;:\-–)\]]|$)", re.M)
def brackets(t):
    for _ in range(2): t = REV.sub(r"(\1)", t)
    return t


class Tsadi:
    """a word that nearly always ends with ץ elsewhere, and here lost it; and two words that lost the space between them"""
    def __init__(self, texts):
        C = Counter(w for t in texts for w in re.findall(r"[א-ת]{3,}", t))
        self.W = {w[:-1] for w, n in C.items() if w[-1] == "ץ" and n >= 12 and len(w) > 3 and n >= 6 * max(C[w[:-1]], 1)}
        self.n = self.s = 0; self.C, self.memo = C, {}

    def split(self, w):
        if w in self.memo: return self.memo[w]
        out, best = w, 0
        if self.C[w] <= 2 and len(w) >= 8 and not any(self.C[w[k:]] >= 2 for k in (1, 2, 3) if set(w[:k]) <= set("ושהכלבמ")):
            for i in range(2, len(w) - 2):
                a, b = w[:i], w[i:]
                if b[0] in "םןךףץ" or a[-1] in "כמנפצ" and len(a) > 2: continue
                m = min(self.C[a] if len(a) > 2 else (900 if a in ("של", "על", "את", "כל", "לא", "או", "כי", "אם", "זה", "גם", "בו", "לו") else 0), self.C[b])
                if m > best and m >= 60: out, best = a + " " + b, m
        self.memo[w] = out
        return out

    def __call__(self, t):
        def f(m):
            if m[0] in self.W: self.n += 1; return m[0] + "ץ"
            if len(m[0]) >= 8:
                x = self.split(m[0]); self.s += x != m[0]; return x
            return m[0]
        return re.sub(r"(?<![א-ת\"'])[א-ת]{3,}(?![א-ת\"'])", f, re.sub(r"(?<=[א-ת][םןךףץ])(?=[א-ת]{2})", " ", t))


def files_meta(kind, s):
    return [f.get("DisplayName") or "" for f in (s["Data"].get("Document") or s["Data"].get("file") or s["Data"].get("File") or [])]


def cut(s, n):
    s = sq(s)
    if len(s) <= n: return s
    w = s[:n]; e = max(w.rfind(". "), w.rfind("? "), w.rfind("; "))
    return w[:e + 1] if e > .55 * n else w.rsplit(" ", 1)[0].rstrip(" ,;:-–") + "…"


SIGN = re.compile(r"עו\"ד$|^ב\"כ|בכבוד רב|בברכה|^היום|^העתק|^נחתם|^ירושלים,|^תאריך|^\W*$")
END = re.compile(r"^(?:[\dא-ת]{1,3}[.)]\s*)?(?:לסיכום|סיכום(?:ם של דברים| הדברים| ומסקנות)?|סוף דבר|סיכומם של דברים|אחרית דבר|מסקנ(?:ה|ות)|המסקנה|אשר על כן|לאור (?:כל )?האמור|נוכח (?:כל )?האמור|מכל האמור|על יסוד (?:כל )?האמור|העולה מן המקובץ|הנה כי כן|בסיכומו של דבר|סיכומו של דבר|לפיכך, ?(?:ולאור|עמדת|לעמדת))")
EMPTY = re.compile(r"כפוף לשינויי|מרכז מידע|אתר אינטרנט|www\.|ליתן דעתו לעמדת|מתבקש (?:בית המשפט|בזאת)|לקבל את הערעור\.?$")


def conclusion(t):
    """the closing paragraph that sums up, copied as it stands"""
    P = t.split("\n"); n = len(P)
    for i in range(n - 1, int(n * .35), -1):
        if not END.match(P[i].strip()): continue
        out = []
        for p in P[i:i + 5]:
            p = p.strip()
            if SIGN.search(p) and out: break
            if len(p) >= 60 and not EMPTY.search(p): out.append(p)
            if sum(map(len, out)) > 420: break
        if out: return cut(" ".join(out), 900)
    return ""


POS = re.compile(r"(?:^|(?<=[.;:]\s)|(?<=\n))([^.\n]{0,160}(?:עמדת(?:ו|ה)? (?:של )?(?:ה?יוע(?:ץ|צת)|המשנה|המדינה|היועמ\"ש)[^.\n]{0,60}(?:היא|הינה|כי|לפיה)|לעמדת ה?יוע(?:ץ|צת)|היועצת? המשפטית? לממשלה (?:סבור|סבורה|בדעה))[^\n]{40,500}?[.](?=\s|$))")


def position(t):
    for m in POS.finditer(t):
        s = sq(m[1])
        if len(s) > 90: return cut(s, 700)
    return ""


def first_par(t, skip=0, least=80):
    for p in t[skip:].split("\n"):
        p = p.strip()
        if len(p) >= least and not re.search(r"\.{5,}|…{2,}|_{6,}", p) and len(re.findall("[א-ת]", p)) > .6 * len(p.replace(" ", "")) and not re.match(r"(?:לתשומת|לכבוד|הנדון|סימוכין|טל|רח)", p): return p
    return ""


ROLE = re.compile(r"ה?משנה ליוע|יועצ|משפט|מנהל|ממונה|סגן|סגנית|ראש|ממשלה|מערך|מחלק|נספח|גורם|סיכום|ייעוץ")
def people(s):
    """names of signatories, without titles and roles"""
    out = []
    for p in re.split(r",|\(|\)| - |–|;|\bו(?=[א-ת]+ [א-ת]+)", s or ""):
        p = sq(re.sub(r"עו\"ד|עו״ד|ד\"ר|פרופ'|הגב'|מר\b|גב'|\.", " ", p)).strip(" -")
        if 2 <= len(p.split()) <= 4 and not ROLE.search(p) and re.fullmatch(r"[א-ת'\"\- ]+", p): out.append(p)
    fix = {"גלי בהרב - מיארה": "גלי בהרב-מיארה", "קרן דהרי - בן-נון": "קרן דהרי-בן נון"}
    return list(dict.fromkeys(fix.get(p, p) for p in out))


# ------------------------------------------------------------------ guidelines
def guideline(r, d, t):
    r["no"] = (d.get("InstructionNumber") or "").strip()
    head = t[:1400]; r["title"] = sq(re.sub(r"^\d{1,2}\.\d{3,4}\s*[-–]?\s*(?=[א-ת])", "", r["title"]))
    r["no"] = {"41003": "4.1003"}.get(r["no"], r["no"])
    m = re.search(r"מספר הנחיה:?\s*([\d.]+)\s*(?:\(([^)]{3,40})\))?", head)
    r["old_no"] = re.findall(r"\d{2}\.\d{3}", m[2]) if m and m[2] else []
    if m and not r["no"] and re.fullmatch(r"\d{1,2}\.\d{3,4}\.?", m[1]): r["no"] = m[1].strip(".")
    if r["no"] and "." not in r["no"]: r["no"] = ""
    end = m.end() if m else 0
    if m:
        ds = [x for _, x in dates(head[:m.start()])]
        ds += [f"{y}-{MONTHS.index('מרץ' if mo == 'מרס' else mo) + 1:02d}" for mo, y in re.findall(rf"(?m)^({MON}) ((?:19|20)\d\d)$", head[end:end + 160])]
        ds = sorted(set(x for x in ds if "1960" < x < "2027"))
        if ds: r["first"], r["updates"] = ds[0], ds[1:]
    r["date"] = day(d.get("InstructionDate")) or (r.get("updates") or [None])[-1] or r.get("first")
    r["date_src"] = "source" if d.get("InstructionDate") else "text"
    r["topic"], r["issues"] = [sq(x) for x in d.get("Topics") or []], [sq(x) for x in d.get("Issues") or []]
    r["topic"] = ["משפט מנהלי" if x == "משפטי מנהלי" else x for x in r["topic"]]
    body = t[end:]; i = body.find(r["title"][:22]); body = body[i + len(r["title"]):] if 0 <= i < 400 else body
    goal = re.search(r"(?:מטרת ה?הנחיה|מטרתה של הנחיה|הנחיה זו (?:עוסקת|מתווה|באה|נועדה|קובעת|מסדירה|מבהירה))[^\n]{40,700}", body)
    r["sum"] = cut(goal[0] if goal and goal.start() < 3500 else first_par(body), 420)
    r["concl"] = conclusion(t)


def historical(r, d, t):
    m = re.match(r"\s*([\d.]+\d)([א-ת](?=\s))?\s*(.+)", r["title"])
    if m: r["no"], r["title"] = m[1] + (m[2] or ""), sq(m[3])
    else:
        x = re.search(r"(\d{2}\.\d{3}|\b\d\.\d{4})", t[:900]); r["no"] = x[1] if x else ""
    r["title"] = sq(re.sub(r"^[-–: ]+", "", r["title"]))
    r["date"], r["date_src"] = day(d.get("Date")), "source"
    r["removed"] = bool(re.search(r"הוסרה מקוב|הוחלפה בהנחי|קוב\S? היסטורי|קוב\S? הסטורי", t[:700]))
    r["sum"] = "" if r["ocr"] else cut(first_par(t, 150), 360)


def opinion(r, d, t):
    r["dept"] = [re.sub(r"^המחלקה ל", "", sq(x)) for x in d.get("Departments") or []]
    r["signed_raw"], r["signed"] = sq(d.get("Signatory")), people(d.get("Signatory"))
    r["date"], r["date_src"] = day(d.get("OpinionDate")), "source"
    r["title"] = sq(re.sub(r"\)([^()]*)\(", r"(\1)", r["title"]))
    m = re.search(r"(?m)^(?:[\dא-ת]{1,2}[.)]\s*)?(?:תמצית(?: חוות הדעת| המסקנות| מנהלים)?|תקציר|עיקרי הדברים)\s*:?\s*$\n((?:[^\n]+\n?){1,4})", t)
    r["sum"] = cut(m[1], 520) if m else cut(re.sub(r"^\d{1,2}[.)] ?", "", first_par(t[max(0, t.find("\n", 200)):], 0, 110)), 420)
    r["concl"] = conclusion(t)


# the case number printed on the attached file is not the one in the listing (compared for all 289, these four read by hand)
OTHER_FILE = {"ap-attorney_general_of_israel_2": 'ת"א 46456-07-15', "ap-attorney_general_of_israel_20": 'ע"א 7927/14', "ap-attorney_general_of_israel_19": 'ע"א 3714/16', "ap-attorney_general_of_israel_11": "עניין של חלוקת חיסכון פנסיוני"}
ABOUT = re.compile(r"(?:עמדת|לעמדת|עמדתו של|עמדתה של|בעמדת|מעמדת|עמדה מטעם)\s+(?:של\s+)?(?:ב\"כ\s+)?(?:ה?יוע(?:ץ|צת) המשפטית? לממשלה|היועמ\"ש)")
WEIGH = re.compile(r"מקובל|מצטרפ|מסכי|סבור|לקבל|לדחות|דוח(?:ה|ים)|אין בידי|אין לקבל|שותפ|עולה בקנה אחד|תומכ|תמכ|כפי שציין|כפי שהבהיר|בדומה לעמד|מקבל|אימצ|לאמץ|בהתאם לעמד|משקל|נכונה|הצדק|יפים|מחזק")


def ruling(t):
    """what the published ruling says about the position, in its own words"""
    out = []
    for p in cites.clean(t).split("\n"):
        for x in re.split(r"(?<=[.?!])\s+(?=[א-ת\"(])", p):
            if 60 <= len(x) <= 700 and ABOUT.search(x) and WEIGH.search(x): out.append(sq(x))
    return [cut(x, 520) for x in out[-4:]]


def appearance(r, d, t, V, rt):
    r["date"], r["date_src"] = day(d.get("date")), "source"
    q = sq((d.get("description") or {}).get("DescriptionBlankTextString") or "")
    m = re.search(r"ה?פרקליט(?:/ה|ים|ה|ות|/ית)?\s*ה?מטפל(?:/ת|ים|ת|ות)?\s*:?\s*(.*)$", q)
    r["counsel"] = sq(m[1]).strip(" .") if m else ""
    q = q[:m.start()] if m else q
    r["q"] = sq(re.sub(r"^(?:ה?שאלה|ה?סוגיה|ה?סוגייה|ה?שאלות) ה?משפטי(?:ת|ות)\s*:?\s*", "", q))
    r["tags"] = [V["field"].get(c, "") for c in d.get("field") or []]
    c = cites.find_cases(r["title"]); r["case"] = next(iter(c), "")
    h = cites.clean(t[:1500])
    x = re.search(r"ב?בית[- ]ה?(?:משפט|דין) (העליון|ה?מחוזי(?: ב?מרכז(?:[- ]לוד)?| ב?(?:תל[- ]אביב(?:[- ]יפו)?|ירושלים|חיפה|נצרת|באר[- ]שבע))?|הארצי לעבודה|ה?אזורי לעבודה(?: ב?(?:תל[- ]אביב(?:[- ]יפו)?|ירושלים|חיפה|נצרת|באר[- ]שבע))?|ה?שלום(?: ב?[א-ת]+(?:[- ][א-ת]+)?)?|לענייני משפחה|לעניינים מ(?:י)?נהליים)", h)
    if x: r["court"] = court(x[1])
    elif re.match(r"בג|דנ|ע\"א|רע|עע\"מ|ע\"פ|בר\"מ|בש\"פ", r["case"]): r["court"] = "בית המשפט העליון"
    r["sum"], r["concl"] = cut(r["q"], 520), conclusion(t)
    r["pos"] = position(t)
    if rt: r["rul"], r["rul_q"] = True, ruling(rt); r["rul_end"] = conclusion(rt)
    if r["id"] in OTHER_FILE: r["other_file"] = OTHER_FILE[r["id"]]


def court(x):
    if "עליון" in x: return "בית המשפט העליון"
    if "עבודה" in x: return "בית הדין הארצי לעבודה" if "ארצי" in x else "בית הדין האזורי לעבודה"
    if "משפחה" in x: return "בית המשפט לענייני משפחה"
    if "מחוזי" in x or "מנהליים" in x or "מינהליים" in x: return "בית משפט מחוזי"
    return "בית משפט השלום"


def jewish(r, d, t, V):
    r["tags"] = [V["topic"].get(c, "") for c in d.get("topic") or []]
    r["sub"] = [V["sub_topic"].get(str(int(c)), "") for c in d.get("sub_topic") or [] if str(c).isdigit()]
    head = t[:900]; ds = [x for p, x in dates(head) if "1975" < x < "2027"]
    r["date"], r["date_src"] = (ds[0] if ds else None), "text"
    a = re.search(r"(?m)^(?:מאת:?\s*)?((?:ד\"ר|עו\"ד|הרב|פרופ'|הרב ד\"ר)\s+[א-ת'\"\-]+(?: [א-ת'\"\-]+){1,3})\s*[*\d]*$", cites.clean(head))
    if a: r["author"] = sq(a[1])
    body = t[a.end():] if a else t[200:]
    r["sum"], r["concl"] = cut(first_par(body, 0, 90), 460), conclusion(t)


# ------------------------------------------------------------------ support tests
GOAL = re.compile(r"(?:^|\n)[^\n]{0,14}(?:מטרת (?:ה?תמיכה|ה?מבחנים|ה?פעילות)[^\n:]{0,30}|מטר(?:ה|ות)(?: התמיכה)?(?![א-ת])|הפעילות הנתמכת(?![א-ת])|נושאים? נתמכים?(?![א-ת])|התחומים הנתמכים)\s*[:\-–]?\s*\n?([^\n]{50,700})")
AIM = re.compile(r"(?:^|\n|\. )([^\n.]{0,60}(?:מטרת (?:ה?תמיכה|ה?מבחנים|מבחנים אלה|מבחן זה)|(?:התמיכה|מבחנים אלה|המבחנים)[^\n.]{0,40}(?:נועד|מיועד))[^\n]{30,600})")
NOISE = re.compile(r"עיצב:[^\n]{0,60}?נק'|מעוצב:[^\n]*")
NOT_GOAL = re.compile(r"^\W*\d{1,2}\)\s*(?:אם|קופת|בית|הגוף|הבקשה|לבקשה|המבקש)|^\W*(?:\(?\d{1,2}\)\s*)?(?:המוסד|מוסד הציבור)[^.]{0,40}(?:הינו|הוא|אינו|מבקש)|^\W*(?:\([א-ת\d]\)\s*|[א-ת]\.\s*)?(?:ועדת ה?תמיכות|הוועדה|הועדה|בבואה|[\"״][^\"״]{2,60}[\"״]\s*[–,-]|\d{0,3}\s*מבחן התמיכה פורסם|פרוט חשבונות|כל שינוי|[\W\d]+$)|\.{8}|תדון ב(?:מתן|עניין|ענין)|כל שיקולי")
def goal_of(c):
    """the sentence in which the test says what the support is for; nothing when the rules find only procedure"""
    c = NOISE.sub(" ", c)
    for rx in (GOAL, AIM):
        for m in rx.finditer(c):
            g = m[1].strip()
            if rx is GOAL and (g.endswith(":") or len(g) < 90): g += " " + " ".join(c[m.end():m.end() + 900].strip().split("\n")[:4])
            g = re.sub(r"^\s*\d{1,2}[א-ת]?\.\s+", "", re.sub(r"^(?:היא|הינה|הן)\s+", "", g))
            g = re.split(r"\s\d{1,2}[א-ת]?\.\s*(?=תנא|הגדר|תחומי|פעילות|פעילויות|הפעיל|סוג|ועד|אמות|מסגרת|אופן|עקרונ|חלוק|התקצ|תקציב|היקף|במבחנים|הזכא|גובה|שיעור)", g)[0]
            g = re.split(r"\s\d{0,3}\s*(?:מבחן התמיכה|המבחן|המבחנים) פורסמ?", g)[0]
            if len(g) > 45 and not NOT_GOAL.search(g): return cut(g, 420)
    return ""


def support(r, d, t, V):
    r["office"] = [V["office"].get(c, "") for c in d.get("office") or []]
    r["stype"] = V["stype"].get((d.get("type") or ["1"])[0], "")
    r["date"], r["date_src"] = day(d.get("date")), "source"
    c = cites.clean(t); h = c[:6000]
    c = re.sub(r"\(\s*תיקון\s*:?\s*י\"פ[^)]{3,60}\)|(?<!\d)\d{1,2} (?:ס\"ח|י\"פ|ק\"ת) [^\n]{4,160}?(?:עמ' ?\d+\.?)(?:; [^\n;]{3,60}?עמ' ?\d+\.?)*", " ", c)
    pub = []
    for m in re.finditer(r"(תיקון[^;\n]{0,60}?)?פורסם ב?-?י\"פ\s*([\d]{3,5})[^;]{0,40}?\(?(\d{1,2}\.\d{1,2}\.\d{2,4})", h):
        x = [y for y in dates(m[3]) if y[1] <= TODAY]; pub += [(x[0][1], int(m[2]), bool(m[1]))] if x else []      # a date that has not come yet is a misreading
    pub = sorted(set(pub))
    if pub: r["first"], r["gazette"], r["updates"] = pub[0][0], pub[0][1], sorted({p[0] for p in pub[1:]})
    m = re.search(r"תקנ(?:ה|ות) תקציבי(?:ת|ות)\s*(?:מס(?:פר|'))?\s*:?\s*([\d][\d\-. ,ו]{5,40}\d)", c)
    if m: r["budget"] = sq(m[1])
    m = re.search(r"תחילת(?:ם|ו) של (?:מבחנים|תיקון|מבחן)[^\n]{0,120}", c); ds = dates(m[0]) if m else []
    if ds: r["start"] = ds[-1][1]
    yrs = sorted({int(y) for y in re.findall(r"(?<!\d)(20[0-3]\d)(?!\d)", re.sub(r"התש\S+|נגיף[^,]*19", "", r["title"])) if 2000 < int(y) < 2031})
    if yrs: r["years"] = [yrs[0], yrs[-1]]
    r["goal"] = goal_of(c)
    m = re.search(r"אוכלוסיי?ת ה?יעד[^\n:]{0,40}:?\s*\n?([^\n]{12,400})", c); r["target"] = cut(m[1], 260) if m else ""
    m = re.search(r"(?:תנאי סף|תנאים (?:מקדמיים|להגשת|לתמיכה|לקבלת)[^\n:]{0,40}|תנאי זכאות)[^\n]{0,80}\n?((?:[^\n]{20,600}\n?){1,4})", c); r["terms"] = cut(m[1], 620) if m else ""
    r["amend"] = bool(re.match(r"\s*(?:תיקו[ןנ]|הארכת)", r["title"]))
    r.update(topics.support_tags(r["title"], r["goal"] + " " + r["target"], c, r["office"]))
    r["sum"] = r["goal"]


# ------------------------------------------------------------------ legislation site
TY = {"ראשית": "תזכיר חוק", "משנה": "טיוטת תקנות", "תמיכה": "טיוטת מבחן תמיכה", "נוהל": "טיוטת נוהל"}


def memo(x):
    """the listing's own words; whether it is still open for comments is for the reader's clock to say"""
    lines = [sq(l) for l in x["text"].split("\n") if sq(l)]; title = sq(x["title"])
    r = {"id": "me-" + x["id"], "k": "me", "title": title, "url": "https://www.tazkirim.gov.il/s/legislativeworkactivity/" + x["id"], "files": [{"u": u, "e": "", "ok": True, "n": ""} for u in x.get("files") or []], "ocr": False}
    meta = next((l for l in lines if re.search(r"\d{1,2}/\d{1,2}/\d{4}\|", l)), "")
    m = re.search(r"(\d{1,2})/(\d{1,2})/(\d{4})\|", meta)
    if m: r["date"], r["date_src"] = f"{m[3]}-{int(m[2]):02d}-{int(m[1]):02d}", "source"
    m = re.search(r"([\d,]+)\s*הערות", meta); r["notes"] = int(m[1].replace(",", "")) if m else 0
    m = re.search(r"([\d,]+)\s*צפיות", meta); r["views"] = int(m[1].replace(",", "")) if m else 0
    r["mtype"] = TY[x["ty"][0]] if x.get("ty") else "תזכיר חוק" if title.startswith("תזכיר") else "טיוטת תקנות"
    r["short"] = any("זמן הפצה מקוצר" in l for l in lines)
    m = re.search(r"(?:פתוח להערות|נסגר להערות)[^|]*?(\d{1,2})/(\d{1,2})/(\d{4})(?: בשעה (\d{1,2}:\d\d))?", " ".join(lines))
    if m: r["until"] = f"{m[3]}-{int(m[2]):02d}-{int(m[1]):02d}"
    skip = re.compile(r"^(?:להורדת|לדף |זמן הפצה|פתוח להערות|נסגר להערות|עוד\.\.\.|פחות|[-.]$)")
    body = [l for l in lines if l not in (title, meta) and not skip.match(l)]
    r["sum_full"] = "\n".join(body); r["sum"] = cut(" ".join(body), 460)
    return r


GOAL = re.compile(r"(?:^|\n)\s*(?:[א-ת\d]{1,2}[.)]\s*)?(?:מטרת (?:ה?חוק|ה?תזכיר|ה?תקנות|ה?צו)?[^\n]{0,40}|מטרתו של [^\n]{0,50}|(?:עיקרי|תמצית|תוכן)[^\n]{0,50}|הצורך ב[^\n]{0,40})[:,]?[^\n]{0,60}\n+((?:[^\n]{30,}\n?){1,3})")


# published without a title; the words below are the headings printed on the files themselves, read by hand
TITLES = {"hi-historical-instructions-28021": 'דירקטורים, מנהלים כלליים ויו"ר דירקטוריון בחברות ממשלתיות לאור תיקון מס\' 6 לחוק החברות הממשלתיות', "hi-historical-instructions-28020": "סוגיית ניגוד עניינים לפי חוק החברות הממשלתיות מול ההסדר הקבוע בפקודת החברות",
          "hi-historical-instructions-21854c": "אכיפת הוראות חוק שירות המדינה (סיוג פעילות מפלגתית ומגבית כספים) על רשויות ציבוריות הכלולות בתוספת לחוק, על ידי נציב שירות המדינה", "hi-historical-instructions-28016a": "מינוי דירקטורים מטעם המדינה בחברות ממשלתיות: שיקולי שרים, איסור מינויים פוליטיים, מינוי חברי מרכז מפלגה כדירקטורים",
          "hi-historical-instructions-28016b": "מינוי דירקטורים מטעם המדינה בחברות ממשלתיות (המשך ההנחיה)", "hi-historical-instructions-21779": "תעמולת בחירות: מימון התעמולה על־ידי גוף מבוקר", "hi-historical-instructions-21926": "מניעת יציאתם מישראל של אנשים אשר עלולים לפגוע בביטחון המדינה",
          "su-of-17012021": "חוות דעת למניעת ניגוד עניינים לשרה לנושאים אסטרטגיים"}


def main():
    V, F = read("data/vocab.json"), read("data/files.json")
    R, seen_sha, dup = [], {}, []
    fix = ocrfix.Fixer(os.path.join(ROOT, ".cache/text"), norm)
    tsadi = Tsadi(norm(json.load(open(os.path.join(ROOT, ".cache/text", f), encoding="utf-8"))["text"]) for f in sorted(os.listdir(os.path.join(ROOT, ".cache/text"))) if f[:2] in ("op", "gl", "ap", "su", "jl", "me"))
    for kind in ("opinions", "guidelines", "historical", "appearances", "jewish", "supports"):
        seen = Counter()
        for s in read(f"data/sources/{kind}.json")["results"]:
            i = dl.rec_id(kind, s); seen[i] += 1
            if seen[i] > 1: i += f"-{seen[i]}"
            d = s["Data"]; k = KIND[kind]; parts, rul, files, ocr, pages, names = [], [], [], False, 0, files_meta(kind, s)
            for n, (u, e) in enumerate(dl.files_of(kind, s)):
                fid = i + (f"-f{n + 1}" if n else ""); p = os.path.join(ROOT, ".cache/text", fid + ".json")
                isr = k == "ap" and bool(re.search(r"פסק|ספק הדין", names[n])); files.append({"u": u, "e": e, "ok": fid in F and "file" in F[fid], "n": names[n], "r": isr})
                if os.path.exists(p):
                    with open(p, encoding="utf-8") as fh: x = json.load(fh)
                    tx = norm(x["text"]); o = bool(x["info"].get("ocr")); ocr |= o; pages += x["info"].get("pages") or 0
                    if tx: (rul if isr else parts).append(brackets(fix(tx) if o else tsadi(tx)))
            t, rt = "\n".join(parts), "\n".join(rul)
            r = {"id": i, "k": k, "title": sq(norm(d.get("Title") or d.get("title") or d.get("headline"))), "files": files, "ocr": ocr, "pages": pages, "text": t,
                 "url": f"https://www.gov.il/he/departments/dynamiccollectors/{PAGES[kind]}" + (f"?skip=0" if k in ("op", "gl") else "")}
            {"op": lambda: opinion(r, d, t), "gl": lambda: guideline(r, d, t), "hi": lambda: historical(r, d, t), "ap": lambda: appearance(r, d, t, V, rt), "jl": lambda: jewish(r, d, t, V), "su": lambda: support(r, d, t, V)}[k]()
            if not r["title"]: r["title"], r["own_title"] = TITLES.get(i, ""), True
            if i == "su-of-17012021": r.update(k="op", dept=["משפט ציבורי-מינהלי"], misplaced=True, sum=cut(first_par(t, 250, 120), 420)); [r.pop(x, 0) for x in ("pop", "act", "body", "area", "goal", "target", "terms", "office", "stype")]
            if rt: r["rul_at"] = len(t) + 1; r["text"] = t + "\n" + rt
            sha = F.get(i, {}).get("sha")
            if sha and sha in seen_sha and seen_sha[sha]["k"] == k and seen_sha[sha].get("title") == r["title"]:
                seen_sha[sha].setdefault("also", []).append(i); dup.append((i, seen_sha[sha]["id"])); continue
            if sha: seen_sha.setdefault(sha, r)
            R.append(r)
    p = os.path.join(ROOT, "data/sources/tazkirim.json")
    if os.path.exists(p):
        for x in read("data/sources/tazkirim.json"):
            r = memo(x); parts = []
            for n in range(6):
                q = os.path.join(ROOT, ".cache/text", f"{r['id']}" + (f"-f{n + 1}" if n else "") + ".json")
                if os.path.exists(q):
                    with open(q, encoding="utf-8") as fh: j = json.load(fh)
                    if j["text"] and not j["info"].get("error"): parts.append((fix if j["info"].get("ocr") else tsadi)(norm(j["text"]))); r["pages"] = r.get("pages", 0) + (j["info"].get("pages") or 0); r["ocr"] |= bool(j["info"].get("ocr"))
            r["full"] = bool(parts); r["text"] = "\n".join(([r["sum_full"]] if not parts or len(" ".join(parts)) < 400 or r["ocr"] else []) + parts)
            if len(r["sum"]) < 60 and parts:
                m = GOAL.search(parts[0]); r["sum"] = cut(m[1] if m else first_par(parts[0], 0, 90), 460)
            R.append(r)
    print("records", len(R), Counter(r["k"] for r in R), "duplicates merged", len(dup))

    # ---------------- citations
    D = cites.learn([r["text"] for r in R if not r["ocr"]])
    num = {r["no"] for r in R if r["k"] in ("gl", "hi") and r.get("no")}; allnum = {re.sub(r"[א-ת]$", "", n) for n in num if "." in n}
    cname = defaultdict(Counter)
    for r in R:
        L = cites.find_laws(r["title"] + "\n" + r["text"], D)
        r["laws"] = [[k, n, dict(s.most_common(12))] for k, (n, s, _) in sorted(L.items(), key=lambda x: -x[1][0])]
        C = cites.find_cases(r["text"]); own = r.get("case")
        r["cases"] = [[c, n] for c, (n, _) in sorted(C.items(), key=lambda x: -x[1][0]) if c != own]
        for c, (_, nm) in C.items(): cname[c].update(nm)
        g = cites.find_guidelines(r["text"], allnum); mine = re.sub(r"[א-ת]$", "", r.get("no") or "")
        r["gl"] = [x for x, _ in g.most_common() if x != mine and x not in (r.get("old_no") or [])]
        r["gov"] = [x for x, _ in cites.find_gov(r["text"]).most_common(8)]
        r["fields"], r["fields_src"] = topics.fields(r, D)
    # ---------------- current guideline ↔ its historical versions, by the number printed in brackets or the same number
    byno = defaultdict(list)
    for r in R:
        if r["k"] == "hi" and r.get("no"): byno[re.sub(r"[א-ת]$", "", r["no"])].append(r["id"])
    for r in R:
        if r["k"] == "gl":
            r["older"] = list(dict.fromkeys(x for n in [r["no"]] + r["old_no"] for x in byno.get(n, [])))
    newer = defaultdict(list)
    for r in R:
        for x in r.get("older") or []: newer[x].append(r["id"])
    for r in R:
        if r["id"] in newer: r["newer"] = newer[r["id"]]
    with open(os.path.join(ROOT, "data/docs.jsonl"), "w", encoding="utf-8") as fh:
        for r in R: fh.write(json.dumps({k: v for k, v in r.items() if v not in (None, "", [], {})}, ensure_ascii=False) + "\n")
    json.dump(D, open(os.path.join(ROOT, "data/laws.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    json.dump({c: n.most_common(1)[0][0] for c, n in cname.items() if n}, open(os.path.join(ROOT, "data/cases.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    json.dump({"dup": dup, "ocr": fix.report(), "tsadi": tsadi.n, "spaces": tsadi.s}, open(os.path.join(ROOT, "data/enrich.json"), "w", encoding="utf-8"), ensure_ascii=False)
    # ---------------- coverage
    for k in KIND.values():
        S = [r for r in R if r["k"] == k]
        if S: print(k, len(S), {f: sum(bool(r.get(f)) for r in S) for f in ("text", "date", "sum", "concl", "pos", "rul", "rul_q", "rul_end", "other_file", "q", "court", "author", "signed", "updates", "older", "newer", "goal", "target", "budget", "first", "start", "pop", "act", "body", "laws", "cases", "gl", "fields", "ocr", "until", "full") if any(r.get(f) for r in S)})
    print("fields", Counter(f for r in R for f in r["fields"]).most_common(), "none", sum(not r["fields"] for r in R))


if __name__ == "__main__": main()
