/* The research tab: one row of filters over five tools (cross-table, comparison, map, findings, research table). Everything is counted in the browser. */
import {$, $$, esc, nf, many, fmtDate, load, KIND, oneOf, csvText, download, copy} from "./util.js?v=5";
import {columns, responsive} from "./charts.js?v=5";
import * as map from "./map.js?v=5";
let C, D, V, st = {}, box, ids = [], docs = null, FACTS = [];
/** the title and the opening line of each tool; the tools themselves are sub-tabs of the page */
const TOOLS = {
  findings: ["מה המספרים מראים?", "תובנות שחושבו מהמסמכים. מתחת לכל אחת אפשר לפתוח את ההסבר איך היא חושבה ומה היא לא מוכיחה."],
  build: ["ניתוח לפי בחירה", "בוחרים שני היבטים, למשל תחום ומשרד, ומקבלים טבלה. לחיצה על מספר פותחת את המסמכים שמאחוריו."],
  compare: ["השוואה בין שתי קבוצות", "שני תחומים, שני אזורים או שני עשורים זה מול זה."],
  map: ["מפת הארץ", "אילו יישובים, רשויות ואזורים נזכרים במסמכים."],
  table: ["טבלת מחקר", "בוחרים אילו מסמכים ואילו עמודות, ומורידים קובץ שנפתח ב־Excel."],
};
const DEF = {tool: "build", k: "", f: "", rg: "", y0: "", y1: "", r: "f", c: "k", m: "n", all: "", dim: "f", a: "", b: "", z: "", pl: "", lv: "", cols: "d,k,t,f", sort: "new", th: ""};
const asc = (a, b) => (a < b ? -1 : a > b ? 1 : 0), yr = d => C.year(d);
/** the aspects a document can be counted by. g: the matching filter of the search page */
const DIM = {
  k: {n: "סוג המסמך", v: d => [d.k], s: v => KIND[v].label, o: (a, b) => Object.keys(KIND).indexOf(a) - Object.keys(KIND).indexOf(b)},
  f: {n: "תחום"}, l: {n: "חיקוק", v: d => (d.l || []).map(i => V.laws[i])}, rg: {n: "אזור בארץ"}, pl: {n: "יישוב או רשות"},
  dec: {n: "עשור", v: d => yr(d) ? [Math.floor(yr(d) / 10) * 10] : [], s: v => `שנות ה־${v}`, o: asc, y: v => [+v, +v + 9]}, y: {n: "שנה", v: d => yr(d) ? [yr(d)] : [], s: String, o: asc, y: v => [+v, +v]},
  mt: {n: "סוג ההצעה (תזכירים)"}, of: {n: "משרד (מבחני תמיכה)"}, ac: {n: "תחום פעילות (מבחני תמיכה)"}, po: {n: "אוכלוסייה (מבחני תמיכה)"}, bo: {n: "סוג הגוף (מבחני תמיכה)"},
  ct: {n: "ערכאה (עמדות)"}, tg: {n: "נושא (עמדות ומשפט עברי)"}, ch: {n: "פרק (הנחיות)"}, dp: {n: "מחלקה (חוות דעת)"}, sg: {n: "חתימה (חוות דעת)"},
};
const vals = (g, d) => DIM[g].v ? DIM[g].v(d) : C.valsOf[g](d), name = (g, v) => DIM[g].s ? DIM[g].s(v) : v;
const opts = (list, cur, first) => (first === undefined ? "" : `<option value="">${first}</option>`) + list.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(cur) ? " selected" : ""}>${esc(t)}</option>`).join("");
const dims = (cur, first) => opts(Object.entries(DIM).map(([g, x]) => [g, x.n]), cur, first), pc = (a, b) => b ? Math.round(100 * a / b) : 0;
const keep = (o = st) => { const p = new URLSearchParams(); for (const [k, v] of Object.entries(o)) if (v !== "" && v !== undefined && DEF[k] !== undefined && String(v) !== DEF[k]) p.set(k, v); return p.toString(); };
const set = (o, {docsToo = false} = {}) => { Object.assign(st, o); if (!docsToo) docs = null; C.setParam(keep()); draw(); };
function count(g, list = ids) { const m = new Map(); for (const i of list) for (const v of vals(g, D[i])) m.set(v, (m.get(v) || 0) + 1); return m; }
/** the same choice as filters of the search page, or null when the search page cannot say it */
function asFilter(parts) {
  const f = {}; let y = [+st.y0 || 0, +st.y1 || 0], ok = true;
  for (const [g, v] of [["k", st.k], ["f", st.f], ["rg", st.rg], ...parts]) {
    if (v === "" || v === undefined) continue;
    if (DIM[g].y) { const [a, b] = DIM[g].y(v); y = [Math.max(a, y[0]), Math.min(b, y[1] || 9999)]; } else if (f[g] && f[g][0] !== v) ok = false; else f[g] = [v];
  }
  if (y[0] || y[1]) f.y = y; return ok ? f : null;
}

export async function start(c) {
  C = c; D = c.D; V = c.V; box = $("#analysis");
  const [M, F, T] = await Promise.all([load("map.json"), load("findings.json"), load("stats.json")]); st.F = F; FACTS = T.insights; map.init(c, M, {set, showDocs, get st() { return st; }, get ids() { return ids; }});
  box.addEventListener("click", click); box.addEventListener("change", change); show(c.param);
}
/** the address decides what is shown */
export function show(p) { const F = st.F, q = new URLSearchParams(p || ""); st = {F}; for (const k in DEF) st[k] = q.get(k) ?? DEF[k]; if (!TOOLS[st.tool]) st.tool = "build"; for (const k of ["r", "dim"]) if (!DIM[st[k]]) st[k] = DEF[k]; if (st.c !== "none" && !DIM[st.c]) st.c = DEF.c; docs = null; draw(); }

/** another tool on the same documents: the filters stay */
export const tool = t => set({...DEF, ...Object.fromEntries(["k", "f", "rg", "y0", "y1"].map(k => [k, st[k]])), tool: t});

function draw() {
  $("#an-h1").textContent = TOOLS[st.tool][0]; $("#an-lede").textContent = TOOLS[st.tool][1];
  const focus = document.activeElement?.id; ids = [];
  D.forEach((d, i) => { const y = yr(d); if ((!st.k || d.k === st.k) && (!st.f || C.valsOf.f(d).includes(st.f)) && (!st.rg || C.valsOf.rg(d).includes(st.rg)) && (!st.y0 || y >= +st.y0) && (!st.y1 || (y && y <= +st.y1))) ids.push(i); });
  const ys = [...new Set(D.map(yr))].filter(Boolean).sort((a, b) => b - a).map(y => [y, y]), on = st.k || st.f || st.rg || st.y0 || st.y1;
  box.innerHTML = `${st.tool === "findings" ? "" : `<div class="an-bar" role="group" aria-label="על אילו מסמכים"><label>מקור<select id="an-k" data-st="k">${opts(Object.entries(KIND).map(([k, x]) => [k, x.label]), st.k, "הכול")}</select></label><label>תחום<select id="an-f" data-st="f">${opts(V.fields.map(x => [x, x]), st.f, "הכול")}</select></label>${st.tool === "map" ? "" : `<label>אזור בארץ<select id="an-rg" data-st="rg">${opts(V.regions.map(x => [x, x]), st.rg, "הכול")}</select></label>`}
    <label>משנת<select id="an-y0" data-st="y0">${opts(ys, st.y0, "ההתחלה")}</select></label><label>עד<select id="an-y1" data-st="y1">${opts(ys, st.y1, "היום")}</select></label>${on ? `<button type="button" class="link" data-act="reset">ניקוי</button>` : ""}<b class="num" role="status">${many(ids.length, "מסמך אחד", "מסמכים")}</b></div>`}
  <div id="an-main"></div><div id="an-docs"></div>`;
  if (!ids.length && st.tool !== "findings") $("#an-main").innerHTML = `<p class="notice">אין מסמכים שמתאימים לכל הבחירות. אפשר להרחיב את השנים, או לבטל אחת מהן.</p>`;
  else ({build, compare, map: () => map.draw($("#an-main")), findings, table})[st.tool]();
  if (docs) drawDocs(); if (focus) document.getElementById(focus)?.focus({preventScroll: true});
}

/* ---------- 1. any aspect against any other ---------- */
const START = [["אילו תחומים מופיעים בכל מקור", "r=f&c=k"], ["איך השתנו התחומים של התזכירים", "r=f&c=dec&k=me&m=c"], ["אילו חיקוקים נזכרים בעמדות בבתי המשפט", "r=l&c=ct&k=ap"], ["אילו משרדים תומכים באילו קבוצות", "r=of&c=po&k=su"], ["מי חתם על חוות דעת, ובאיזה תחום", "r=sg&c=f&k=op"], ["אילו מקורות מזכירים כל אזור בארץ", "r=rg&c=k"], ["אילו תחומים נפגשים", "r=f&c=f"]];
let cells = [];
function build() {
  const two = st.c !== "none", same = two && st.c === st.r, R = count(st.r), K = two ? count(st.c) : new Map(), order = (g, m) => DIM[g].o ? [...m].sort((a, b) => DIM[g].o(a[0], b[0])) : [...m].sort((a, b) => b[1] - a[1]);
  let rows = order(st.r, R), cols = order(st.c === "none" ? "k" : st.c, K); const nr = rows.length, nc = cols.length, max = 14;
  if (!st.all) rows = DIM[st.r].o === asc ? rows.slice(-max) : rows.slice(0, max);
  cols = DIM[st.c]?.o === asc ? cols.slice(-10) : cols.slice(0, 8);
  const at = new Map(); if (two) for (const i of ids) { const rv = vals(st.r, D[i]), cv = vals(st.c, D[i]); for (const a of rv) for (const b of cv) { const k = a + "\u0001" + b; if (!at.has(k)) at.set(k, []); at.get(k).push(i); } }
  cells = []; const top = [...R].sort((a, b) => b[1] - a[1])[0], covered = ids.filter(i => vals(st.r, D[i]).length).length, big = Math.max(...rows.map(r => r[1]), 1);
  const val = (n, r, c) => st.m === "r" ? pc(n, R.get(r)) + "%" : st.m === "c" ? pc(n, K.get(c)) + "%" : nf(n);
  const cell = ([r], [c]) => { if (same && r === c) return `<td class="muted" aria-label="אותו ערך">·</td>`; const L = at.get(r + "\u0001" + c) || []; if (!L.length) return `<td><span class="muted">–</span></td>`; const p = L.length / (st.m === "r" ? R.get(r) : K.get(c)); cells.push({t: `${name(st.r, r)} · ${name(st.c, c)}`, L, f: asFilter([[st.r, r], [st.c, c]])}); return `<td><button type="button" data-cell="${cells.length - 1}" style="--p:${Math.round(Math.min(.56, p * .9) * 100)}%" aria-label="${esc(name(st.r, r))}, ${esc(name(st.c, c))}: ${val(L.length, r, c)}${st.m === "n" ? (L.length === 1 ? " מסמך" : " מסמכים") : `, ${many(L.length, "מסמך אחד", "מסמכים")}`}">${val(L.length, r, c)}</button></td>`; };
  const line = ([r, n]) => { cells.push({t: name(st.r, r), L: ids.filter(i => vals(st.r, D[i]).includes(r)), f: asFilter([[st.r, r]])}); return cells.length - 1; };
  $("#an-main").innerHTML = `<section class="fig"><h2>${esc(DIM[st.r].n)}${two ? ` לפי ${esc(DIM[st.c].n)}` : ""}</h2>
    <div class="an-bar in"><label>שורות<select id="an-r" data-st="r">${dims(st.r)}</select></label><label>עמודות<select id="an-c" data-st="c">${dims(st.c)}<option value="none"${two ? "" : " selected"}>בלי עמודות</option></select></label>${two ? `<label>בכל תא<select id="an-m" data-st="m">${opts([["n", "מספר המסמכים"], ["r", "אחוז מהשורה"], ["c", "אחוז מהעמודה"]], st.m)}</select></label>` : ""}</div>
    ${rows.length ? `<p class="an-say">${top ? `הערך השכיח ביותר הוא <b>${esc(name(st.r, top[0]))}</b>, ב־${nf(top[1])} מסמכים (${pc(top[1], ids.length)}% מהמסמכים שנבחרו). ` : ""}${covered < ids.length ? `ל־${nf(ids.length - covered)} מסמכים אין ערך בהיבט הזה, והם לא נספרו.` : ""}</p>
    ${two ? `<div class="tscroll" tabindex="0" role="region" aria-label="טבלת הניתוח" style="max-height:none"><table class="q heat"><thead><tr><th scope="col">${esc(DIM[st.r].n)}</th><th scope="col">סך הכול</th>${cols.map(([c]) => `<th scope="col">${esc(name(st.c, c))}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr><th scope="row">${esc(name(st.r, r[0]))}</th><td><button type="button" class="plain" data-cell="${line(r)}" aria-label="${esc(name(st.r, r[0]))}, סך הכול ${nf(r[1])}">${nf(r[1])}</button></td>${cols.map(c => cell(r, c)).join("")}</tr>`).join("")}</tbody></table></div>`
      : `<ul class="hb">${rows.map(r => `<li><button type="button" data-cell="${line(r)}"><span>${esc(name(st.r, r[0]))}</span><span class="t" style="width:${Math.max(1, 100 * r[1] / big)}%"></span><span class="num">${nf(r[1])}</span></button></li>`).join("")}</ul>`}
    <p class="src-note">${[nr > rows.length && `מוצגות ${rows.length} שורות מתוך ${nf(nr)}.`, two && nc > cols.length && `מוצגות ${cols.length} עמודות מתוך ${nf(nc)}.`, "מסמך יכול להיספר בכמה שורות ובכמה עמודות. לחיצה על מספר פותחת את המסמכים."].filter(Boolean).join(" ")} ${nr > max ? `<button type="button" class="link" data-act="all">${st.all ? "פחות שורות" : "כל השורות"}</button>` : ""}</p>` : `<p class="notice">למסמכים שנבחרו אין ערכים בהיבט "${esc(DIM[st.r].n)}". חלק מההיבטים קיימים רק במקור אחד, כפי שרשום לידם.</p>`}
    <div class="an-acts"><button type="button" class="btn" data-act="csv">הורדת הטבלה ל־Excel</button><button type="button" class="btn" data-act="link">העתקת קישור לניתוח</button></div></section>
    <section class="sec" aria-labelledby="an-s"><h2 id="an-s">שאלות שאפשר להתחיל מהן</h2><div class="pick">${START.map(([t, p]) => `<button type="button" data-p="${esc(p)}">${t}</button>`).join("")}</div></section>`;
  build.csv = () => { const c2 = two ? order(st.c, K) : []; return [[DIM[st.r].n, "סך הכול", ...c2.map(c => name(st.c, c[0]))], ...order(st.r, R).map(([r, n]) => [name(st.r, r), n, ...c2.map(([c]) => (at.get(r + "\u0001" + c) || []).length)])]; };
}

/* ---------- 2. two groups side by side ---------- */
const PAIRS = [["פרטיות מול קניין רוחני", "dim=f&a=פרטיות, מידע ודיגיטל&b=קניין רוחני"], ["הצפון מול הדרום", "dim=rg&a=צפון&b=דרום"], ["העשור הקודם מול העשור הזה", "dim=dec&a=2010&b=2020"], ["הנחיות היום מול ההנחיות ההיסטוריות", "dim=k&a=gl&b=hi"]];
function compare() {
  const m = count(st.dim), L = DIM[st.dim].o ? [...m].sort((a, b) => DIM[st.dim].o(a[0], b[0])) : [...m].sort((a, b) => b[1] - a[1]), by = [...m].sort((a, b) => b[1] - a[1]), has = v => [...m.keys()].find(x => String(x) === String(v));
  const first = st.dim === "f" && !st.a && !st.b, a = has(first ? "פרטיות, מידע ודיגיטל" : st.a) ?? by[0]?.[0], b = has(first ? "קניין רוחני" : st.b) ?? by.find(x => x[0] !== a)?.[0], list = L.map(([v, n]) => [v, `${name(st.dim, v)} (${nf(n)})`]), of = v => ids.filter(i => vals(st.dim, D[i]).includes(v)), A = of(a), B = of(b), inB = new Set(B), both = A.filter(i => inB.has(i));
  const med = (L, f) => { const x = L.map(i => f(D[i])).filter(Boolean).sort((p, q) => p - q); return x.length ? x[x.length >> 1] : 0; };
  cells = [{t: name(st.dim, a), L: A, f: asFilter([[st.dim, a]])}, {t: name(st.dim, b), L: B, f: asFilter([[st.dim, b]])}, {t: "בשתי הקבוצות", L: both, f: null}];
  const fact = (h, f) => `<tr><th scope="row">${h}</th><td class="num">${f(A)}</td><td class="num">${f(B)}</td></tr>`;
  const pair = g => {
    const x = count(g, A), y = count(g, B), need = Math.min(5, Math.max(2, Math.min(A.length, B.length) * .05)), rows = [...new Set([...x.keys(), ...y.keys()])].filter(v => (x.get(v) || 0) + (y.get(v) || 0) >= need).map(v => [v, pc(x.get(v) || 0, A.length), pc(y.get(v) || 0, B.length)]).sort((p, q) => Math.abs(q[1] - q[2]) - Math.abs(p[1] - p[2])).slice(0, 8).sort(DIM[g].o === asc ? (p, q) => p[0] - q[0] : () => 0), mx = Math.max(1, ...rows.flatMap(r => [r[1], r[2]]));
    return rows.length ? `<ul class="an-pair">${rows.map(([v, p, q]) => `<li><span>${esc(name(g, v))}</span><span class="b"><i style="width:${88 * p / mx}%;background:var(--side-a)"></i><em class="num">${p}%</em></span><span class="b"><i style="width:${88 * q / mx}%;background:var(--side-b)"></i><em class="num">${q}%</em></span></li>`).join("")}</ul>` : `<p class="muted small">אין כאן די מסמכים להשוואה.</p>`;
  };
  $("#an-main").innerHTML = `<section class="fig"><h2>במה שתי הקבוצות נבדלות</h2><div class="an-bar in"><label>היבט<select id="an-dim" data-st="dim">${dims(st.dim)}</select></label><label><span><i class="dot" style="background:var(--side-a)"></i>קבוצה ראשונה</span><select id="an-a" data-st="a">${opts(list, a)}</select></label><label><span><i class="dot" style="background:var(--side-b)"></i>קבוצה שנייה</span><select id="an-b" data-st="b">${opts(list, b)}</select></label></div>
    ${b === undefined ? `<p class="notice">צריך לפחות שני ערכים כדי להשוות. אפשר לבחור היבט אחר, או להרחיב את הסינון.</p></section>` : `<div class="tscroll" tabindex="0" role="region" aria-label="נתוני ההשוואה"><table class="q"><thead><tr><th scope="col">נתון</th><th scope="col">${esc(name(st.dim, a))}</th><th scope="col">${esc(name(st.dim, b))}</th></tr></thead><tbody><tr><th scope="row">מסמכים</th><td><button type="button" class="link num" data-cell="0">${nf(A.length)}</button></td><td><button type="button" class="link num" data-cell="1">${nf(B.length)}</button></td></tr>${fact("שנה חציונית", L => med(L, yr) || "–")}${fact("מסמכים מאז 2020", L => pc(L.filter(i => yr(D[i]) >= 2020).length, L.length) + "%")}${fact("אורך חציוני, במילים (בערך)", L => nf(Math.round(med(L, d => d.n) / 60) * 10))}</tbody></table></div>
    <p class="src-note">${both.length ? `<button type="button" class="link" data-cell="2">${many(both.length, "מסמך אחד נמצא", "מסמכים נמצאים")} בשתי הקבוצות</button>, ונספרים בכל אחת מהן.` : "אין מסמכים שנמצאים בשתי הקבוצות."}${Math.min(A.length, B.length) < 20 ? " אחת הקבוצות קטנה, ולכן הפרש באחוזים יכול לנבוע ממסמכים בודדים." : ""}</p></section>
    <div class="two">${[["k", "סוגי המסמכים"], ["f", "תחומים"], ["l", "חיקוקים שנזכרים"], ["rg", "אזורים בארץ"], ["dec", "עשורים"]].filter(([g]) => g !== st.dim).slice(0, 4).map(([g, h]) => `<section class="fig"><h3>${h}</h3><p class="small muted">אחוז מהמסמכים בכל קבוצה${g === "dec" ? "" : ", מההפרש הגדול לקטן"}</p>${pair(g)}</section>`).join("")}</div>`}
    <div class="an-acts"><button type="button" class="btn" data-act="link">העתקת קישור להשוואה</button></div><section class="sec" aria-labelledby="an-s"><h2 id="an-s">השוואות לדוגמה</h2><div class="pick">${PAIRS.map(([t, p]) => `<button type="button" data-p="${esc("tool=compare&" + p)}">${t}</button>`).join("")}</div></section>`;
}

/* ---------- 4. findings ---------- */
function findings() {
  const F = st.F, th = [...new Set(F.map(x => x.th))], L = F.filter(x => !st.th || x.th === st.th);
  $("#an-main").innerHTML = `<div class="pick" role="group" aria-label="נושא">${[["", "הכול"], ...th.map(x => [x, x])].map(([v, t]) => `<button type="button" data-th="${esc(v)}" id="an-th-${th.indexOf(v) + 1}" class="${v === st.th ? "on" : ""}" aria-pressed="${v === st.th}">${t}</button>`).join("")}</div>
    <div class="an-find">${L.map((x, i) => { const mx = Math.max(...x.rows.map(r => r[1])), go = x.go.p ? `data-p="${esc(x.go.p)}"` : `data-view="${esc(x.go.view)}"`; return `<article class="fig"><p class="kicker">${esc(x.th)}</p><h2>${esc(x.t)}</h2><p>${esc(x.x)}</p>${x.kind === "cols" ? `<div class="chart" id="an-c${i}"></div>` : `<ul class="an-rows">${x.rows.map(([n, v]) => `<li><span>${esc(n)}</span><span class="b"><i style="width:${Math.max(1, (x.u.length > 1 ? 58 : 80) * v / mx)}%;background:var(${x.c})"></i><em class="num">${nf(v)}${esc(x.u)}</em></span></li>`).join("")}</ul>`}
      <details class="how"><summary>איך חושב, ומה זה לא מוכיח</summary><dl class="an-how"><dt>איך חושב</dt><dd>${esc(x.how)}</dd><dt>מה זה לא מוכיח</dt><dd>${esc(x.limit)}</dd></dl></details><button type="button" class="btn" ${go}>לבדיקה בנתונים</button></article>`; }).join("")}</div>
    ${st.th ? "" : `<section class="sec" aria-labelledby="an-f"><h2 id="an-f">עוד עובדות קצרות</h2><ul class="an-facts">${FACTS.map(x => `<li><b class="num">${esc(x.big)}</b><span>${esc(x.text)} ${x.f ? `<button type="button" class="link" data-only="${esc(JSON.stringify(x.f))}">לרשימה</button>` : x.law !== undefined ? `<button type="button" class="link" data-law="${esc(V.laws[x.law])}">למסמכים על החוק</button>` : x.doc ? `<button type="button" class="link" data-open="${esc(x.doc)}">למסמך</button>` : x.view ? `<button type="button" class="link" data-view="${x.view}">עוד על זה</button>` : ""}</span></li>`).join("")}</ul></section>`}`;
  L.forEach((x, i) => { if (x.kind === "cols") responsive($("#an-c" + i), w => columns(w, x.rows.map(([n, v]) => ({label: w / x.rows.length < 96 ? n.replace("שנות ה־", "") : n, v, tip: `<b>${esc(n)}</b><br>${nf(v)}${x.u}`})), {h: 190, color: x.c, fmt: v => nf(v) + x.u, every: Math.max(1, Math.ceil(x.rows.length / (w / 44))), title: `${x.t}. ${x.rows.map(r => r[0] + ": " + r[1] + x.u).join(", ")}`})); });
}

/* ---------- 5. a table with the columns the researcher needs ---------- */
const list = (g, n = 99) => d => vals(g, d).slice(0, n).map(v => name(g, v)).join("; ");
const COL = {d: ["תאריך", d => fmtDate(d.d)], k: ["סוג", d => oneOf(d, V)], no: ["מספר", d => d.no || ""], t: ["כותרת", d => d.t], f: ["תחומים", list("f")], sum: ["תמצית", d => d.sum || ""], l: ["חיקוקים מרכזיים", list("l")], rg: ["אזורים", list("rg")], pl: ["מקומות", list("pl")], of: ["משרד", list("of")], po: ["אוכלוסייה", list("po")], ct: ["ערכאה", list("ct")], tg: ["נושא במקור", list("tg")], dp: ["מחלקה", list("dp")], sg: ["חתימה", list("sg")], nt: ["הערות ציבור", d => d.k === "me" ? d.nt || 0 : ""], un: ["להערות עד", d => fmtDate(d.un)], len: ["אורך במילים (בערך)", d => d.n ? Math.round(d.n / 60) * 10 : ""]};
const SORTS = {new: ["מהחדש לישן", (a, b) => (b.d || "").localeCompare(a.d || "")], old: ["מהישן לחדש", (a, b) => (a.d || "9").localeCompare(b.d || "9")], nt: ["לפי מספר ההערות", (a, b) => (b.nt || 0) - (a.nt || 0)], len: ["לפי אורך", (a, b) => (b.n || 0) - (a.n || 0)]};
function table() {
  const cs = st.cols.split(",").filter(x => COL[x]), L = ids.map(i => D[i]).sort((SORTS[st.sort] || SORTS.new)[1]);
  $("#an-main").innerHTML = `<section class="fig"><h2>טבלה עם העמודות שבחרתם</h2><p>בוחרים עמודות, ומורידים את כל ${many(L.length, "המסמך", "המסמכים")} שבסינון לקובץ שנפתח ב־Excel. לכל שורה מצורף קישור למסמך.</p>
    <fieldset class="an-cols"><legend class="sr">עמודות</legend>${Object.entries(COL).map(([k, [n]]) => `<label><input type="checkbox" id="an-col-${k}" data-col="${k}"${cs.includes(k) ? " checked" : ""}> ${n}</label>`).join("")}</fieldset>
    <div class="an-acts"><button type="button" class="btn primary" data-act="rows">הורדת ${nf(L.length)} שורות ל־Excel</button><button type="button" class="btn" data-act="link">העתקת קישור לטבלה</button><label>סדר <select id="an-sort" data-st="sort">${opts(Object.entries(SORTS).map(([k, x]) => [k, x[0]]), st.sort)}</select></label></div>
    <div class="tscroll" tabindex="0" role="region" aria-label="תצוגה מקדימה של הטבלה" style="max-height:620px"><table class="q an-t"><thead><tr>${cs.map(k => `<th scope="col">${COL[k][0]}</th>`).join("")}</tr></thead><tbody>${L.slice(0, 25).map(d => `<tr>${cs.map(k => { const x = String(COL[k][1](d)); return `<td${["d", "nt", "len", "un", "no"].includes(k) ? ` class="num"` : ""}>${k === "t" ? `<button type="button" class="link" data-open="${esc(d.id)}">${esc(x)}</button>` : esc(x.length > 140 ? x.slice(0, 140) + "…" : x)}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div>
    <p class="src-note">כאן מוצגות ${Math.min(25, L.length)} השורות הראשונות. הקובץ כולל את כולן.</p></section>`;
  table.csv = () => [[...cs.map(k => COL[k][0]), "קישור"], ...L.map(d => [...cs.map(k => COL[k][1](d)), location.origin + location.pathname + "#doc=" + d.id])];
}

/* ---------- the documents behind a number ---------- */
export function showDocs(t, L, f, note = "") { docs = {t, L, f, n: 12, note}; drawDocs(); const h = $("#an-docs h2"); h.focus({preventScroll: true}); h.scrollIntoView({block: "start", behavior: "instant"}); }
function drawDocs() {
  const {t, L, f, n, note} = docs, S = [...L].sort((a, b) => (D[b].d || "").localeCompare(D[a].d || ""));
  $("#an-docs").innerHTML = `<section class="sec" aria-labelledby="an-dh"><h2 id="an-dh" tabindex="-1">${esc(t)}: ${many(L.length, "מסמך אחד", "מסמכים")}</h2>${note ? `<p>${note}</p>` : ""}<div class="an-acts">${f ? `<button type="button" class="btn" data-only="${esc(JSON.stringify(f))}">חיפוש בתוך המסמכים האלה</button>` : ""}<button type="button" class="btn" data-act="docs">הורדת הרשימה ל־Excel</button></div><ul class="near grid">${S.slice(0, n).map(i => C.li(i)).join("")}</ul>${L.length > n ? `<button type="button" class="btn more" data-act="more">עוד מסמכים</button>` : ""}</section>`;
  docs.csv = () => [["תאריך", "סוג", "מספר", "כותרת", "תחומים", "תמצית", "קישור"], ...S.map(i => { const d = D[i]; return [fmtDate(d.d), oneOf(d, V), d.no || "", d.t, list("f")(d), d.sum || "", location.origin + location.pathname + "#doc=" + d.id]; })];
}

function click(e) {
  const b = e.target.closest("button"); if (!b) return; const x = b.dataset;
  if (x.p !== undefined) { const q = new URLSearchParams(x.p), o = {...DEF}; for (const [k, v] of q) o[k] = v; docs = null; Object.assign(st, o); C.setParam(keep()); draw(); $("#an-h1").focus({preventScroll: true}); scrollTo({top: 0, behavior: "instant"}); }
  else if (x.th !== undefined) set({th: x.th}); else if (x.cell !== undefined) { const c = cells[+x.cell]; showDocs(c.t, c.L, c.f); }
  else if (x.act === "reset") set({k: "", f: "", rg: "", y0: "", y1: ""}); else if (x.act === "all") set({all: st.all ? "" : "1"}); else if (x.act === "link") copy(location.href, "הקישור הועתק");
  else if (x.act === "csv") download("ניתוח.csv", csvText(build.csv())); else if (x.act === "rows") download("טבלת-מחקר.csv", csvText(table.csv())); else if (x.act === "docs") download("רשימת-מסמכים.csv", csvText(docs.csv()));
  else if (x.act === "more") { const at = docs.n; docs.n += 24; drawDocs(); $$("#an-docs .near button")[at]?.focus({preventScroll: true}); } else map.click(x);
}
function change(e) {
  const t = e.target, x = t.dataset;
  if (x.st) { const o = {[x.st]: t.value}; if (x.st === "dim") o.a = o.b = ""; if (x.st === "r") o.all = ""; if ((x.st === "y0" || x.st === "y1") && t.value) { const a = x.st === "y0" ? t.value : st.y0, b = x.st === "y1" ? t.value : st.y1; if (a && b && +a > +b) { o.y0 = b; o.y1 = a; } } set(o); }
  else if (x.col) { const on = new Set(st.cols.split(",")); t.checked ? on.add(x.col) : on.delete(x.col); if (!on.size) on.add("t"); set({cols: Object.keys(COL).filter(k => on.has(k)).join(",")}); } else map.change(t);
}
