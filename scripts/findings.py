"""The series of findings in the analysis tab → docs/data/findings.json (called by 05_build_site_data.py)

Every number is computed here from the documents. Each finding says what was counted, what it does not show, and where to check it.
go = {"p": state of the analysis tab} | {"only": search filter} | {"view": tab}
"""
import statistics
from collections import Counter
from itertools import combinations

nf = lambda n: f"{n:,}"
pct = lambda a, b: round(100 * a / b)


def build(R, by, L, vocab, places, short, yr, days):
    out = []
    def add(theme, title, text, rows, how, limit, go, unit="", color="--c1", kind="bars"): out.append({"th": theme, "t": title, "x": text, "rows": rows, "how": how, "limit": limit, "go": go, "u": unit, "c": color, "kind": kind})
    me, gl, ap, su = by["me"], by["gl"], by["ap"], by["su"]
    LAWM, GUI, COURT, SUP, ALL = "תהליך החקיקה", "ההנחיות", "בתי המשפט", "מבחני התמיכה", "לרוחב המאגר"

    # 1 · shortened time for comments
    Y = [y for y in sorted(short) if y >= 2018 and short[y][1] >= 20]; S = {y: pct(*short[y]) for y in Y}; hi, lo = max(Y, key=S.get), min(Y, key=S.get); a, b = sum(short[y][0] for y in Y), sum(short[y][1] for y in Y)
    cv = sum(bool(r.get("short")) and yr(r) == 2020 and "קורונה" in r["title"] + (r.get("text") or "") for r in me)
    add(LAWM, f"כ־{pct(a, b)}% מההצעות הופצו להערות בזמן מקוצר", f"מאז {Y[0]} סומנו כך {nf(a)} מתוך {nf(b)} תזכירים וטיוטות. השיעור משתנה מאוד בין השנים: {S[hi]}% ב־{hi}, לעומת {S[lo]}% ב־{lo}.",
        [[str(y), S[y]] for y in Y], "הסימון \"הפצה בזמן מקוצר\" באתר החקיקה, מחולק במספר ההצעות של אותה שנה.", f"הסימון אינו מסביר למה הזמן קוצר. ב־2020, {cv} מתוך {short[2020][0]} ההצעות שזמנן קוצר הזכירו את הקורונה.", {"view": "memos"}, "%", "--c7", "cols")
    # 2 · comments gather around a few proposals
    N = sorted((r.get("notes") or 0 for r in me if yr(r) >= 2020), reverse=True); k = len(N) // 10; sh = pct(sum(N[:k]), sum(N)); z = sum(x == 0 for x in N)
    add(LAWM, "רוב ההערות של הציבור מתרכזות במעט הצעות", f"עשירית מההצעות שפורסמו מאז 2020 קיבלו {sh}% מכל ההערות. ההצעה האמצעית קיבלה {nf(round(statistics.median(N)))}, ו־{pct(z, len(N))}% לא קיבלו אף הערה.",
        [["עשירית מההצעות", sh], ["כל השאר", 100 - sh]], f"מספר ההערות שרשום באתר החקיקה ל־{nf(len(N))} הצעות, מהגבוה לנמוך.", "נספרות רק הערות שנרשמו באתר. ארגונים יכולים להגיש עמדה גם במכתב. לפני 2020 הרישום חלקי, ולכן השנים האלה לא נכללו.", {"p": "tool=table&k=me&y0=2020&cols=d,t,nt,un&sort=nt"}, "%", "--c7")
    # 3 · guidelines nobody refers to
    ref = Counter(g for r in R for g in r.get("gl") or [] if g != r.get("no")); no = sorted({r["no"] for r in gl if r.get("no")}); zero = sum(ref[n] == 0 for n in no); top = Counter({n: ref[n] for n in no}).most_common(5)
    title = {r["no"]: r["title"] for r in gl if r.get("no")}
    add(GUI, f"ל־{pct(zero, len(no))}% מההנחיות אין הפניה מאף מסמך אחר במאגר", f"{nf(zero)} מתוך {nf(len(no))} הנחיות ממוספרות. מנגד, חמש הנחיות מרכזות {nf(sum(n for _, n in top))} הפניות.",
        [[f"{n} {title[n]}" if len(title[n]) < 42 else f"{n} {title[n][:42].rsplit(' ', 1)[0]}…", c] for n, c in top], "מספרי ההנחיות שזוהו בטקסט של כל המסמכים.", "הנחיה שלא מפנים אליה כאן עדיין בתוקף, ומשמשת בעבודה שוטפת שלא מתפרסמת.", {"view": "guides"}, "", "--c2")
    # 4 · when the guidelines were last updated
    last = [max([*(r.get("updates") or []), r.get("date") or ""])[:4] for r in gl]; last = [int(x) for x in last if x]; D = Counter(y // 10 * 10 for y in last); old = sum(y < 2010 for y in last)
    add(GUI, f"{pct(old, len(last))}% מההנחיות לא עודכנו מאז 2010", f"ב־{nf(old)} מתוך {nf(len(last))} הנחיות העדכון האחרון שרשום על המסמך קדם לשנת 2010.", [[f"שנות ה־{d}", n] for d, n in sorted(D.items())],
        "התאריך המאוחר ביותר שרשום על כל הנחיה, בין שהוא תאריך הפרסום ובין שהוא תאריך עדכון.", "הנחיה ישנה אינה בהכרח מיושנת. חלק מהעדכונים אולי לא נרשמו על המסמך.", {"p": "tool=table&k=gl&cols=no,t,d,f&sort=old"}, "", "--c2", "cols")
    # 5 · continuity with the historical file
    c = sum(bool(r.get("older")) for r in gl)
    if c: add(GUI, f"ל־{nf(c)} הנחיות עדכניות יש כאן גם נוסח היסטורי", f"אפשר להשוות את הנוסח של היום לנוסח שקדם לו, לפעמים מלפני 50 שנה. אלה {pct(c, len(gl))}% מההנחיות העדכניות.", [["עם נוסח היסטורי", c], ["בלי נוסח היסטורי", len(gl) - c]],
            "המספר הישן שמודפס על ההנחיה, מול מספרי ההנחיות בקובץ ההיסטורי.", "קישור לא נוצר כשהמספר הישן אינו רשום או לא נקרא היטב בסריקה.", {"view": "guides"}, "", "--c2")
    # 6 · many proposals, few guidelines
    F = {f: (sum(f in r["fields"] for r in me), sum(f in r["fields"] for r in gl)) for f in vocab["fields"]}; gap = sorted((f for f in F if F[f][0] >= 30), key=lambda f: (F[f][1] / F[f][0], -F[f][0]))[:5]
    add(ALL, "תחומים עם הרבה הצעות חקיקה ומעט הנחיות", "; ".join(f"{f}: {nf(F[f][0])} תזכירים וטיוטות, ו{'הנחיה אחת' if F[f][1] == 1 else '־' + nf(F[f][1]) + ' הנחיות' if F[f][1] else 'אין הנחיות'}" for f in gap[:3]) + ".",
        [[f"{f} (הנחיות: {F[f][1]})", F[f][0]] for f in gap], "לכל תחום: מספר התזכירים והטיוטות מול מספר ההנחיות העדכניות. נכללו תחומים עם 30 הצעות ומעלה.", "הנחיות עוסקות בעיקר בעבודת הרשויות, ולכן פער אינו בהכרח חיסרון. אפשר לראות בו נקודת פתיחה למחקר.", {"p": "tool=build&r=f&c=k"}, "", "--c7")
    # 7 · fields that go together
    n = len(R); one = Counter(f for r in R for f in r["fields"]); two = Counter(c for r in R for c in combinations(sorted(r["fields"]), 2)); lift = sorted(((c * n / one[a] / one[b], c, a, b) for (a, b), c in two.items() if c >= 25), reverse=True)[:5]
    add(ALL, "תחומים שנפגשים באותם מסמכים יותר מהצפוי", f"{lift[0][2]} ו{lift[0][3]} מופיעים יחד ב־{nf(lift[0][1])} מסמכים, פי {lift[0][0]:.1f} ממה שהיה צפוי לו התחומים לא היו קשורים.", [[f"{a} + {b}", round(x, 1)] for x, c, a, b in lift],
        "מספר המסמכים המשותפים, חלקי המספר הצפוי לפי שכיחות כל תחום. נכללו זוגות עם 25 מסמכים ומעלה.", "חלק מהתחומים זוהו אוטומטית לפי מילים, וזה יכול להגדיל את החפיפה.", {"p": "tool=build&r=f&c=f"}, "", "--c4")
    # 8 · the same few statutes
    T = Counter(x[0] for r in R for x in r.get("laws") or []); s = pct(sum(v for _, v in T.most_common(10)), sum(T.values())); lw = Counter(vocab["laws"][x] for l in L if l["k"] != "su" for x in l.get("l", [])).most_common(5)
    add(ALL, f"עשרה חיקוקים מרכזים {s}% מהאזכורים", f"{nf(len(vocab['laws']))} חיקוקים נזכרים בשני מסמכים לפחות. מחוץ למבחני התמיכה, {lw[0][0]} מוביל עם {nf(lw[0][1])} מסמכים.", [[a, b] for a, b in lw], "כל חיקוק נספר פעם אחת בכל מסמך שמזכיר אותו. בתרשים נכללו עד שמונת החיקוקים המרכזיים של כל מסמך, בלי מבחני התמיכה.", "חיקוק שנזכר בקיצור או בלי שמו עלול שלא להיספר.", {"view": "links"})
    # 9 · the country
    reg = Counter(); src = {}; pl = {l["id"]: l for l in L}
    for l in L:
        for g in l.get("rg", []): reg[g] += 1; src.setdefault(g, Counter())[l["k"]] += 1
    NAME = {"su": "מבחני תמיכה", "me": "תזכירים וטיוטות", "ap": "עמדות בבתי המשפט", "op": "חוות דעת", "gl": "הנחיות", "hi": "הנחיות היסטוריות"}; t = reg.most_common(1)[0][0]; js = vocab["regions"].index("יהודה ושומרון"); ms = [(NAME[k], v) for k, v in src[js].most_common(2)]
    add(ALL, f"אזור ה{vocab['regions'][t]} נזכר ביותר מסמכים מכל אזור אחר", f"{nf(reg[t])} מסמכים מזכירים מקום בו. את יהודה ושומרון מזכירים {nf(reg[js])} מסמכים, בעיקר {ms[0][0]} ({ms[0][1]}) ו{ms[1][0]} ({ms[1][1]}).", [[vocab["regions"][g], v] for g, v in reg.most_common()],
        "שמות של יישובים, רשויות ואזורים שזוהו בטקסט לפי ההקשר. כתובות, שמות של בתי משפט ופסקי דין מצוטטים לא נספרו.", "זה מספר המסמכים שמזכירים מקום, ולא מספר הפניות שהגיעו ממנו. המאגר לא כולל פניות של אזרחים.", {"p": "tool=map"}, "", "--c1")
    # 10 · length
    W = {k: round(statistics.median(len(r["text"].split()) for r in by[k] if r.get("text"))) for k in ("gl", "me", "su", "op", "ap")}; o = sorted(W, key=W.get)
    add(COURT, f"עמדה לבית המשפט ארוכה פי {round(W['ap'] / W['gl'])} מהנחיה", f"באורך החציוני: {nf(W['ap'])} מילים בעמדה, ו־{nf(W['gl'])} בהנחיה. לכן כדאי להתחיל בעמדות מהשאלה המשפטית ומהסיכום.", [[NAME[k], W[k]] for k in reversed(o)], "חציון מספר המילים במסמכים שיש להם טקסט מלא.", "עמדה כוללת לפעמים גם כותרות, נספחים או את פסק הדין עצמו.", {"p": "tool=build&r=k"}, " מילים", "--c4")
    # 11 · positions by year
    A = Counter(yr(r) for r in ap); ys = [y for y in range(2017, max(A) + 1)]; m = max(ys, key=lambda y: A[y]); e = ys[-2]
    add(COURT, "מספר העמדות שפורסמו ירד", f"ב־{m} פורסמו {A[m]} עמדות, וב־{e} פורסמו {A[e]}.", [[str(y), A[y]] for y in ys], "תאריך העמדה, מתוך המסמך או מהרשימה הרשמית.", f"זו ירידה בפרסום, ולא בהכרח במספר העמדות שהוגשו. שנת {ys[-1]} עוד לא הסתיימה.", {"p": "tool=build&r=tg&c=y&k=ap&y0=2017"}, "", "--c4", "cols")
    # 12 · support tests by year
    C = Counter(yr(r) for r in su); p0, p1 = range(2010, 2020), range(2020, max(C)); a, b = sum(C[y] for y in p0) / 10, sum(C[y] for y in p1) / len(p1)
    add(SUP, f"מאז 2020 מתפרסמים פי {b / a:.1f} יותר מבחני תמיכה בשנה", f"{round(b)} בממוצע לשנה, לעומת {round(a)} בעשור הקודם.", [[str(y), C[y]] for y in range(2010, max(C) + 1)], "תאריך הפרסום ברשימה הרשמית.", f"ייתכן שמבחנים ישנים ירדו מהרשימה עם השנים. שנת {max(C)} עוד לא הסתיימה.", {"p": "tool=build&r=of&c=dec&k=su"}, "", "--c6", "cols")
    # 13 · whom the tests name
    P = Counter(x for r in su for x in r.get("pop") or []); ar = sum("פריפריה" in (r.get("area") or []) or "תושבי הפריפריה" in (r.get("pop") or []) for r in su); few = [x for x in P.most_common() if x[0] != "ציבור רחב"]
    add(SUP, f"{pct(ar, len(su))}% ממבחני התמיכה מתייחסים לפריפריה", f"{nf(ar)} מתוך {nf(len(su))} מבחנים. הקבוצות שנזכרות הכי הרבה הן {few[0][0]} ({few[0][1]}) ו{few[1][0]} ({few[1][1]}).", [[a, b] for a, b in few[:8]], "מילים שמתארות אוכלוסייה או אזור בטקסט של המבחן.", "המספרים הם של מבחנים ולא של כסף. קבוצה יכולה לקבל תמיכה גם במבחן שלא מזכיר אותה.", {"p": "tool=build&r=po&c=of&k=su"}, "", "--c6")
    return out
