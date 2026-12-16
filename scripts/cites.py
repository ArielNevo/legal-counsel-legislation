"""What a legal text cites: statutes with their sections, court cases, Attorney General guidelines and government decisions.

Statutes are found in two steps. learn() collects every full citation in the corpus ("חוק התכנון והבניה, התשכ"ה-1965") and builds a
dictionary of names. find_laws() then recognises each name wherever it appears, also without its year, always taking the longest name."""
import re
from collections import Counter, defaultdict

HEB = "א-ת"
YEAR = r"ה?ת[א-ת]{1,3}[\"״'׳”]{0,2}[א-ת]?[\"׳']?\s?[-–—־]?\s?\(?((?:18|19|20)\d\d)\)?"
KEY = r"(?:חוק|פקודת|תקנות|צו|כללי|אכרזת)"
FULL = re.compile(rf"(?<![{HEB}])[ושהכלבמ]{{0,3}}({KEY}(?:[-־ ]יסוד)?\s*:?\s+[^\n.;:\"“”]{{2,110}}?)(?:\s*\[[^\]]{{3,20}}\])?\s*,?\s+{YEAR}")
BASIC = ["הכנסת", "הממשלה", "השפיטה", "הצבא", "נשיא המדינה", "מקרקעי ישראל", "משק המדינה", "מבקר המדינה", "ירושלים בירת ישראל", "כבוד האדם וחירותו", "חופש העיסוק", "משאל עם",
         "ישראל - מדינת הלאום של העם היהודי"]
ALIAS = {"חוק העונשין": None, 'חסד"פ': "חוק סדר הדין הפלילי", "החסדפ": "חוק סדר הדין הפלילי"}
STOP_TAIL = re.compile(r"\s+(?:קובע|קובעת|קבע|אשר|הוא|היא|לפי|וכן|על פי|מיום|כפי|כי|שבו|בנוסח|בנוסחו|החל|להלן|תוקן|ובין|ולפי|וגם|הרי|אינו|יחול|חל)(?![א-ת]).*$")
QUOTES = str.maketrans({"״": '"', "”": '"', "“": '"', "׳": "'", "’": "'", "־": "-", "–": "-", "—": "-", " ": " "})
sq = lambda s: re.sub(r"\s+", " ", s or "").strip()


def clean(text):
    """one spelling for quotation marks and dashes; length is kept, so offsets stay true"""
    return (text or "").translate(QUOTES)


SPELL = [("לענייני ", "לעניני "), ("לעניינים", "לענינים"), ("מוזאונ", "מוזיאונ"), ("אומנות", "אמנות"), ("בטחון", "ביטחון"), ("פרעון", "פירעון"), ("גימלא", "גמלא"), ("אשה", "אישה"), ("מינהל", "מנהל"), ("תיכנון", "תכנון"),
         ("נוהלי", "נהלי"), ("כלי יריה", "כלי היריה"), ("סדר דין ", "סדר הדין "), ("סדרי דין ", "סדרי הדין "), ("עותומנ", "עותמנ"), ("פדיקור", "פדיקור")]


def name_key(n):
    """spelling variants of one statute share a key: brackets, the article, doubled letters and a few words that are written in two ways"""
    n = sq(re.sub(r"[\[\]{}(]*\s*נוסח (?:חדש|משולב)\s*[\[\]{})]*|\[[^\]]*\]", " ", clean(n))).replace('"', "").replace("'", "")
    n = re.sub(r"^חוק[- ]יסוד\s*:?\s*", "חוק יסוד ", n)
    n = re.sub(r"\(\s*(?:הוראת שעה|תיקון[^)]*)\s*\)", " ", n)
    n = sq(re.sub(r"[^א-ת0-9() ]", " ", n)) + " "
    for a, b in SPELL: n = n.replace(a, b)
    n = n.replace("יי", "י").replace("וו", "ו")
    w = n.split()
    return " ".join(w[:1] + [re.sub(r"^(\(?)ה(?=[א-ת]{2})", r"\1", x) for x in w[1:]])


def trim(n):
    n = sq(clean(n)).strip(" ,-")
    n = STOP_TAIL.sub("", n)
    return n.strip(" ,-")


POINT = {"זה", "זו", "אחר", "חדש", "הנל", 'הנ"ל', "האמור", "כאמור", "אלו", "אלה", "הרשות", "המוצע", "המוצעות", "המוצעים", "העיקרי", "העיקריות", "המקורי", "הקיים", "הקיימות", "המתקן", "פורסם", "מקנה", "נתוני", "החדש", "האם", "לא", "או", "אשר"}
ORDER = re.compile(r"צו (?:ל?פתיחת הליכים|מעצר|הגנה|מינהלי|מנהלי|עיכוב|הקפאת|מבחן|התפיסה|מניעה|ירושה|כינוס|פינוי|הריסה|חיפוש|על[- ]תנאי|לפתיחת|הבאה|ביניים|הרחקה)")


def learn(texts, least=2):
    """{key: {"name", "year", "docs"}} for every statute that at least `least` documents cite in full"""
    docs, names, years = Counter(), defaultdict(Counter), defaultdict(Counter)
    for t in texts:
        seen = set()
        for m in FULL.finditer(clean(t)):
            n = trim(m[1])
            # a second statute inside the capture: keep the part after the last key word
            inner = [x.start() for x in re.finditer(rf"(?<![{HEB}])[ולב]?{KEY}(?=[ -])", n)]
            if len(inner) > 1 and inner[-1] > 8: n = re.sub(r"^[ולב](?=" + KEY + ")", "", n[inner[-1]:])
            if not 2 <= len(n.split()) <= 14 or n.count("(") != n.count(")"): continue
            k = name_key(n)
            if len(k) < 7: continue
            names[k][n] += 1; years[k][m[2]] += 1
            if k not in seen: docs[k] += 1; seen.add(k)
    D = {k: {"name": names[k].most_common(1)[0][0], "year": years[k].most_common(1)[0][0], "docs": c} for k, c in docs.items() if c >= least}
    for b in BASIC: D[name_key("חוק יסוד: " + b)] = {"name": f"חוק־יסוד: {b}", "year": None, "docs": 0}
    D[name_key("חוק יסוד: ישראל - מדינת הלאום של העם היהודי")]["name"] = "חוק־יסוד: ישראל – מדינת הלאום של העם היהודי"
    # a name cut in the middle ("חוק הגנת", "חוק התרבות") is the beginning of a much more common one
    for k in list(D):
        longer = max((D[x]["docs"] for x in D if x.startswith(k + " ") and not x[len(k) + 1:].startswith("(")), default=0)
        if longer and D[k]["docs"] < .4 * longer and D[k]["year"]: del D[k]
    # words that only point at a statute, and orders of a court
    for k in list(D):
        w = D[k]["name"].split()
        if len(w) > 1 and (w[1].strip(",") in POINT or w[-1] in {"לא", "או", "וכי", "של", "את", "על", "עם", "כי"} or ORDER.match(D[k]["name"])): del D[k]
    return D


WORD = re.compile(r"[א-ת0-9()\"']+")
ITEM = r"\d{1,3}(?!\d)[א-ת]{0,2}\d?(?:\s?\([^)\s]{1,4}\))*"                # one section number; items must be separated, or a long list takes forever
SEC = re.compile(rf"סעי(?:ף|פים|פי)\s*(?:קטן\s*)?({ITEM}(?:\s*(?:,\s*ו-?|,|ו-?|עד|או|-)\s*{ITEM})*)\s*(?:רבתי\s*)?(?:ל|של\s+|ב|מ)$")
NUM = re.compile(r"(?<![\d(])(\d{1,3}[א-ת]{0,2}\d?)(?![\d)])")
START = re.compile(rf"(?<![{HEB}])([ושהכלבמ]{{0,3}}){KEY}(?=[ -])")


def find_laws(text, D):
    """{key: [mentions, {section: count}, first offset]}"""
    t = clean(text); out = {}
    for m in START.finditer(t):
        s = m.end(1); window = t[s:s + 130].split("\n")[0]
        toks, ends = [], []
        for w in WORD.finditer(window.replace("-", " ").replace(":", " ")):
            toks.append(w[0]); ends.append(w.end())
            if len(toks) == 15: break
        best = None
        for n in range(len(toks), 1, -1):
            k = name_key(" ".join(toks[:n]))
            if k in D: best = (k, ends[n - 1]); break
        if not best: continue
        k = best[0]; r = out.setdefault(k, [0, Counter(), s]); r[0] += 1
        back = SEC.search(t[max(0, s - 90):s] if not m[1] else t[max(0, s - 90 - len(m[1])):s])
        if back:
            for x in NUM.findall(back[1]): r[1][x] += 1
    return out


COURT = r"בג\"ץ|דנג\"ץ|ע\"א|רע\"א|דנ\"א|ע\"פ|רע\"פ|דנ\"פ|בש\"פ|עע\"מ|עע\"ם|בר\"מ|בר\"ם|עת\"מ|עת\"ם|ע\"ע|ע\"ב|ב\"ש|בש\"א|עש\"מ|ת\"א|ת\"פ|ת\"צ|ת\"מ|תמ\"ש|ה\"פ|עמ\"נ|סע\"ש|ס\"ע|ע\"ר|דב\"ע|עב\"ל|עס\"ק|בע\"מ|רעב\"ס|בר\"ע|על\"ע|ע\"מ|ו\"ע|מ\"ח|א\"ב|ע\"ח|תנ\"ז|תנ\"ג|פר\"ק|חדל\"ת|ע\"ש"
CASE = re.compile(rf"(?<![{HEB}\"])[ובלמשהכ]{{0,2}}-?({COURT})\s*(?:\([^)]{{2,18}}\)\s*)?(\d{{1,6}}(?:[-/]\d{{1,4}}){{1,3}})")
NAME = re.compile(r"^\s*(?:\([^)]{2,18}\)\s*)?[\"']?([^\n;:()\[\]]{2,90}?\s+נ['׳]\s+[^\n;:()\[\],.]{2,70})")


def find_cases(text):
    """{"בג"ץ 3345/18": [mentions, Counter(names)]}"""
    t = clean(text); out = {}
    for m in CASE.finditer(t):
        num = m[2]
        if not re.fullmatch(r"\d{1,6}[-/]\d{2,4}|\d{2,6}-\d{2}-\d{2,4}|\d{1,6}/\d{2}(?:-\d+)?|\d{2}/\d{1,3}-\d{1,4}", num): continue
        if re.fullmatch(r"\d{1,6}-\d{2}", num): num = num.replace("-", "/")
        kind = m[1].replace('עע"ם', 'עע"מ').replace('בר"ם', 'בר"מ').replace('עת"ם', 'עת"מ')
        if kind == 'בע"מ' and not re.fullmatch(r"\d{2,5}/\d{2}", num): continue
        r = out.setdefault(f"{kind} {num}", [0, Counter()]); r[0] += 1
        n = NAME.match(t[m.end():m.end() + 190])
        if n and len(n[1]) > 8:
            x = sq(re.split(r",\s*(?:פ\"ד|פסקה|נבו|תק-|ניתן)|\s+פ\"ד\b|\s+\d", n[1])[0]).strip(" ,-\"'")
            if " נ' " in x and not re.search(COURT, x): r[1][x] += 1
    return out


GOV = re.compile(r"החלט(?:ת|ות)\s+(?:ה?ממשלה)\s*(?:מס(?:פר|')?\.?\s*)?(\d{1,4})(?!\d|[./]\d)")


def find_gov(text):
    return Counter(GOV.findall(clean(text)))


def find_guidelines(text, numbers):
    """numbers of Attorney General guidelines that the text names, only next to the word that says so"""
    t, out = clean(text), Counter()
    for m in re.finditer(r"(?<![\d./])(\d{1,2}\.\d{3,5})[א-ת]?(?![\d./])", t):
        if m[1] in numbers and re.search(r"הנחי[יה]|ההנחיות|קובץ", t[max(0, m.start() - 160):m.end() + 60]): out[m[1]] += 1
    return out
