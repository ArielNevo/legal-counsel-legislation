/* The five films. A frame is a function of the time: window.renderFrame(t) draws the picture on a canvas and the words above it, so render.mjs can ask for any frame.
   Every scene begins 0.8 s before its sentence and ends 0.7 s after it; the lengths come from narration/timing.json. */
const W = 1920, H = 1080, LEAD = .8, TAIL = .7, FADE = .5, $ = s => document.querySelector(s);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = x => { x = clamp(x); return x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2; }, out = x => 1 - (1 - clamp(x)) ** 3, lerp = (a, b, p) => a + (b - a) * p;
const rise = (t, at, d = .8, dy = 26) => { const p = out((t - at) / d); return `opacity:${p.toFixed(3)};transform:translateY(${((1 - p) * dy).toFixed(2)}px)`; };
const num = n => Math.round(n).toLocaleString("en-US");
const json = async u => { const r = await fetch(u); return r.ok ? r.json() : null; };
const cv = $("#c"), c = cv.getContext("2d"), pics = new Map();
const pic = src => pics.get(src) ?? pics.set(src, new Promise((ok, no) => { const i = new Image(); i.onload = () => i.decode().then(() => ok(i), no); i.onerror = () => no(new Error("no picture " + src)); i.src = src; })).get(src);
let SHOTS, CLIPS, TIME, LINES, MARK;

/* ---------- screens of the site: a window with a camera, a pointer and a light on the place that is spoken about ---------- */
const WX = 170, WY = 148, WW = 1580, WH = 889, BASE = WW / 1440;
const box = (shot, b) => Array.isArray(b) ? b : SHOTS[shot][b] ?? (() => { throw new Error(`${shot}: no ${b}`); })();
const camera = s => { const b = s.f ? box(s.shot, s.f) : [0, 0, 1440, 810], z = s.z ?? 1, k = BASE * z, cx = b[0] + b[2] / 2, cy = b[1] + b[3] / 2; return {k, x: clamp(WW / 2 - cx * k, WW - 1440 * k, 0), y: clamp(WH / 2 - cy * k, WH - 810 * k, 0)}; };
const round = (x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
function ground() { const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#16324f"); g.addColorStop(1, "#0b1c2e"); c.fillStyle = g; c.fillRect(0, 0, W, H); const r = c.createRadialGradient(W * .82, -80, 40, W * .82, -80, 1000); r.addColorStop(0, "rgba(116,180,232,.20)"); r.addColorStop(1, "rgba(116,180,232,0)"); c.fillStyle = r; c.fillRect(0, 0, W, H); }
async function screen(steps, t, say, y = 0, a = 1) {
  const at = s => LEAD + s.at * say, i = Math.max(0, steps.findLastIndex(s => at(s) <= t)), s = steps[i], q = steps[i - 1], dt = t - at(s), p = i ? ease(dt / 1.05) : 1, A = q ? camera(q) : camera(s), B = camera(s);
  const cam = {k: lerp(A.k, B.k, p), x: lerp(A.x, B.x, p), y: lerp(A.y, B.y, p)}, same = !q || q.shot === s.shot;
  c.save(); c.globalAlpha = a; c.translate(0, y); c.shadowColor = "rgba(0,0,0,.5)"; c.shadowBlur = 70; c.shadowOffsetY = 26; c.fillStyle = "#faf7ef"; round(WX, WY, WW, WH, 20); c.fill(); c.shadowColor = "transparent"; round(WX, WY, WW, WH, 20); c.clip(); c.translate(WX, WY);
  const put = (im, al) => { c.globalAlpha = a * al; c.drawImage(im, cam.x, cam.y, 1440 * cam.k, 810 * cam.k); }; c.imageSmoothingQuality = "high";
  const al = same ? 1 : clamp(dt / .4); if (al < 1) put(await pic(`shots/${q.shot}.jpg`), 1); put(await pic(`shots/${s.shot}.jpg`), al); c.globalAlpha = a;
  const ring = (b, o) => { const x = cam.x + b[0] * cam.k - 8, yy = cam.y + b[1] * cam.k - 8, w = b[2] * cam.k + 16, h = b[3] * cam.k + 16; c.save(); c.globalAlpha = a * o; c.fillStyle = "rgba(10,26,42,.42)"; c.beginPath(); c.rect(0, 0, WW, WH); c.roundRect(x, yy, w, h, 14); c.fill("evenodd"); c.strokeStyle = "#f4bf36"; c.lineWidth = 5; round(x, yy, w, h, 14); c.stroke(); c.restore(); };
  if (q?.ring && dt < .4) ring(box(q.shot, q.ring), 1 - dt / .4); if (s.ring) ring(box(s.shot, s.ring), out((dt - .55) / .5));
  const cs = steps.slice(0, i + 1).filter(x => x.cur); if (cs.length) {
    const last = cs.at(-1), P = x => { const b = box(x.shot, x.cur); return [b[0] + b[2] * .5, b[1] + b[3] * .55]; }, e = P(last), f = cs.length > 1 ? P(cs.at(-2)) : [e[0] + 260, e[1] + 240], lt = t - at(last), m = ease(lt / .95), hide = s === last ? 1 : clamp(1 - dt / .3);
    const x = cam.x + lerp(f[0], e[0], m) * cam.k, yy = cam.y + lerp(f[1], e[1], m) * cam.k, cl = lt - 1; c.globalAlpha = a * hide * clamp(lt / .25);
    if (cl > 0 && cl < .6) { c.strokeStyle = "#f4bf36"; c.lineWidth = 6 * (1 - cl / .6); c.beginPath(); c.arc(x, yy, 14 + cl * 90, 0, 7); c.stroke(); }
    const k = 1.9 * (cl > 0 && cl < .2 ? .88 : 1); c.save(); c.translate(x, yy); c.scale(k, k); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 21); c.lineTo(5, 16.4); c.lineTo(8.6, 24.4); c.lineTo(12, 22.9); c.lineTo(8.4, 15); c.lineTo(15.2, 14.6); c.closePath(); c.fillStyle = "#fff"; c.strokeStyle = "#102a43"; c.lineWidth = 1.6; c.lineJoin = "round"; c.shadowColor = "rgba(0,0,0,.4)"; c.shadowBlur = 8; c.fill(); c.shadowColor = "transparent"; c.stroke(); c.restore();
  }
  c.restore();
}
const bar = (n, h) => (t) => `<div class="bar" style="${rise(t, .1, .6, 14)}">${n ? `<i>${n}</i>` : ""}<b>${h}</b></div><div class="own">${MARK}<span>ייעוץ וחקיקה, מאגר פתוח</span></div>`;
const S = (id, n, head, steps) => ({id, steps, draw: async (t, d, say) => { ground(); await screen(steps, t, say); }, html: bar(n, head)});

/* ---------- pictures that move ---------- */
const P = (id, words, zoom = 1) => ({id, art: id, draw: async (t, d) => {
  const n = CLIPS[id]; let im, im2, mix = 0; if (n) { const v = Math.min(1, n / 24 / (d + .6)), x = clamp(t * 24 * v, 0, n - 1), i = Math.floor(x); im = await frame(id, i + 1); if (v < 1 && i + 1 < n) { mix = x - i; im2 = await frame(id, i + 2); } } else im = await pic(`art/img/${id}.png`);
  const z = 1 + .045 * zoom * (t / d), k = Math.max(W / im.naturalWidth, H / im.naturalHeight) * z, w = im.naturalWidth * k, h = im.naturalHeight * k; c.imageSmoothingQuality = "high"; c.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
  if (mix > .02) { const o = c.globalAlpha; c.globalAlpha = o * mix; c.drawImage(im2, (W - w) / 2, (H - h) / 2, w, h); c.globalAlpha = o; } // a line longer than its shot: slower, two frames mixed
  const g = c.createLinearGradient(0, H * .5, 0, H); g.addColorStop(0, "rgba(8,18,32,0)"); g.addColorStop(.62, "rgba(8,18,32,.5)"); g.addColorStop(1, "rgba(8,18,32,.82)"); c.fillStyle = g; c.fillRect(0, 0, W, H);
}, html: words});
const held = new Map(); // a few frames of a clip stay in memory, not all of them
async function frame(id, i) { const src = `clips/${id}/${String(i).padStart(4, "0")}.jpg`; if (!held.has(src)) { if (held.size > 24) held.delete(held.keys().next().value); held.set(src, new Promise((ok, no) => { const m = new Image(); m.onload = () => m.decode().then(() => ok(m), no); m.onerror = () => no(new Error(src)); m.src = src; })); } return held.get(src); }
const title = (k, h) => (t, d) => `<div class="say big" style="opacity:${1 - clamp((t - d + .6) / .5)}"><small style="${rise(t, .5)}">${k}</small><h1 style="${rise(t, .75, 1)}">${h}</h1></div><div class="tag" style="${rise(t, 1.2)}">הדמויות להמחשה</div>`;
const say = (h, k, at = .25) => (t, d) => `<div class="say" style="opacity:${1 - clamp((t - d + .5) / .4)}">${k ? `<small style="${rise(t, LEAD + at * (d - 1.5))}">${k}</small>` : ""}<p style="${rise(t, LEAD + at * (d - 1.5) + .2)}">${h}</p></div>`;
const none = () => "";

/* ---------- cards ---------- */
const N = [["חוות דעת", 85, "#5b9be6"], ["הנחיות היועמ״ש", 243, "#d97b3d"], ["הנחיות היסטוריות", 514, "#2aa596"], ["עמדות בבתי משפט", 289, "#a983d4"], ["משפט עברי", 162, "#b58f1c"], ["מבחני תמיכה", 575, "#dd6a92"], ["תזכירים וטיוטות", 1198, "#79a84e"]];
const end = {id: "end", len: 6.2, draw: async () => ground(), html: t => `<div class="end"><div class="marks" style="${rise(t, .1)}">${MARK}<img src="../docs/media/cdo-logo-sm.png" alt=""></div><h1 style="${rise(t, .4)}">ייעוץ וחקיקה, מאגר פתוח</h1><p class="url" dir="ltr" style="${rise(t, .7)}">arielnevo.github.io/legal-counsel-legislation</p><p style="${rise(t, 1)}">פיילוט של יחידת ה־CDO, משרד המשפטים. לא אתר רשמי.</p><p class="fine" style="${rise(t, 1.4)}">${FILM.story ? "הקריינות בקולו של ד״ר אריאל נבו. הקול, התמונות והתנועה הופקו בבינה מלאכותית." : "הקריינות בקולו של ד״ר אריאל נבו, והופקה בבינה מלאכותית. המסכים לקוחים מהאתר."}</p></div>`};
const opening = (id, h, k, shot) => ({id, shots: [shot], draw: async (t, d, sy) => { ground(); const p = ease((t - 1.6) / 1.6); if (p > 0) await screen([{at: 0, shot}], t, sy, 560 - 130 * p + (1 - p) * 300, p); },
  html: t => `<div class="open"><div style="${rise(t, .1)}">${MARK}</div><small style="${rise(t, .4)}">${k}</small><h1 style="${rise(t, .6, 1)}">${h}</h1></div>`});
const STAGES = ["עבודת מטה", "תזכיר לציבור", "בדיקת ההערות", "בדיקה משפטית", "ועדת שרים", "הכנסת"], THREE = [["מה הבעיה", "משפט אחד או שניים, עם דוגמה"], ["על מי היא משפיעה", "מי ירגיש את השינוי, ואיך"], ["מה אתם מציעים", "הנוסח שהייתם רוצים לראות"]];

const FILMS = {
  guide: {scenes: [
    opening("g1", "איך משתמשים במאגר", "מדריך קצר", "home"),
    S("g2", 1, "שואלים במילים שלכם", [{at: 0, shot: "home", f: "box", z: 1.25}, {at: .3, shot: "home", f: "box", z: 1.45, cur: "box", click: 1}, ...[1, 2, 3, 4, 5, 6].map(i => ({at: .5 + i * .06, shot: `type${i}`, f: "box", z: 1.45})), {at: .93, shot: "type6", f: "box", z: 1.45, cur: "go"}]),
    S("g3", 2, "קוראים ציטוטים מהמסמכים", [{at: 0, shot: "answer"}, {at: .12, shot: "answer", f: "box", z: 1.25, ring: "box"}, {at: .46, shot: "answer", f: "quote", z: 1.5, ring: "quote"}, {at: .72, shot: "results", f: "first", z: 1.15, ring: "first"}]),
    S("g4", 3, "פותחים את המסמך", [{at: 0, shot: "answer", f: "box", z: 1.25, cur: "cite"}, {at: .17, shot: "doc"}, {at: .3, shot: "doc", f: "source", z: 1.5, ring: "source"}, {at: .6, shot: "doc", f: [455, 412, 850, 135], z: 1.3, ring: [455, 412, 850, 135]}]),
    S("g5", 4, "מסננים", [{at: 0, shot: "results", cur: "filters"}, {at: .28, shot: "filter"}, {at: .46, shot: "filter", f: "years", z: 1.5, ring: "years"}, {at: .64, shot: "filter", f: "kinds", z: 1.5, ring: "kinds"}, {at: .84, shot: "filter2", f: "law", z: 1.5, ring: "law"}]),
    S("g6", 5, "מוצאים מבחן תמיכה", [{at: 0, shot: "support"}, {at: .3, shot: "support2", f: [870, 100, 420, 500], z: 1.3}, {at: .48, shot: "support2", f: [870, 100, 420, 500], z: 1.3, cur: [1047, 152, 125, 34]}, {at: .64, shot: "support3"}, {at: .72, shot: "support3", f: [125, 130, 690, 560], z: 1.1, ring: [125, 130, 690, 560]}]),
    S("g7", 6, "רואים מה פתוח להערות", [{at: 0, shot: "memos"}, {at: .4, shot: "memos2"}, {at: .55, shot: "memos2", f: "card", z: 1.5, ring: "card"}, {at: .78, shot: "memos2", f: "left", z: 1.9, ring: "left"}]),
    S("g8", "", "המסמך המקורי קובע", [{at: 0, shot: "about"}, {at: .25, shot: "about", f: "notice", z: 1.4, ring: "notice"}, {at: .62, shot: "doc", f: "source", z: 1.5, ring: "source"}]), end]},
  data: {scenes: [
    {id: "d1", draw: async () => ground(), html: (t, d) => { const p = out((t - 2) / 1.8), sum = N.reduce((a, x) => a + x[1], 0); return `<div class="count"><small style="${rise(t, .2)}">מהנתונים למעורבות</small><h1 style="${rise(t, .5, 1)}"><span class="n">${num(sum * p)}</span> מסמכים</h1><div class="stack" style="${rise(t, 1.2)}">${N.map(([, n, col], i) => `<i style="flex:${n} 0 0;background:${col};transform:scaleX(${out((t - 1.6 - i * .16) / .8)})"></i>`).join("")}</div><ul>${N.map(([k, n, col], i) => `<li style="${rise(t, 2 + i * .18)}"><i style="background:${col}"></i><b class="n">${num(n)}</b><span>${k}</span></li>`).join("")}</ul></div>`; }},
    S("d2", 1, "מתחילים בתובנות", [{at: 0, shot: "findings"}, {at: .34, shot: "findings", f: "one", z: 1.35, ring: "one"}, {at: .7, shot: "findings", f: "check", z: 1.6, ring: "check"}]),
    S("d3", 2, "בונים ניתוח משלכם", [{at: 0, shot: "build"}, {at: .3, shot: "build2"}, {at: .4, shot: "build2", f: "rows", z: 1.6, ring: "rows"}, {at: .6, shot: "build2", f: "cols", z: 1.6, ring: "cols"}, {at: .78, shot: "build2", z: 1, ring: [151, 206, 1138, 596]}]),
    S("d4", 3, "רואים על המפה", [{at: 0, shot: "map"}, {at: .35, shot: "map", f: [850, 270, 438, 530], z: 1.45}]),
    S("d5", 4, "מורידים ובודקים", [{at: 0, shot: "table", cur: "excel"}, {at: .22, shot: "table", f: "excel", z: 1.6, ring: "excel"}, {at: .52, shot: "table", f: "link", z: 1.45, ring: "link"}]),
    {id: "d6", draw: async () => ground(), html: t => `<div class="stages"><h2 style="${rise(t, .2)}">הדרך של הצעת חוק ממשלתית</h2><ol>${STAGES.map((s, i) => { const on = i === 1 ? out((t - 3.4) / .7) : 0; return `<li style="${rise(t, .6 + i * .2)}"><i style="background:rgba(244,191,54,${on});color:${on > .5 ? "#102a43" : "#fff"};transform:scale(${1 + on * .22})">${i + 1}</i><b style="color:${on > .5 ? "#f4bf36" : "#fff"}">${s}</b></li>`; }).join("")}</ol><p style="${rise(t, 4.4)}">כאן כל אדם יכול להעיר. ככלל, לפחות 21 ימים.</p><small style="${rise(t, 5)}">הנחיית היועץ המשפטי לממשלה 2.3005</small></div>`},
    S("d7", 5, "בודקים מה פתוח, ומה כבר נכתב", [{at: 0, shot: "memos2"}, {at: .12, shot: "memos2", f: "card", z: 1.4, ring: "card"}, {at: .42, shot: "links"}, {at: .55, shot: "links", f: [600, 330, 700, 300], z: 1.2}, {at: .78, shot: "memos2", f: "write", z: 1.7, ring: "write"}]),
    {id: "d8", draw: async () => ground(), html: (t, d) => `<div class="three"><h2 style="${rise(t, .2)}">הערה טובה יכולה להיות קצרה</h2><ul>${THREE.map(([a, b], i) => `<li style="${rise(t, LEAD + (d - 1.5) * [.38, .54, .76][i])}"><i>${i + 1}</i><b>${a}</b><span>${b}</span></li>`).join("")}</ul></div>`},
    {id: "d9", draw: async () => ground(), html: (t, d) => `<div class="open last"><div style="${rise(t, .1)}">${MARK}</div><h1>${["לשאול.", "לבדוק.", "להשתתף."].map((w, i) => `<span style="display:inline-block;${rise(t, LEAD + (d - 1.5) * [.3, .52, .78][i])}">${w}</span>`).join(" ")}</h1></div>`}, end]},
  home: {story: 1, scenes: [P("h1", title("סיפור על חוות דעת, 2024", "כשהבית הוא הרבה יותר מנכס")), P("h2", none), P("h3", say("הגנה לבני 70 ומעלה, לאנשים עם מוגבלות ולזכאים נוספים", "החוק", .02)), P("h4", say("״קמה חובה על יזם ליידע את כלל בעלי הדירות״", "חוות דעת, משפט אזרחי, 25.9.2024", .2)), P("h5", say("בית הורים, דירה אחרת או סכום כסף, לפי התנאים שבחוק", "אפשרויות לדוגמה", .05)), P("h6", none), end]},
  grant: {story: 1, scenes: [P("f1", title("סיפור על חקיקה, 2023", "המענק שנועד להגיע למשפחה")), P("f2", none), P("f3", none), P("f4", say("הגנה על מענקים מיוחדים מפני עיקול", "הצעת חוק ממשלתית, 25.10.2023", .25)), P("f5", say("ועדת הכספים מאשרת הגנה על מענק של 500 ש״ח לנפש", "יוני 2025", .2)), P("f6", none), end]},
  door: {story: 1, scenes: [P("n1", title("סיפור על חקיקה, 2022", "הזכות להיכנס בדלת")), P("n2", none), P("n3", say("תיקון 23 לחוק שוויון זכויות לאנשים עם מוגבלות", "יוני 2022", .2)), P("n4", say("הנציבות מודיעה על עיצום כספי של עשרות אלפי שקלים", "אוקטובר 2026", .35)), P("n5", none), P("n6", none), end]},
};

const id = new URLSearchParams(location.search).get("film"), FILM = FILMS[id];
window.renderFrame = async t => {
  const f = window.film, i = Math.max(0, f.scenes.findLastIndex(s => s.start <= t)), s = f.scenes[i], u = t - s.start, sc = FILM.scenes[i], fade = i && u < FADE ? ease(u / FADE) : 1;
  c.globalAlpha = 1; c.clearRect(0, 0, W, H);
  if (fade < 1) { const q = f.scenes[i - 1]; await FILM.scenes[i - 1].draw(q.d + u, q.d, q.say); const old = c.getImageData(0, 0, W, H), tmp = $("#o"); tmp.getContext("2d").putImageData(old, 0, 0); await sc.draw(u, s.d, s.say); c.globalAlpha = 1 - fade; c.drawImage(tmp, 0, 0); c.globalAlpha = 1; }
  else await sc.draw(u, s.d, s.say);
  $("#t").innerHTML = sc.html(u, s.d); if (f.scenes.at(-1) === s) $("#t").style.opacity = 1; // the last card stays until the end
};
[SHOTS, CLIPS, TIME, LINES, MARK] = await Promise.all([json("shots/shots.json"), json("clips/clips.json").then(x => x ?? {}), json("narration/timing.json").then(x => x ?? {}), json("narration/lines.json"), fetch("../docs/media/mark-dark.svg").then(r => r.text())]);
let at = 0; window.film = {film: id, story: !!FILM.story, scenes: FILM.scenes.map(s => { const sy = TIME[s.id] ?? (LINES[s.id] ? LINES[s.id].say.split(/\s+/).length / 2.2 : 0), d = s.len ?? LEAD + sy + TAIL + (s === FILM.scenes[0] ? .5 : 0), o = {id: s.id, start: at, d, say: sy}; at += d; return o; }), end: 0}; window.film.end = at;
await Promise.all([...FILM.scenes.flatMap(s => [...(s.steps ?? []).map(x => `shots/${x.shot}.jpg`), ...(s.shots ?? []).map(x => `shots/${x}.jpg`), ...(s.art && !CLIPS[s.art] ? [`art/img/${s.art}.png`] : [])])].map(pic));
await Promise.all(["900 60px Frank", "400 40px Heebo", "700 40px Heebo"].map(f => document.fonts.load(f, "אבג abc 123"))); await pic("../docs/media/cdo-logo-sm.png"); document.body.dataset.ready = 1;
