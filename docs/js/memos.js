/* Legislation in the making: what is open for comments today, and how the stream has changed over the years. */
import {$, $$, esc, nf, many, load, fmtDate, daysTo} from "./util.js?v=3";
import {columns, legend, table, responsive} from "./charts.js?v=3";
const SITE = `<a href="https://www.tazkirim.gov.il" target="_blank" rel="noopener">באתר החקיקה הממשלתי</a>`;
export async function start(c) {
  const st = await load("stats.json"), L = c.D.filter(d => d.k === "me").sort((a, b) => b.d.localeCompare(a.d)), V = c.V; let type = "", n = 12, year = "", law = "";
  const openNow = L.filter(c.open).sort((a, b) => a.un.localeCompare(b.un)), gone = L.filter(d => d.un && !c.open(d)).sort((a, b) => b.un.localeCompare(a.un)).slice(0, 4), asOf = fmtDate(st.built);
  const card = (d, on) => {
    const k = daysTo(d.un);
    return `<li class="item mm"><div class="mm-left${on && k <= 3 ? " soon" : ""}">${!on ? `<span>נסגר</span><b class="num sm">${fmtDate(d.un)}</b>` : k === 0 ? `<b class="sm">היום</b><span>היום האחרון</span>` : `<b class="num">${k}</b><span>${k === 1 ? "יום נשאר" : "ימים נשארו"}</span>`}</div>
    <div><div class="meta"><span class="src s-me">${esc(V.mtypes[d.mt])}</span><span>פורסם <span class="num">${fmtDate(d.d)}</span></span>${d.nt ? `<span>${many(d.nt, "הערה אחת נרשמה", "הערות נרשמו")}</span>` : ""}</div>
    <h3><a href="#doc=${encodeURIComponent(d.id)}" data-open="${esc(d.id)}">${esc(d.t)}</a></h3>${d.sum ? `<p class="snip">${esc(d.sum)}</p>` : ""}
    ${on ? `<div class="chips"><a class="btn small-btn" href="https://www.tazkirim.gov.il/s/legislativeworkactivity/${esc(d.id.slice(3))}" target="_blank" rel="noopener">כתיבת הערה באתר החקיקה</a><button type="button" class="btn small-btn" data-ics="${esc(d.id)}">תזכורת ליומן</button></div>` : ""}</div></li>`;
  };
  $("#mm-open").innerHTML = openNow.length ? `<p class="muted">${many(openNow.length, "הצעה אחת פתוחה", "הצעות פתוחות")} היום להערות, מתוך הנתונים שנאספו ב־${asOf}. הצעות שפורסמו אחר כך נמצאות ${SITE}.</p><ol class="list">${openNow.map(d => card(d, true)).join("")}</ol>`
    : `<p class="empty">כל ההצעות שנאספו כאן עד ${asOf} כבר נסגרו להערות. הצעות חדשות נמצאות ${SITE}.</p>`;
  $("#mm-gone").innerHTML = `<ol class="list">${gone.map(d => card(d, false)).join("")}</ol>`;

  /* charts */
  const ys = Object.keys(st.memoTypes).map(Number).filter(y => y >= 2009), rest = t => Object.entries(t).filter(([k]) => !/תזכיר|תקנות/.test(k)).reduce((a, [, v]) => a + v, 0);
  const keys = [{name: "תזכירי חוק", c: "--c1"}, {name: "טיוטות תקנות", c: "--c2"}, {name: "נהלים ומבחני תמיכה", c: "--c3"}];
  const rows = ys.map(y => { const t = st.memoTypes[y]; return {label: String(y), parts: [t["תזכיר חוק"] || 0, t["טיוטת תקנות"] || 0, rest(t)]}; });
  $("#mm-keys").innerHTML = legend(keys); responsive($("#mm-years"), w => stacked(w, rows, keys));
  $("#mm-years-t").innerHTML = table(["שנה", ...keys.map(k => k.name), "סך הכול"], rows.map(r => [r.label, ...r.parts.map(nf), nf(r.parts.reduce((a, b) => a + b, 0))]));
  const wy = Object.keys(st.window), days = y => Math.round(st.window[y][0] * 10) / 10;
  responsive($("#mm-window"), w => columns(w, wy.map(y => ({label: y, v: days(y), tip: `<b>${y}</b><br>חציון: ${days(y)} ימים<br>${nf(st.window[y][1])} פרסומים`})), {h: 210, color: "--c1", title: "מספר הימים החציוני להערות הציבור, לפי שנה"}));
  $("#mm-window-t").innerHTML = table(["שנה", "חציון הימים להערות", "פרסומים שנבדקו", "מתוכם סומנו כתקופה מקוצרת"], wy.map(y => [y, days(y), nf(st.window[y][1]), nf(st.short[y]?.[0] || 0)]));

  /* the list */
  $("#mm-types").innerHTML = [["", "הכול"], ...V.mtypes.map((t, i) => [String(i), t])].map(([v, t]) => `<button type="button" role="radio" data-mt="${v}">${esc(t)}</button>`).join("");
  $("#mm-year").innerHTML = `<option value="">כל השנים</option>` + [...new Set(L.map(c.year))].sort((a, b) => b - a).map(y => `<option>${y}</option>`).join("");
  const lawN = new Map(); for (const d of L) for (const x of (d.l || []).slice(0, 3)) lawN.set(x, (lawN.get(x) || 0) + 1);
  $("#mm-laws").innerHTML = [...lawN].sort((a, b) => b[1] - a[1]).map(([x]) => `<option value="${esc(V.laws[x])}">`).join("");
  const draw = () => {
    for (const b of $$("[data-mt]")) { const on = b.dataset.mt === type; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); }
    const li = law ? V.laws.indexOf(law) : -1, r = L.filter(d => (type === "" || d.mt === +type) && (!year || c.year(d) === +year) && (li < 0 || d.l?.includes(li)));
    $("#mm-count").textContent = many(r.length, "פרסום אחד", "פרסומים"); $("#mm-list").innerHTML = r.slice(0, n).map(d => c.li(d.i, d.nt ? many(d.nt, "הערה אחת", "הערות") : "")).join("") || `<li class="empty">אין פרסום שמתאים לבחירה הזאת.</li>`; $("#mm-more").hidden = r.length <= n;
  };
  $("#view-memos").addEventListener("click", e => { const b = e.target.closest("[data-mt]"); if (b) { type = b.dataset.mt; n = 12; draw(); } });
  $("#mm-year").onchange = e => { year = e.target.value; n = 12; draw(); }; $("#mm-more").onclick = () => { n += 20; draw(); };
  $("#mm-law").onchange = e => { law = e.target.value.trim(); if (law && !V.laws.includes(law)) { c.toast("החיקוק לא נמצא. בחרו מהרשימה שנפתחת"); law = ""; } n = 12; draw(); };
  draw();
}
/** stacked columns with a common zero: how many of each kind were published in each year */
function stacked(w, rows, keys, h = 250) {
  const L = 40, B = 26, T = 18, sum = r => r.parts.reduce((a, b) => a + b, 0), max = Math.ceil(Math.max(...rows.map(sum)) / 50) * 50 || 50, bw = (w - L - 4) / rows.length, H = h - T - B, Y = t => T + H * (1 - t);
  const grid = [0, .5, 1].map(t => `<line x1="${L}" x2="${w}" y1="${Y(t)}" y2="${Y(t)}" class="grid"/><text x="${L - 6}" y="${Y(t) + 4}" text-anchor="end">${nf(max * t)}</text>`).join("");
  return `<svg class="ch" width="${w}" height="${h}" role="img" aria-label="מספר התזכירים והטיוטות שפורסמו בכל שנה, לפי סוג">${grid}${rows.map((r, i) => {
    const x = L + i * bw, gap = Math.min(10, Math.max(3, bw * .28)); let y = T + H;
    const tip = `<b>${r.label}</b> · ${nf(sum(r))} פרסומים<br>` + keys.map((k, j) => r.parts[j] ? `<i style="background:var(${k.c})"></i>${k.name}: ${nf(r.parts[j])}` : "").filter(Boolean).join("<br>");
    const bars = keys.map((k, j) => { const hh = H * r.parts[j] / max; y -= hh; return hh ? `<rect x="${x + gap / 2}" y="${y + 1}" width="${bw - gap}" height="${Math.max(1, hh - 2)}" rx="2" fill="var(${k.c})"/>` : ""; }).join("");
    return `<g data-tip="${esc(tip)}"><rect x="${x}" y="${T}" width="${bw}" height="${H}" fill="transparent"/>${bars}${bw > 26 ? `<text x="${x + bw / 2}" y="${y - 5}" text-anchor="middle" class="val">${nf(sum(r))}</text>` : ""}<text x="${x + bw / 2}" y="${h - 8}" text-anchor="middle">${bw < 32 ? "'" + r.label.slice(2) : r.label}</text></g>`;
  }).join("")}</svg>`;
}
