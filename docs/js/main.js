/* Search, results, the open document, filters and the address bar. The other tabs load their own module on first use. */
import {KIN, Engine, hlRegex, tokenize, reEsc} from "./engine.js?v=5";
import {Semantic, sentences} from "./semantic.js?v=5";
import {REL, $, $$, esc, nf, many, reduce, fmtDate, load, getDoc, getText, KIND, oneOf, daysTo, leftText, toast, copy, highlight, download, csvText, store} from "./util.js?v=5";

const EXAMPLES = ["האם מותר למנות עובדים בכירים בתקופת בחירות", "שר שיש לו ניגוד עניינים עם תפקידו", "מתי הרשות חייבת לשמוע אדם לפני שהיא מחליטה", "פרסום שמות של חשודים", "שימוש במצלמות מעקב ובזיהוי פנים", "תמיכה בעמותות שמפעילות נוער בפריפריה", "הפגנה ליד בית של איש ציבור"];
const GROUPS = ["k", "f", "l", "ch", "dp", "sg", "ct", "tg", "of", "ac", "po", "bo", "ar", "mt", "rg", "pl", "x"], PAGE = 12, TITLE = "ייעוץ וחקיקה, מאגר פתוח";
const S = {q: "", mode: "smart", morph: true, f: Object.fromEntries(GROUPS.map(g => [g, new Set()])), y0: 0, y1: 0, sort: "rel", view: "search", doc: null, c: null, n: PAGE};
let D = [], V = {}, engine = null, engineReady = null, runNo = 0, LAWS = null;
let R = {ids: [], hl: null, from: new Map(), why: ""};                       // the current results
const byId = new Map(), byNo = new Map(), sem = new Semantic();
const OPT = () => S.morph ? {prefix: true, suffix: true, derive: true, substring: true} : {exactForm: true};
const year = d => d.d ? +d.d.slice(0, 4) : 0;
const open = d => d.k === "me" && d.un && daysTo(d.un) >= 0;
const pickV = (key, voc) => d => (d[key] || []).map(i => V[voc][i]), oneV = (key, voc) => d => d[key] === undefined ? [] : [V[voc][d[key]]];
const FLAG = {open: "פתוח להערות עכשיו", rul: "פורסם יחד עם פסק הדין", now: "בלי הנחיות היסטוריות", text: "יש טקסט מלא"};
const valsOf = {
  k: d => [d.k], f: pickV("f", "fields"), ch: oneV("ch", "chapters"), dp: pickV("dp", "depts"), sg: pickV("sg", "signers"), ct: oneV("ct", "courts"), tg: pickV("tg", "tags"),
  of: pickV("of", "offices"), ac: pickV("ac", "act"), po: pickV("po", "pop"), bo: pickV("bo", "body"), ar: pickV("ar", "area"), rg: pickV("rg", "regions"), pl: pickV("pl", "places"), mt: oneV("mt", "mtypes"),
  l: d => LAWS ? [...S.f.l].filter(v => LAWS.get(v)?.has(d.i)) : pickV("l", "laws")(d),
  x: d => [open(d) && "open", d.rl > 0 && "rul", d.k !== "hi" && "now", d.n && "text"].filter(Boolean),
};
const inYears = d => !S.y0 && !S.y1 || (year(d) >= (S.y0 || 0) && year(d) <= (S.y1 || 9999));
const hit = (g, d) => g === "x" ? [...S.f.x].every(v => valsOf.x(d).includes(v)) : valsOf[g](d).some(v => S.f[g].has(v));      // the flags narrow together, the rest widen
const pass = (d, skip) => GROUPS.every(g => g === skip || !S.f[g].size || hit(g, d)) && inYears(d);
/* the painted tiles on the front page: fields of law and of life */
const USES = {elections: {f: ["בחירות ומפלגות"]}, protest: {f: ["חוקה וזכויות יסוד"]}, government: {f: ["ממשל ומינהל ציבורי"]}, criminal: {f: ["משפט פלילי ואכיפה"]}, privacy: {f: ["פרטיות, מידע ודיגיטל"]}, economy: {f: ["כלכלה, תאגידים ומיסים"]},
  planning: {f: ["מקרקעין, תכנון ובנייה"]}, health: {f: ["בריאות"]}, education: {f: ["חינוך ומדע"]}, culture: {f: ["תרבות וספורט"]}, family: {f: ["משפחה ומעמד אישי"]}, religion: {f: ["דת ומשפט עברי"]}};
const filtered = () => GROUPS.some(g => S.f[g].size) || S.y0 || S.y1;
/** a filter by statute uses the full list of citations, which is a file of its own */
async function needLaws() {
  if (LAWS || !S.f.l.size) return;
  const L = await load("links.json").catch(() => null); if (L) LAWS = new Map(L.laws.map(x => [x.n, new Set(x.d.map(r => r[0]))]));
}

/* ---------- engine files ---------- */
const grab = f => fetch(`data/${f}?${REL}`).then(r => { if (!r.ok) throw new Error(f + " " + r.status); return r.arrayBuffer(); });
const openEngine = () => engineReady ??= grab("index.bin").then(b => { engine = new Engine(D); return engine.open(b); }).then(() => engine).catch(e => { engineReady = null; throw e; });
let posAll = null;
async function readPos(a, b) {                              // only the words of the phrase are fetched; a server without ranges sends the whole file once
  if (posAll) return (await posAll).subarray(a, b);
  const r = await fetch(`data/pos.bin?${REL}`, {headers: {Range: `bytes=${a}-${b - 1}`}});
  if (r.status === 206) { const u = new Uint8Array(await r.arrayBuffer()); if (u.length === b - a) return u; throw new Error("range"); }
  posAll = r.arrayBuffer().then(x => new Uint8Array(x));
  return (await posAll).subarray(a, b);
}
async function lexical(q, opt = OPT()) {
  await openEngine();
  if (engine.needsPositions(q)) try {
    if (!engine.positions) await engine.openLengths(await grab("plen.bin"));
    await engine.loadPositions(q, opt, readPos);
  } catch (e) { console.warn("positions", e); }
  return engine.run(q, opt);
}
/** search operators in the query; the quote inside תמ"א or חו"ל is not one, and neither is "או" in a question */
const SYNTAX = {re: /["*=|]|(^|\s)-\S|\bOR\b|\bNOT\b|כותרת:|תקציר:/, test(q) { return this.re.test(q.replace(/([א-ת])["״]([א-ת])(?![א-ת])/g, "$1$2")); }};

/* ---------- search ---------- */
const ranked = m => [...m].sort((a, b) => b[1] - a[1]).map(x => x[0]);
function fuse(lists) {
  const s = new Map();
  for (const [ids, w] of lists) ids.forEach((d, i) => s.set(d, (s.get(d) || 0) + w / (50 + i)));
  return s;
}
/** "הנחיה 4.1004": the guideline itself, what it replaced, and who refers to it */
async function byNumber(q) {
  const m = q.match(/^(?:הנחי(?:ה|ית|ת)\s+)?(?:היועצ?ת?\s+המשפטית?\s+לממשלה\s+)?(?:מס(?:פר|['׳])?\s*)?(\d{1,2}\.\d{3,4}[א-ת]?)$/); if (!m) return null;
  const at = byNo.get(m[1]); if (!at) return null;
  const G = await load("links.json").catch(() => ({guides: []})), citing = at.flatMap(i => G.guides.find(x => x[0] === i)?.[1] || []);
  return {ids: [...new Set([...at, ...citing])], no: m[1], n: at.length, by: new Set(citing).size};
}
async function search({scroll = false} = {}) {
  const me = ++runNo, q = S.q.trim(), turn = $("#turn"), notice = $("#notice");
  S.n = PAGE; notice.innerHTML = ""; turn.innerHTML = ""; await needLaws(); if (me !== runNo) return;
  if (!q) { R = {ids: D.map((_, i) => i).sort(SORT.new), hl: null, from: new Map(), why: ""}; render(); return; }
  const no = await byNumber(q); if (me !== runNo) return;
  if (no) {
    R = {ids: no.ids, hl: null, from: new Map(), why: "no"}; render(); if (scroll) toResults();
    notice.innerHTML = `<div class="notice"><b>הנחיה ${esc(no.no)}</b> מופיעה ראשונה.${no.by ? ` אחריה ${many(no.by, "מסמך אחד שמפנה", "מסמכים שמפנים")} אליה.` : ""} <button type="button" class="link" data-ask="&quot;${esc(no.no)}&quot;" data-askmode="exact">חיפוש המספר בטקסט</button></div>`; return;
  }
  $("#list").innerHTML = `<li class="skeleton"></li><li class="skeleton"></li>`; $("#count").textContent = "מחפשים…"; $("#more").hidden = true;
  if (scroll) toResults();
  const exact = S.mode === "exact" || SYNTAX.test(q);
  let lx;
  try { lx = await lexical(q); } catch (e) {
    console.error(e); if (me !== runNo) return; $("#count").textContent = "";
    $("#list").innerHTML = `<li class="empty">קובצי החיפוש לא נטענו. בדקו את החיבור ונסו שוב. <button type="button" class="link" data-retry>ניסיון נוסף</button></li>`; return;
  }
  if (me !== runNo) return;
  if (!lx.scores.size) {                                    // nothing found: a spelling mistake?
    const fix = q.replace(/[א-ת]{3,}/g, w => engine.dfAll(w) >= 2 ? w : engine.suggest(w) || w);
    if (fix !== q) {
      const r = await lexical(fix); if (me !== runNo) return;
      const typo = (q.match(/[א-ת]{3,}/g) || []).some(w => engine.dfAll(w) < 2 && engine.dfAll(w.replace(/^(?:וכש|כש|ש|ו|ה|ב|ל|מ|כ)/, "")) < 2), link = `<button type="button" class="link" data-ask="${esc(fix)}" data-askmode="${S.mode}">${esc(fix)}</button>`;
      if (r.scores.size) { lx = r; notice.innerHTML = exact ? `<div class="notice">לא נמצאו תוצאות עבור "${esc(q)}", ולכן חיפשנו ${link}.</div>` : typo ? `<div class="notice">חיפשנו גם: ${link}</div>` : ""; }
    }
  }
  const strict = ranked(lx.scores);
  if (exact) { R = {ids: strict, hl: hlRegex(lx.hl), from: new Map(), why: "exact"}; render(); forms(lx.hl); return; }
  const loose = engine.runLoose(q, OPT()), weak = ranked(loose.scores).slice(0, 80), used = lx.scores.size ? lx.hl : loose.hl, hl = hlRegex(used);
  R = {ids: strict.length >= 20 ? strict : ranked(fuse([[strict, 1.2], [weak, .8]])), hl, from: new Map(), why: "lex"}; render();
  turn.innerHTML = `<div class="turn"><div class="answer" id="answer"><div class="answer-head"><span class="orb" aria-hidden="true"></span><b>מה כתוב במסמכים</b></div><div class="typing" aria-label="מחפשים לפי משמעות"><span></span><span></span><span></span></div></div></div>`;
  forms(used);
  const ok = await model(); if (me !== runNo) return;
  if (!ok) { $("#answer")?.closest(".turn").remove(); notice.insertAdjacentHTML("beforeend", `<div class="notice">חיפוש לפי משמעות לא זמין כרגע, ולכן התוצאות הן לפי מילים.</div>`); return; }
  const qv = await sem.one(q, "query: ").catch(() => null); if (me !== runNo) return;
  if (!qv) { $("#answer")?.closest(".turn").remove(); return; }
  const near = sem.rank(qv), from = new Map(near.map(x => [x.d, x])), wide = near.slice(0, 120).map(x => x.d);
  const score = fuse([[strict, tokenize(q).length <= 2 ? 1.6 : 1.1], [weak, .6], [wide, 1.1]]);
  const stems = tokenize(q).filter(w => w.length > 2).flatMap(w => [w, ...(KIN.get(w) || [])]).map(w => w.slice(0, 4)), bare = w => w.replace(/^[והבלמכש](?=.{4})/, "");
  for (const [d, v] of score) {                             // the guideline in force before documents that only mention it, and a title that is the question itself before both
    const ws = tokenize(D[d].t).filter(w => w.length > 2), m = ws.filter(w => stems.some(x => w.startsWith(x) || bare(w).startsWith(x))).length;
    score.set(d, v * (D[d].k === "gl" ? 1.15 : 1) * (m > 1 && m / ws.length >= .6 ? 1.25 : 1));
  }
  const ids = ranked(score);
  if (filtered()) {                                         // a narrow filter: also the closest documents inside it
    let inside = ids.filter(d => pass(D[d])).length;
    for (const x of near) { if (inside >= 20) break; if (!score.has(x.d) && pass(D[x.d])) { ids.push(x.d); inside++; } }
  }
  R = {ids, hl, from, why: "smart"}; render();
  answer(q, qv, me);
}
async function model() {
  const st = $("#model-state"), bar = $(".bar-mini", st), lab = $("span", st);
  if (sem.state !== "ready") { st.className = "model-state loading"; lab.textContent = "המודל נטען, פעם אחת"; bar.hidden = false; }
  const ok = await sem.load(p => { $("i", bar).style.width = Math.round(100 * Math.min(1, p)) + "%"; });
  bar.hidden = true; st.className = "model-state" + (ok ? " ready" : ""); lab.textContent = ok ? "המודל פועל בדפדפן שלכם" : "חיפוש לפי מילים בלבד";
  return ok;
}
function toResults() { $(".convo").scrollIntoView({behavior: reduce ? "auto" : "smooth", block: "start"}); }

/** up to four sentences, each from another document, closest to the question */
async function answer(q, qv, me) {
  const box = $("#answer"); if (!box) return;
  const top = shown().slice(0, 14).filter(d => R.from.get(d)), cand = [], gone = () => box.closest(".turn")?.remove();
  await Promise.all(top.map(async d => {
    if (D[d].k === "hi" && top.length > 5) return;          // scanned text is searched, but a quotation from it is the last resort
    const x = R.from.get(d), t = await getText(D[d].id);
    for (const p of x.near.slice(0, 2)) {
      const r = sem.range(p); if (!r) continue;
      for (const s of sentences(t.slice(r[0], r[1]))) if (!/\.{5,}|…{3,}/.test(s)) cand.push({d, s});      // not lines of a table of contents
    }
  }));
  if (me !== runNo) return;
  const words = tokenize(q).filter(w => w.length > 2), qw = words.map(w => [...new Set([w, ...(KIN.get(w) || [])].map(x => x.slice(0, 4)))]), rare = words.map(w => Math.min(2, Math.max(.3, Math.log(D.length / (1 + engine.dfAll(w))) / 2)));      // a word of the question, or a professional word for the same thing
  for (const c of cand) { const ws = tokenize(c.s); c.hit = qw.reduce((n, row, i) => n + (row.some(p => ws.some(w => w.includes(p))) ? rare[i] : 0), 0); }
  const pool = cand.sort((a, b) => b.hit - a.hit).slice(0, 48);
  try {
    for (const c of pool) {
      const v = await sem.one(c.s, "passage: "); if (me !== runNo) return;
      let s = 0; for (let i = 0; i < v.length; i++) s += v[i] * qv[i];
      c.v = s + Math.min(4, c.hit) * .012;
    }
  } catch { gone(); return; }
  pool.sort((a, b) => b.v - a.v);
  const best = [], docs = new Set(), texts = new Set();
  for (const c of pool) {
    const k = c.s.replace(/\d|\s/g, "").slice(0, 60);
    if (docs.has(c.d) || texts.has(k) || c.v < pool[0].v - .05) continue;
    docs.add(c.d); texts.add(k); best.push(c); if (best.length === 4) break;
  }
  if (!best.length) { gone(); return; }
  const parts = best.some(c => D[c.d].k === "ap"), old = best.some(c => D[c.d].k === "hi");
  box.innerHTML = `<div class="answer-head"><span class="orb" aria-hidden="true"></span><b>מה כתוב במסמכים</b><span class="tag">ציטוטים, לא ניסוח חדש</span></div>
    <div class="extract">${best.map(c => `<p>${highlight(c.s, R.hl)} <button type="button" class="cite" data-open="${esc(D[c.d].id)}" data-say="${esc(c.s.slice(0, 60))}">${esc(cite(D[c.d]))}</button></p>`).join("")}</div>
    <div class="extract-note">המשפטים נבחרו אוטומטית לפי הקרבה לשאלה. ${parts ? "חלקם מתוך עמדה שהוגשה לבית המשפט, ולא מתוך פסק דין. " : ""}${old ? "חלקם מתוך הנחיה היסטורית, שאולי הוחלפה. " : ""}לחיצה על המקור פותחת את המסמך במקום הזה.</div>`;
}
const cite = d => { const n = d.no ? `${d.k === "hi" ? "הנחיה היסטורית" : "הנחיה"} ${d.no}` : oneOf(d, V), t = d.t.slice(0, 30) + (d.t.length > 30 ? "…" : ""); return [n, d.no ? "" : t, year(d) || ""].filter(Boolean).join(", "); };
function forms(hl) {                                        // the word forms that were searched
  $("#forms")?.remove();
  const rows = (hl?.forms || []).filter(f => f.forms.length > 1); if (!rows.length || !S.morph) return;
  const some = rows.flatMap(f => f.forms.slice(0, 4).map(x => x[0]).filter(w => w !== f.term)).slice(0, 7).join(", ");
  $("#turn").insertAdjacentHTML("beforeend", `<details class="forms-line" id="forms"><summary>חיפשנו גם את הצורות: ${esc(some)}…</summary><div>${rows.map(f =>
    `<div><b>${esc(f.term)}</b> ${f.forms.slice(0, 30).map(([w, n]) => `<button type="button" class="form" data-ask="=${esc(w)}" data-askmode="exact">${esc(w)} <small>${nf(n)}</small></button>`).join("")}${f.forms.length > 30 ? ` ועוד ${nf(f.forms.length - 30)}` : ""}</div>`).join("")}</div></details>`);
}

/* ---------- results ---------- */
const SORT = {new: (a, b) => (D[b].d || "").localeCompare(D[a].d || ""), old: (a, b) => (D[a].d || "9").localeCompare(D[b].d || "9"), close: (a, b) => (open(D[b]) - open(D[a])) || (D[a].un || "9").localeCompare(D[b].un || "9")};
function shown() { const ids = R.ids.filter(i => pass(D[i])); return SORT[S.sort] ? ids.sort(SORT[S.sort]) : ids; }
/** what a reader must know before relying on the document */
function badges(d) {
  const b = (c, t) => `<span class="badge ${c}">${t}</span>`;
  if (open(d)) return b("o-ok", `פתוח להערות עד ${fmtDate(d.un)}`);
  if (d.k === "hi") return d.nw ? b("o-bad", "הוחלפה בהנחיה חדשה") : b("o-part", "היסטורית");
  if (d.k === "ap" && d.rl) return b("o-neutral", "כולל את פסק הדין");
  if (d.k === "su" && d.yr) return b("o-part", yearsOf(d));
  return "";
}
const yearsOf = d => d.yr[0] === d.yr[1] ? `לשנת ${d.yr[0]}` : `לשנים ${d.yr[0]}–${d.yr[1]}`;
const metaLine = d => `<span class="src s-${d.k}">${esc(oneOf(d, V))}</span>${d.no ? `<b class="num">${esc(d.no)}</b>` : ""}${d.d ? `<span class="num">${fmtDate(d.d)}</span>` : ""}${badges(d)}${d.of ? `<span class="loc">${esc(valsOf.of(d).join(", "))}</span>` : d.ct !== undefined ? `<span class="loc">${esc(V.courts[d.ct])}</span>` : ""}`;
const chip = (g, v, t = v) => `<button type="button" class="chip" data-add="${g}" data-v="${esc(v)}">${esc(t)}</button>`;
const PRE = {ap: "השאלה", su: "המטרה"};
function card(i) {
  const d = D[i], more = d.k === "su" ? [...valsOf.ac(d).map(v => chip("ac", v)), ...valsOf.po(d).map(v => chip("po", v))] : (d.l || []).slice(0, 2).map(x => chip("l", V.laws[x]));
  return `<li class="item" data-i="${i}"><div class="meta">${metaLine(d)}</div>
    <h3><a href="#doc=${encodeURIComponent(d.id)}" data-open="${esc(d.id)}">${highlight(d.t, R.hl)}</a></h3>
    <p class="snip" data-snip="${i}">${d.sum ? `${PRE[d.k] ? `<b class="pre">${PRE[d.k]}:</b> ` : ""}${highlight(d.sum, R.hl)}` : d.n ? "" : "אין כאן טקסט מלא. אפשר לפתוח את המקור."}</p>
    <div class="chips">${valsOf.f(d).slice(0, 2).map(v => chip("f", v)).join("")}${more.slice(0, 3).join("")}</div></li>`;
}
function render() {
  const home = !S.q && !filtered(), ids = shown(), L = $("#list"), n = home && S.n === PAGE ? 4 : S.n;      // the front page shows only the latest few
  document.body.classList.toggle("searching", !home);
  $("#count").textContent = ids.length ? many(ids.length, "מסמך אחד", "מסמכים") + (R.why === "smart" && S.sort === "rel" ? ", מהקרוב לשאלה" : "") : "";
  const help = filtered() ? ` <button type="button" class="link" data-clear>ניקוי הסינון</button>` : S.q && S.mode === "exact" ? ` <button type="button" class="link" data-ask="${esc(S.q.replace(/["=*]/g, ""))}" data-askmode="smart">חיפוש חכם של אותה שאלה</button>` : "";
  L.innerHTML = ids.slice(0, n).map(card).join("") || `<li class="empty">לא נמצאו מסמכים${filtered() ? " עם הסינון הזה" : ""}.${help}</li>`;
  $("#more").hidden = ids.length <= n; $("#more").textContent = home ? "עוד מסמכים" : "עוד תוצאות";
  for (const p of $$("[data-snip]", L)) snips.observe(p);
  active(); sync(); saveState();
}
const snips = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { snips.unobserve(e.target); snippet(e.target); } }, {rootMargin: "200px"});
async function snippet(el) {                               // the place in the text that matches the question best
  const i = +el.dataset.snip, d = D[i], r = R; if (!d.n || (!r.hl && !r.from.get(i))) return;
  const t = await getText(d.id); if (r !== R || !t) return;
  const x = r.from.get(i), rg = x && sem.P ? x.near.map(p => sem.range(p)).find(Boolean) : null;
  let best = -1, at = 0;
  if (r.hl) {
    const ms = []; for (const m of t.matchAll(r.hl)) { ms.push([m.index, m[0].toLowerCase().slice(-4)]); if (ms.length > 400) break; }
    for (let a = 0; a < ms.length; a++) {
      const set = new Set(); for (let b = a; b < ms.length && ms[b][0] - ms[a][0] < 240; b++) set.add(ms[b][1]);
      const s = set.size + (rg && ms[a][0] >= rg[0] && ms[a][0] <= rg[1] ? 1.5 : 0); if (s > best) { best = s; at = ms[a][0]; }
    }
  }
  if (best < 0) { if (!rg) return; at = rg[0] + 60; }
  const a = at < 70 ? 0 : t.indexOf(" ", at - 60) + 1, s = t.slice(a, a + 340).replace(/\s+/g, " ").trim(), cut = a + 340 < t.length;
  el.innerHTML = (a ? `<span class="gap">…</span>` : "") + highlight(cut ? s.slice(0, s.lastIndexOf(" ")) : s, r.hl) + (cut ? `<span class="gap">…</span>` : "");
}
const LABEL = {k: v => KIND[v].label, x: v => FLAG[v], sg: v => "חתום: " + v, rg: v => "אזור: " + v};
const label = (g, v) => LABEL[g]?.(v) ?? v;
function active() {
  const c = GROUPS.flatMap(g => [...S.f[g]].map(v => `<button type="button" data-drop="${g}" data-v="${esc(v)}" aria-label="הסרת הסינון ${esc(label(g, v))}">${esc(label(g, v))} ✕</button>`));
  if (S.y0 || S.y1) c.push(`<button type="button" data-drop="y">${S.y0 && S.y1 ? (S.y0 === S.y1 ? S.y0 : `${S.y0}–${S.y1}`) : S.y0 ? `מ־${S.y0}` : `עד ${S.y1}`} ✕</button>`);
  $("#active").innerHTML = c.join("");
  const fc = $("#fcount"); fc.hidden = !c.length; fc.textContent = c.length;
  for (const b of $$("#sources .srcard")) b.setAttribute("aria-pressed", S.f.k.has(b.dataset.srcf));
  for (const b of $$("#uses .use")) b.setAttribute("aria-pressed", Object.entries(USES[b.dataset.use]).every(([g, vs]) => S.f[g].size === vs.length && vs.every(v => S.f[g].has(v))));
}

/* ---------- saved searches: on this device only ---------- */
const nameOf = () => [S.q && `"${S.q}"`, ...GROUPS.flatMap(g => [...S.f[g]].map(v => label(g, v))), S.y0 && `מ־${S.y0}`, S.y1 && `עד ${S.y1}`].filter(Boolean).join(" · ");
const searchHash = () => { const p = new URLSearchParams(hash()); p.delete("doc"); p.delete("view"); p.delete("c"); return p.toString(); };
function saveState() { const b = $("#save"), on = store.get("saved", []).some(x => x.h === searchHash()); b.textContent = on ? "החיפוש נשמר" : "שמירת החיפוש"; b.setAttribute("aria-pressed", on); }
function toggleSave() {
  const h = searchHash(); if (!h) { toast("אין חיפוש או סינון לשמור"); return; }
  const L = store.get("saved", []), on = L.some(x => x.h === h);
  store.set("saved", on ? L.filter(x => x.h !== h) : [{h, name: nameOf(), n: shown().length}, ...L].slice(0, 12)); saveState(); savedList();
  toast(on ? "החיפוש הוסר מהרשימה" : "החיפוש נשמר בדפדפן הזה, ויופיע בעמוד הראשי");
}
function savedList() {
  const L = store.get("saved", []), box = $("#saved"); box.hidden = !L.length;
  $("#saved-list").innerHTML = L.map((x, i) => `<li><a href="#${esc(x.h)}">${esc(x.name)}</a> <button type="button" class="link" data-unsave="${i}" aria-label="מחיקת החיפוש ${esc(x.name)}">מחיקה</button></li>`).join("");
}

/* ---------- filters ---------- */
const FACETS = ["k", "x", "f", "ch", "dp", "sg", "ct", "tg", "of", "ac", "po", "bo", "ar", "mt", "rg", "pl"], ORDER = {k: Object.keys(KIND), x: Object.keys(FLAG)};
function drawer() {
  for (const g of FACETS) {
    const n = new Map(); for (const i of R.ids) { const d = D[i]; if (pass(d, g === "x" ? null : g)) for (const v of valsOf[g](d)) n.set(v, (n.get(v) || 0) + 1); }
    for (const v of S.f[g]) if (!n.has(v)) n.set(v, 0);
    const rows = [...n].sort((a, b) => ORDER[g] ? ORDER[g].indexOf(a[0]) - ORDER[g].indexOf(b[0]) : b[1] - a[1]), box = $("#f-" + g);
    box.innerHTML = rows.map(([v, k]) => `<label class="${k ? "" : "zero"}"><input type="checkbox" data-fg="${g}" value="${esc(v)}"${S.f[g].has(v) ? " checked" : ""}> ${esc(g === "sg" || g === "rg" ? v : label(g, v))} <span class="n">${nf(k)}</span></label>`).join("") || `<span class="muted small">אין בתוצאות האלה</span>`;
    if (g !== "k") box.closest("fieldset").hidden = !rows.length;
  }
  for (const g of $$(".fg")) { g.hidden = $$("fieldset", g).every(f => f.hidden); if (S.f.k.has(g.dataset.fgroup) || $("input:checked", g)) g.open = true; }      // a group with nothing in these results is not shown
  $("#f-l").innerHTML = [...S.f.l].map(v => `<label><input type="checkbox" data-fg="l" value="${esc(v)}" checked> ${esc(v)}</label>`).join("");
  $("#y-from").value = S.y0 || ""; $("#y-to").value = S.y1 || "";
  const n = shown().length; $("#show-results").textContent = n === 1 ? "הצגת מסמך אחד" : `הצגת ${nf(n)} מסמכים`;
}
const freeze = on => { for (const s of ["#main", ".top", "#subbar", ".foot"]) $(s).inert = on; };
function openDrawer() {
  for (const g of $$(".fg")) g.open = false; drawer(); $("#drawer").hidden = false; freeze(true); $("#drawer .panel").focus(); }
function closeDrawer() { if ($("#drawer").hidden) return; $("#drawer").hidden = true; freeze(false); $(S.q || filtered() ? "#open-filters" : "#adv").focus(); }
async function refilter() {
  S.n = PAGE; await needLaws(); R.why === "smart" && filtered() && shown().length < 10 ? search() : render(); if ($("#drawer").hidden) return;
  const a = document.activeElement, g = a?.dataset?.fg, v = a?.value; drawer();      // the lists are drawn again, and the keyboard stays where it was
  if (g) $$(`[data-fg="${g}"]`).find(x => x.value === v)?.focus();
}
function reset() { for (const g of GROUPS) S.f[g].clear(); S.y0 = S.y1 = 0; }

/* ---------- the open document ---------- */
let cur = null, marks = [], markAt = -1;
async function openDoc(id, {at = null, say = null, clause = null, push = true} = {}) {
  const i = byId.get(id); if (i === undefined) { toast("המסמך לא נמצא"); return; }
  const d = D[i], dlg = $("#doc"); cur = S.doc = id; S.c = clause; marks = [];
  $("#doc-meta").innerHTML = metaLine(d); $("#doc-title").textContent = d.t; $("#doc-summary").innerHTML = "";
  $("#doc-text").innerHTML = `<div class="skeleton"></div>`; $("#doc-side").innerHTML = ""; $("#find-in").value = ""; $("#find-count").textContent = "";
  const acts = `<button type="button" data-dact="link">העתקת קישור</button><button type="button" data-dact="cite">העתקת הפניה</button>${open(d) ? `<button type="button" data-ics="${esc(id)}">תזכורת ליומן</button>` : ""}<button type="button" data-dact="print">הדפסה</button>`;
  $("#doc-actions").innerHTML = acts;
  if (!dlg.open) dlg.showModal(); $("#doc-title").focus({preventScroll: true}); $(".doc-main").scrollTop = 0; $(".doc-in").scrollTop = 0; if (push) sync(true);
  let doc, sim; try { [doc, sim] = await Promise.all([getDoc(id), load("similar.json").catch(() => ({}))]); } catch (e) {
    if (cur === id) $("#doc-text").innerHTML = `<p class="warn">המסמך לא נטען. בדקו את החיבור ונסו שוב. <button type="button" class="link" data-open="${esc(id)}">ניסיון נוסף</button></p>`; return; }
  if (cur !== id) return; const {m, t} = doc;
  const files = (m.files || []).filter(f => /^https:/.test(f[0])), nameF = (f, k) => f[2] ? "פסק הדין המקורי" : files.length > 1 ? f[1] || `קובץ ${k + 1}` : "המסמך המקורי";
  $("#doc-actions").innerHTML = files.slice(0, 4).map((f, k) => `<a href="${esc(f[0])}" target="_blank" rel="noopener">${esc(nameF(f, k).slice(0, 46))}</a>`).join("") + (m.url ? `<a href="${esc(m.url)}" target="_blank" rel="noopener">${d.k === "me" ? "העמוד באתר החקיקה" : "הרשימה ב־gov.il"}</a>` : "") + acts;
  $("#doc-summary").innerHTML = summary(d, m, t);
  docText(t, m, d); side(d, i, m, sim);
  if (say) { const f = t.replace(/\s/g, " ").indexOf(say); at = f >= 0 ? f : null; }
  if (clause !== null && at === null) at = m.cl?.find(c => String(c[0]) === String(clause))?.[1] ?? null;
  if (at !== null) jump(at);
  else if (S.q && R.hl && S.view === "search") { mark(R.hl); if (marks.length) step(1); }
}
/** the part that answers "what is this, and what does it say", from the document's own words */
function summary(d, m, t) {
  const box = (h, x, at) => x ? `<div class="summary"><b>${h}</b><p>${esc(x)}</p>${at ? ` <button type="button" class="link" data-jump="${at}">במקום שבו זה כתוב</button>` : ""}</div>` : "";
  const warn = x => `<div class="notice">${x}</div>`, where = x => x ? t.indexOf(x.slice(0, 50)) : -1, W = x => { const a = where(x); return a > 0 ? a : 0; };
  let h = "";
  if (m.other_file) h += warn("הקובץ שמקושר לרשומה הזאת באתר הרשמי שייך לתיק אחר. הטקסט כאן הוא של הקובץ כפי שפורסם.");
  if (m.misplaced) h += warn("המסמך מופיע באתר הרשמי ברשימת מבחני התמיכה, אבל תוכנו הוא חוות דעת. לכן הוא נמצא כאן בין חוות הדעת.");
  if (d.k === "hi") h += warn(m.newer?.length ? `ההנחיה הוחלפה. ההנחיה שבאה במקומה: ${m.newer.slice(0, 3).map(j => `<button type="button" class="link" data-open="${esc(D[j].id)}">${esc([D[j].no, D[j].t].filter(Boolean).join(", "))}</button>`).join("; ")}.` : "זו הנחיה מהקובץ ההיסטורי. אם היא בתוקף היום אפשר לבדוק בקובץ ההנחיות העדכני.");
  if (d.k === "ap") h += box("השאלה המשפטית", m.q || m.sum) + box("עמדת היועץ או היועצת", m.pos || m.concl, W(m.pos || m.concl)) + box("מה נכתב בפסק הדין על העמדה", m.rul_q, W(m.rul_q)) + box("סיום פסק הדין", m.rul_end, W(m.rul_end));
  else if (d.k === "su") h += box("מטרת התמיכה", m.goal || m.sum || d.sum) + box("למי היא מיועדת", m.target) + box("תנאים שנזכרים במבחן", [].concat(m.terms || []).join(" · ")) + `<p class="small muted">המבחן קובע לפי אילו כללים מחלקים תמיכה. כדי להגיש בקשה צריך גם קול קורא פתוח, ואותו מפרסם המשרד.</p>`;
  else if (d.k === "me") h += (open(d) ? warn(`<b>${leftText(daysTo(d.un))}</b> להגיש הערות, עד ${fmtDate(d.un)}. <a href="${esc(m.url)}" target="_blank" rel="noopener">מעבר לאתר החקיקה</a>`) : "") + box("מה מוצע", m.sum || d.sum);
  else h += box(d.k === "gl" || d.k === "hi" ? "פתיחת ההנחיה" : "במה המסמך עוסק", m.sum || d.sum) + box("סיכום, בלשון המסמך", m.concl, W(m.concl));
  return h;
}
function docText(t, m, d) {
  if (!t) { $("#doc-text").innerHTML = `<p class="warn">${(m.files || []).length ? "הטקסט של המסמך הזה לא חולץ. אפשר לקרוא אותו בקובץ המקורי." : "באתר הרשמי לא צורף קובץ לרשומה הזאת."}</p>`; return; }
  const cl = new Map((m.cl || []).map(c => [c[1], c[0]])); let o = 0;
  const warn = m.ocr ? `<p class="warn">המסמך פורסם כתמונה סרוקה, והטקסט זוהה אוטומטית.${d.k === "hi" ? " ההנחיות ההיסטוריות הודפסו במכונת כתיבה, ולכן יש בהן לא מעט שגיאות קריאה." : " ייתכנו בו שגיאות קריאה."} לציטוט יש לפתוח את המקור.</p>` : "";
  $("#doc-text").innerHTML = warn + t.split("\n").map(l => {
    const a = o; o += l.length + 1; if (!l.trim()) return "";
    let n; for (let j = a; j < a + Math.min(4, l.length) && n === undefined; j++) n = cl.get(j);
    return `${m.rul_at === a ? `<h3 class="rul-h">פסק הדין</h3>` : ""}<p data-o="${a}">${esc(l)}</p>${n !== undefined ? `<button type="button" class="cl-link" data-clink="${esc(n)}" aria-label="העתקת קישור לסעיף ${esc(n)}">קישור לסעיף ${esc(n)}</button>` : ""}`;
  }).join("");
}
function jump(at) {
  let p = null; for (const x of $$("#doc-text p[data-o]")) { if (+x.dataset.o > at) break; p = x; } if (!p) return;
  p.scrollIntoView({block: "center", behavior: reduce ? "auto" : "smooth"}); p.classList.add("flash"); setTimeout(() => p.classList.remove("flash"), 2600);
}
function mark(re) {
  for (const p of $$("#doc-text p[data-o]")) p.innerHTML = re ? highlight(p.textContent, re) : esc(p.textContent);
  marks = $$("#doc-text mark"); markAt = -1; $("#find-count").textContent = re ? nf(marks.length) : "";
}
function step(k) {
  if (!marks.length) return; marks[markAt]?.classList.remove("cur");
  markAt = (markAt + k + marks.length) % marks.length; marks[markAt].classList.add("cur"); marks[markAt].scrollIntoView({block: "center"});
  $("#find-count").textContent = `${nf(markAt + 1)}/${nf(marks.length)}`;
}
async function find() {
  const q = $("#find-in").value.trim(); if (!q) { mark(null); return; }
  let re = null; try { await openEngine(); re = hlRegex(engine.run(q, {...OPT(), substring: false}).hl); } catch { /* the plain search below is enough */ }
  mark(re); if (!marks.length) mark(new RegExp(reEsc(q), "gu")); step(1);
}
const li = (j, extra = "") => `<li><button type="button" data-open="${esc(D[j].id)}">${esc((D[j].no ? D[j].no + " · " : "") + D[j].t)}<small>${esc([oneOf(D[j], V), fmtDate(D[j].d), extra].filter(Boolean).join(" · "))}</small></button></li>`;
const AREA = {fields_src: {source: "מהרשימה הרשמית", text: "זוהו אוטומטית"}, date_src: {source: "מהרשימה הרשמית", text: "נקרא מתוך המסמך"}};
function side(d, i, m, sim) {
  const row = (k, v) => v ? `<dt>${k}</dt><dd>${v}</dd>` : "", picks = g => valsOf[g](d).map(v => `<button type="button" class="link" data-add="${g}" data-v="${esc(v)}">${esc(v)}</button>`).join(", ");
  const box = (h, rows) => rows.length ? `<h3>${h}</h3><ul class="near">${rows.join("")}</ul>` : "", ups = [...(m.updates || [])].reverse();
  const laws = (m.laws || []).map(([x, n, sec]) => { const name = typeof x === "number" ? V.laws[x] : x; return `<li><button type="button" data-law="${esc(name)}">${esc(name)}<small>${esc([sec?.length ? `סעיפים ${sec.slice(0, 6).map(s => s[0]).join(", ")}` : "", many(n, "אזכור אחד", "אזכורים")].filter(Boolean).join(" · "))}</small></button></li>`; });
  const cases = (m.cases || []).map(([no, name, at]) => at >= 0 ? li(at, "העמדה נמצאת במאגר") : `<li><button type="button" data-ask="&quot;${esc(no.replace(/^[^\d]+/, ""))}&quot;" data-askmode="exact">${esc([no, name].filter(Boolean).join(" "))}<small>כל המסמכים שמזכירים את פסק הדין</small></button></li>`);
  const like = (sim?.[d.id] || []).filter(([j]) => D[j] && j !== i), toc = (m.cl || []).filter(c => c[2]);
  $("#doc-side").innerHTML = `${toc.length > 2 ? `<details class="toc" open><summary>סעיפי המסמך</summary><ol>${toc.map(c => `<li><button type="button" data-jump="${c[1]}"><b class="num">${esc(c[0])}</b> ${esc(c[2].slice(0, 90))}</button></li>`).join("")}</ol></details>` : ""}
    <dl class="facts">${row("מספר", esc(d.no || ""))}${row("מספר קודם", esc([].concat(m.old_no || []).join(", ")))}${row("הליך", esc(m.case || ""))}${row("ערכאה", picks("ct"))}${row("פרק", picks("ch"))}${row("נושא", esc((m.issues || m.sub || []).join(", ")))}${row("תחום", picks("f"))}${d.k === "ap" || d.k === "jl" ? row("סיווג במקור", picks("tg")) : ""}${row("מחלקה", picks("dp"))}${row("חתימה", picks("sg"))}${row("כתב או כתבה", esc(m.author || ""))}${row("בשם המדינה", esc(m.counsel || ""))}
    ${row("משרד", picks("of"))}${row("תחום פעילות", picks("ac"))}${row("אוכלוסייה", picks("po"))}${row("סוג הגוף", picks("bo"))}${row("אזור", picks("ar"))}${row("מקומות שנזכרים", d.pl ? valsOf.pl(d).slice(0, 12).map(v => `<button type="button" class="link" data-add="pl" data-v="${esc(v)}">${esc(v)}</button>`).join(", ") + (d.pl.length > 12 ? ` ועוד ${d.pl.length - 12}` : "") : "")}${row("תקנה תקציבית", esc([].concat(m.budget || []).join(", ")))}${row("תחילה", fmtDate(m.start))}${row("ילקוט הפרסומים", esc(m.gazette || ""))}
    ${row("להערות עד", fmtDate(d.un))}${row("הערות שנרשמו", d.k === "me" && d.nt ? nf(d.nt) : "")}${row("פרסום ראשון", fmtDate(m.first))}${row("עדכונים", ups.length ? ups.slice(0, 12).map(fmtDate).join(", ") + (ups.length > 12 ? "…" : "") : "")}${row("עמודים", m.pages ? nf(m.pages) : "")}</dl>
    ${box("ההנחיה שבאה במקומה", (m.newer || []).map(j => li(j)))}${box("הנוסח ההיסטורי של ההנחיה", (m.older || []).map(j => li(j)))}
    ${box("הנחיות שהמסמך מפנה אליהן", (m.gl || []).slice(0, 8).map(j => li(j)))}${box(`מי מפנה להנחיה הזאת${(m.by || []).length > 6 ? ` (${nf(m.by.length)})` : ""}`, (m.by || []).slice(0, 6).map(j => li(j)))}
    ${box("חיקוקים שהמסמך מזכיר", laws.slice(0, 8))}${box("פסקי דין שהמסמך מזכיר", cases.slice(0, 8))}
    ${box("מסמכים קרובים בתוכן", like.slice(0, 6).map(([j]) => li(j)))}
    <p class="provenance">הכותרת היא ${m.own_title ? "שלנו, כי ברשימה הרשמית אין כותרת" : "מהרשימה הרשמית"}. ${d.d ? `התאריך ${AREA.date_src[m.date_src] || "זוהה אוטומטית"}.` : "לא נמצא תאריך."} התחומים ${m.fields_src === "source" ? "נקבעו לפי הסיווג הרשמי" : "זוהו אוטומטית לפי מילים"}. החיקוקים, פסקי הדין וההנחיות שהמסמך מזכיר זוהו אוטומטית. הנוסח המחייב הוא המסמך המקורי.</p>`;
}
function closeDoc() { const d = $("#doc"); if (d.open) d.close(); }

/* ---------- views and address ---------- */
const VIEWS = ["search", "sources", "guides", "support", "memos", "court", "links", "trends", "analysis", "body", "about", "films", "quality"], started = {}, api = {};
/** the tab each view belongs to; the sub-tabs themselves are in index.html */
const SEC = {search: "search", sources: "browse", guides: "browse", court: "browse", memos: "browse", support: "browse", links: "browse", analysis: "research", trends: "research", about: "about", body: "about", films: "about", quality: "about"};
const toolOf = p => new URLSearchParams(p || "").get("tool") || "build";
let tabName = "";
function tabs() {
  const sec = SEC[S.view], tool = S.view === "analysis" ? toolOf(S.p) : null, mark = (a, on, v) => { a.classList.toggle("on", on); on ? a.setAttribute("aria-current", v) : a.removeAttribute("aria-current"); };
  document.body.dataset.page = S.view; $("#subbar").hidden = sec === "search"; tabName = "";
  for (const a of $$("#nav a")) mark(a, a.dataset.tab === sec, sec === "search" ? "page" : "true");
  for (const n of $$("#subbar nav")) {
    n.hidden = n.dataset.sub !== sec; if (n.hidden) continue;
    for (const a of $$("a", n)) {
      const on = a.dataset.view === S.view && (tool === null || a.dataset.tool === tool); mark(a, on, "page"); if (!on) continue;
      tabName = a.textContent; const r = a.getBoundingClientRect(), b = n.getBoundingClientRect();      // on a phone the row scrolls: bring the open one into sight
      if (r.left < b.left + 24 || r.right > b.right - 24) n.scrollLeft += r.left + r.width / 2 - b.left - b.width / 2;
    }
  }
}
let quiet = false;
const ctx = {get D() { return D; }, get V() { return V; }, byId, valsOf, open, openDoc, li, chip, metaLine, badges, addFilter, setView, ask, year, goTo, toast, isCurrent: v => S.view === v, setParam: v => { S.p = v; tabs(); sync(); }, get param() { return S.p; }};
const BOOT = {
  guides: () => import("./guides.js?v=5").then(m => m.start(ctx)),
  support: () => import("./support.js?v=5").then(m => m.start(ctx)),
  memos: () => import("./memos.js?v=5").then(m => m.start(ctx)),
  court: () => import("./court.js?v=5").then(m => m.start(ctx)),
  links: () => import("./links.js?v=5").then(m => { api.links = m; return m.start(ctx); }),
  trends: () => import("./trends.js?v=5").then(m => m.start(ctx)),
  analysis: () => import("./analysis.js?v=5").then(async m => { await m.start(ctx); api.analysis = m; }),
  quality: () => import("./quality.js?v=5").then(m => m.start(ctx)),
  films: () => import("./films.js?v=5").then(async m => { await m.start(ctx); api.films = m; }),
  about: () => import("./marks.js?v=5").then(m => m.cdoLogo($("#cdologo"))),
  body: () => Promise.all([import("./marks.js?v=5").then(m => { $("#b-mark").innerHTML = m.LAW; }), import("./films.js?v=5").then(m => m.posters($("#view-body")))]),
};
function setView(v, {push = true, param = null} = {}) {
  if (!VIEWS.includes(v)) v = "search"; if (v !== S.view || param !== null) S.p = param; S.view = v;
  for (const x of VIEWS) $("#view-" + x).hidden = x !== v;
  tabs();
  if (push) { sync(true); scrollTo({top: 0, behavior: "instant"}); }
  reveal();
  if (BOOT[v] && !started[v]) started[v] = BOOT[v]().then(() => reveal(), e => { console.error(e); started[v] = null; toast("הלשונית לא נטענה. נסו שוב בעוד רגע."); });
  else if (v === "links" && S.p) started.links.then(() => api.links?.pick(S.p));
  else if (v === "films") started.films.then(() => api.films?.show(S.p));
  else if (v === "analysis") started.analysis.then(() => api.analysis?.show(S.p));
  if (v === "body" && /^[sb]-[a-z]+$/.test(S.p || "")) started.body?.then(() => document.getElementById(S.p)?.scrollIntoView({block: "start", behavior: "instant"}));
  return started[v] || Promise.resolve();
}
function hash() {
  const p = new URLSearchParams(); if (S.q) p.set("q", S.q); if (S.mode !== "smart") p.set("mode", S.mode); if (!S.morph) p.set("morph", "0");
  for (const g of GROUPS) if (S.f[g].size) p.set(g, [...S.f[g]].join("|"));
  if (S.y0) p.set("from", S.y0); if (S.y1) p.set("to", S.y1); if (S.sort !== "rel") p.set("sort", S.sort); if (S.view !== "search") { p.set("view", S.view); if (S.p) p.set("p", S.p); } if (S.doc) { p.set("doc", S.doc); if (S.c !== null) p.set("c", S.c); }
  return p.toString();
}
function sync(push = false) {
  document.title = S.doc && byId.has(S.doc) ? `${D[byId.get(S.doc)].t} · ${TITLE}` : S.view === "search" || !tabName ? TITLE : `${tabName} · ${TITLE}`;
  if (quiet) return; const h = hash(), here = location.pathname + location.search, u = here + (h ? "#" + h : "");
  if (u !== here + location.hash) push ? history.pushState(null, "", u) : history.replaceState(null, "", u);
}
let fresh = true;
async function fromHash() {
  const p = new URLSearchParams(location.hash.slice(1)), was = S.q + S.mode + S.morph; quiet = true;
  S.q = p.get("q") || ""; S.mode = p.get("mode") === "exact" ? "exact" : "smart"; S.morph = p.get("morph") !== "0";
  for (const g of GROUPS) S.f[g] = new Set((p.get(g) || "").split("|").filter(v => v && (g !== "k" || KIND[v]) && (g !== "x" || FLAG[v])));
  S.y0 = +p.get("from") || 0; S.y1 = +p.get("to") || 0; S.sort = SORT[p.get("sort")] ? p.get("sort") : "rel"; S.doc = p.get("doc"); S.c = p.get("c");
  $("#q").value = S.q; grow(); $("#opt-sort").value = S.sort; modes(); setView(p.get("view") || "search", {push: false, param: p.get("p")});
  const doc = S.doc, clause = S.c, run = fresh || was !== S.q + S.mode + S.morph; fresh = false; await needLaws();
  if (run) search(); else render();
  if (!doc) closeDoc(); else if (cur !== doc || !$("#doc").open) openDoc(doc, {push: false, clause});
  quiet = false; sync();
}
function modes() {
  for (const b of $$("[data-mode]")) { const on = b.dataset.mode === S.mode; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); b.tabIndex = on ? 0 : -1; }
  const m = $("#morph-btn"); m.classList.toggle("on", S.morph); m.setAttribute("aria-pressed", S.morph);
}
function ask(q, mode, f) {
  if (f) { reset(); for (const [g, vs] of Object.entries(f)) S.f[g] = new Set(vs); }
  S.q = q; if (mode) S.mode = mode; modes(); $("#q").value = q; grow(); closeDoc(); if ($("#guide").open) $("#guide").close();
  if (S.view !== "search") setView("search"); sync(true); return search({scroll: true});
}
function addFilter(f, {only = false} = {}) {                 // only: instead of the current search, not on top of it
  if (only) { reset(); S.q = ""; $("#q").value = ""; }
  if (f.y) [S.y0, S.y1] = f.y;
  for (const [g, vs] of Object.entries(f)) if (S.f[g]) for (const v of vs) S.f[g].add(v);
  closeDoc(); if (S.view !== "search") setView("search"); sync(true);
  if (only) search().then(toResults); else refilter().then(toResults);
}
function grow() { const t = $("#q"); t.style.height = "auto"; t.style.height = Math.min(160, t.scrollHeight) + "px"; }
/** a calendar entry for the last day to comment */
export function ics(id) {
  const d = D[byId.get(id)]; if (!d?.un) return;
  const day = d.un.replace(/-/g, ""), next = new Date(Date.parse(d.un) + 864e5).toISOString().slice(0, 10).replace(/-/g, ""), t = x => x.replace(/([\\;,])/g, "\\$1").replace(/\n/g, " ");
  const fold = l => { const out = []; let s = "", n = 0; for (const c of l) { const b = new TextEncoder().encode(c).length; if (n + b > 73) { out.push(s); s = " "; n = 1; } s += c; n += b; } return [...out, s].join("\r\n"); };
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//yeutz-vehakika-portal//HE", "BEGIN:VEVENT", `UID:${id}@legislation-comments`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}`, `DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${next}`, `SUMMARY:${t("יום אחרון להערות: " + d.t)}`,
    `DESCRIPTION:${t("הגשת הערות באתר החקיקה הממשלתי: https://www.tazkirim.gov.il/s/legislativeworkactivity/" + id.slice(3))}`, "BEGIN:VALARM", "TRIGGER:-P2D", "ACTION:DISPLAY", "DESCRIPTION:" + t(d.t), "END:VALARM", "END:VEVENT", "END:VCALENDAR"];
  download("יום-אחרון-להערות.ics", L.map(fold).join("\r\n"), "text/calendar");
}

/* ---------- the front page ---------- */
const eye = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { e.target.classList.add("in"); eye.unobserve(e.target); } }, {threshold: .06});
function reveal() { for (const e of $$(".reveal:not(.in)")) if (e.offsetParent) eye.observe(e); }
function tiles() {
  const n = {}; for (const d of D) n[d.k] = (n[d.k] || 0) + 1;
  $("#sources").innerHTML = Object.entries(KIND).map(([k, v]) => `<button type="button" class="srcard s-${k}" data-srcf="${k}" aria-pressed="false"><b class="num">${nf(n[k] || 0)}</b><span>${v.label}</span><small>${v.sub}</small></button>`).join("");
  $("#suggest").innerHTML = `<span>לדוגמה:</span>` + EXAMPLES.slice(0, 3).map(q => `<button type="button" data-ask="${esc(q)}" data-askmode="smart">${esc(q)}</button>`).join("");
  for (const b of $$("#uses .use")) { const f = Object.entries(USES[b.dataset.use]), c = D.filter(d => f.every(([g, vs]) => valsOf[g](d).some(v => vs.includes(v)))).length; $("small", b).textContent = `${nf(c)} מסמכים`; }
  $("#total").textContent = nf(D.length);
  for (const b of $$("[data-src-n]")) b.textContent = nf(n[b.dataset.srcN] || 0);
  for (const s of $$("[data-src-y]")) { const ys = D.filter(d => d.k === s.dataset.srcY).map(year).filter(Boolean); s.textContent = `${Math.min(...ys)}–${Math.max(...ys)}`; }
  const o = D.filter(open).sort((a, b) => a.un.localeCompare(b.un));
  $("#open-n").textContent = o.length ? nf(o.length) : "0"; $("#open-h").textContent = o.length === 1 ? "הצעה אחת פתוחה עכשיו להערות הציבור" : o.length ? "הצעות פתוחות עכשיו להערות הציבור" : "הצעות פתוחות להערות, לפי הנתונים שנאספו כאן";
  $("#open-list").innerHTML = o.slice(0, 3).map(d => `<li><button type="button" data-open="${esc(d.id)}">${esc(d.t)}<small>${leftText(daysTo(d.un))}</small></button></li>`).join("");
}
function exportCsv() {
  const head = ["סוג", "מספר", "כותרת", "תאריך", "תחומים", "משרד, מחלקה או ערכאה", "תמצית", "להערות עד", "קישור"];
  download("תוצאות-חיפוש.csv", csvText([head, ...shown().map(i => { const d = D[i]; return [oneOf(d, V), d.no || "", d.t, fmtDate(d.d), valsOf.f(d).join("; "), [...valsOf.of(d), ...valsOf.dp(d), ...valsOf.ct(d)].join("; "), d.sum || "", fmtDate(d.un), location.origin + location.pathname + "#doc=" + d.id]; })]));
}

/* ---------- clicks ---------- */
const CLICK = {
  open: (x, e) => { e.preventDefault(); openDoc(x.open, {at: x.at === undefined ? null : +x.at, say: x.say || null, clause: x.c ?? null}); },
  jump: x => jump(+x.jump),
  clink: x => copy(`${location.origin}${location.pathname}#doc=${encodeURIComponent(cur)}&c=${encodeURIComponent(x.clink)}`, `הקישור לסעיף ${x.clink} הועתק`),
  ics: x => ics(x.ics),
  ask: x => ask(x.ask, x.askmode, x.askk ? {k: x.askk.split("|")} : null),
  gq: x => ask(x.gq, x.gm || (SYNTAX.test(x.gq) ? "exact" : "smart")),
  srcf: x => { const on = S.f.k.has(x.srcf) && S.view === "search"; S.f.k.clear(); if (!on) S.f.k.add(x.srcf); closeDoc(); if (S.view !== "search") setView("search"); refilter().then(toResults); },
  add: x => addFilter({[x.add]: [x.v]}),
  only: x => addFilter(JSON.parse(x.only), {only: true}),
  drop: x => { if (x.drop === "y") S.y0 = S.y1 = 0; else S.f[x.drop].delete(x.v); refilter(); },
  law: x => { closeDoc(); setView("links", {param: x.law}); },
  clear: () => { reset(); refilter(); },
  retry: () => search(),
  unsave: x => { store.set("saved", store.get("saved", []).filter((_, i) => i !== +x.unsave)); savedList(); saveState(); },
  closeDrawer, closeGuide: () => $("#guide").close(),
  dact: x => {
    const d = D[byId.get(cur)], id = cur; if (!d) return;
    if (x.dact === "link") copy(location.origin + location.pathname + "#doc=" + encodeURIComponent(id), "הקישור הועתק");
    if (x.dact === "cite") copy([d.k === "gl" ? `הנחיית היועץ המשפטי לממשלה${d.no ? ` מס' ${d.no}` : ""}` : d.k === "hi" ? `הנחיה היסטורית של היועץ המשפטי לממשלה${d.no ? ` מס' ${d.no}` : ""}` : oneOf(d, V), `"${d.t}"`, d.d && `(${fmtDate(d.d)})`].filter(Boolean).join(" "), "ההפניה הועתקה");
    if (x.dact === "print") print();
  },
  use: x => { const f = USES[x.use], on = $(`[data-use="${x.use}"]`).getAttribute("aria-pressed") === "true"; if (on) { reset(); refilter(); } else addFilter(f, {only: true}); },
  view: (x, e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); closeDoc(); if ($("#guide").open) $("#guide").close();
    if (x.view === "search" && (x.home !== undefined || S.view === "search")) { reset(); S.q = $("#q").value = ""; search(); }
    if (x.tool && S.view === "analysis" && api.analysis) { api.analysis.tool(x.tool); scrollTo({top: 0, behavior: "instant"}); return; }
    const ready = setView(x.view, x.filmgo ? {param: x.filmgo} : x.tool ? {param: x.tool === "build" ? "" : "tool=" + x.tool} : undefined); if (x.to) ready.then(() => requestAnimationFrame(() => goTo(x.to)));
  },
  to: x => goTo(x.to),
};
function goTo(id) { const t = $("#" + id); if (!t) return; t.scrollIntoView({behavior: reduce ? "auto" : "smooth", block: "start"}); if (!t.hasAttribute("tabindex")) t.tabIndex = -1; t.focus({preventScroll: true}); }
function toBox() { if (S.view !== "search") setView("search"); scrollTo({top: 0, behavior: reduce ? "auto" : "smooth"}); $("#q").focus({preventScroll: true}); }
const KEYS = Object.keys(CLICK), SEL = KEYS.map(k => `[data-${k.replace(/[A-Z]/g, c => "-" + c.toLowerCase())}]`).join(",");
function events() {
  document.addEventListener("click", e => { const t = e.target.closest(SEL); if (!t) return; const k = KEYS.find(n => t.dataset[n] !== undefined); CLICK[k](t.dataset, e); });
  $("#qform").addEventListener("submit", e => { e.preventDefault(); S.q = $("#q").value.trim(); if (innerWidth < 760) $("#q").blur(); sync(true); search({scroll: true}); });
  $("#q").addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("#qform").requestSubmit(); } });
  $("#q").addEventListener("input", grow); $("#q").addEventListener("focus", () => openEngine().catch(() => {}), {once: true});
  const mb = $$("[data-mode]"), turnTo = b => { S.mode = b.dataset.mode; modes(); if (S.q) search(); else sync(); };
  for (const b of mb) { b.addEventListener("click", () => turnTo(b)); b.addEventListener("keydown", e => { if (/^Arrow/.test(e.key)) { e.preventDefault(); const o = mb.find(x => x !== b); turnTo(o); o.focus(); } }); }
  $("#morph-btn").onclick = () => { S.morph = !S.morph; modes(); if (S.q) search(); else sync(); };
  $("#syntax-btn").onclick = $("#help-btn").onclick = () => $("#guide").showModal(); $("#open-filters").onclick = $("#adv").onclick = openDrawer;
  $("#hq").addEventListener("submit", e => { e.preventDefault(); const q = $("#hq-in").value.trim(); $("#hq-in").value = ""; if (q) { reset(); ask(q, "smart"); } else toBox(); }); $("#clear").onclick = CLICK.clear;
  $("#share").onclick = () => copy(location.href, "הקישור לחיפוש הועתק"); $("#export").onclick = exportCsv; $("#save").onclick = toggleSave;
  $("#opt-sort").onchange = e => { S.sort = e.target.value; S.n = PAGE; render(); };
  $("#more").onclick = () => { const at = S.n; S.n += PAGE; render(); $(`#list li:nth-child(${at + 1}) a`)?.focus({preventScroll: true}); };
  $("#drawer").addEventListener("change", e => {
    const t = e.target, v = t.value;
    if (t.dataset.fg) t.checked ? S.f[t.dataset.fg].add(v) : S.f[t.dataset.fg].delete(v);
    if (t.id === "y-from") S.y0 = +v || 0; if (t.id === "y-to") S.y1 = +v || 0; if (S.y0 && S.y1 && S.y0 > S.y1) [S.y0, S.y1] = [S.y1, S.y0];
    if (t.id === "law-in" && v) { if (V.laws.includes(v)) { S.f.l.add(v); t.value = ""; } else { toast("החיקוק לא נמצא. בחרו מהרשימה שנפתחת"); return; } }
    refilter();
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") closeDrawer();
    if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.target.closest("input,textarea,select,dialog") && $("#drawer").hidden) { e.preventDefault(); toBox(); }
  });
  $("#doc-close").onclick = closeDoc; $("#doc").addEventListener("close", () => { cur = null; if (S.doc) { S.doc = S.c = null; sync(true); } });
  for (const d of $$("dialog")) d.addEventListener("click", e => { if (e.target === d) d.close(); });
  let ft; $("#find-in").addEventListener("input", () => { clearTimeout(ft); ft = setTimeout(find, 220); });
  $("#find-in").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); step(e.shiftKey ? -1 : 1); } });
  $("#find-next").onclick = () => step(1); $("#find-prev").onclick = () => step(-1);
  addEventListener("popstate", fromHash); addEventListener("hashchange", () => { if (decodeURIComponent(location.hash.slice(1)) !== decodeURIComponent(hash())) fromHash(); });
}
async function boot() {
  const DB = await load("decisions.json"); D = DB.d; V = DB.v; D.forEach((d, i) => { d.i = i; byId.set(d.id, i); if (d.no && (d.k === "gl" || d.k === "hi")) byNo.set(d.no, d.k === "gl" ? [i, ...(byNo.get(d.no) || [])] : [...(byNo.get(d.no) || []), i]); });
  tiles(); savedList(); events();
  const ys = [...new Set(D.map(year))].filter(Boolean).sort((a, b) => b - a).map(y => `<option>${y}</option>`).join(""); $("#y-from").innerHTML = $("#y-to").innerHTML = `<option value="">הכול</option>` + ys;
  $("#f-laws").innerHTML = V.laws.map(x => `<option value="${esc(x)}">`).join("");
  let k = 0; const ph = () => { $("#q").placeholder = EXAMPLES[k++ % EXAMPLES.length]; }; ph(); if (!reduce) setInterval(ph, 4200);
  fromHash();
}
boot().catch(e => { console.error(e); $("#list").innerHTML = `<li class="empty">הנתונים לא נטענו. רעננו את העמוד בעוד רגע.</li>`; });
