/* The finder for non-profits: a few answers, and the support tests that fit them. */
import {$, $$, esc, nf, many, load, fmtDate} from "./util.js?v=4";
const ASK = [["ac", "act", "במה אתם עוסקים?"], ["po", "pop", "למי הפעילות מיועדת?"], ["bo", "body", "איזה סוג גוף אתם?"], ["ar", "area", "יש לפעילות אזור מסוים?"]];
export async function start(c) {
  const U = await load("support.json"), box = $("#su-list"), P = {ac: new Set(), po: new Set(), bo: new Set(), ar: new Set()}, now = new Date().getFullYear();
  let n = 10, office = "", since = now - 5, wide = true;
  const p0 = new URLSearchParams(c.param || ""); for (const g in P) for (const v of (p0.get(g) || "").split("|")) if (v) P[g].add(v); office = p0.get("of") || "";
  const L = c.D.filter(d => d.k === "su" && !d.st), last = d => [U[d.i]?.up, d.d].filter(Boolean).sort().at(-1) || "", vals = (g, d) => c.valsOf[g](d);
  const fresh = d => +last(d).slice(0, 4) >= since;
  /** one of the picked answers is written in the test; a test for the general public, or without a named area, fits as well unless the reader asks for an exact match */
  const fit = (g, d) => !P[g].size || vals(g, d).some(v => P[g].has(v)) || wide && (g === "po" && vals(g, d).includes("ציבור רחב") || g === "ar" && !vals(g, d).length);
  const ok = (d, skip) => Object.keys(P).every(g => g === skip || fit(g, d)) && (skip === "of" || !office || vals("of", d).includes(office)) && fresh(d);
  const sure = d => Object.keys(P).reduce((s, g) => s + (P[g].size && vals(g, d).some(v => P[g].has(v)) ? 1 : 0), 0);
  $("#su-ask").innerHTML = ASK.map(([g, , h], i) => `<fieldset class="ask"><legend><span class="num">${i + 1}</span> ${h}</legend><div class="pick" data-group="${g}"></div></fieldset>`).join("");
  $("#su-since").innerHTML = [now - 2, now - 5, now - 10, 1990].map(y => `<option value="${y}"${y === since ? " selected" : ""}>${y === 1990 ? "כל השנים" : `משנת ${y} ואילך`}</option>`).join("");
  const tally = (g, skip) => { const m = new Map(); for (const d of L) if (ok(d, skip)) for (const v of vals(g, d)) m.set(v, (m.get(v) || 0) + 1); return m; };
  function draw() {
    for (const [g, voc] of ASK) {
      const m = tally(g, g);
      $(`[data-group="${g}"]`).innerHTML = c.V[voc].map(v => [v, m.get(v) || 0]).sort((a, b) => b[1] - a[1]).map(([v, k]) => `<button type="button" data-sg="${g}" data-sv="${esc(v)}" aria-pressed="${P[g].has(v)}"${P[g].has(v) ? ' class="on"' : ""}${k || P[g].has(v) ? "" : " disabled"}>${esc(v)} <small>${nf(k)}</small></button>`).join("");
    }
    const m = tally("of", "of"); if (office && !m.has(office)) m.set(office, 0);
    $("#su-office").innerHTML = `<option value="">כל המשרדים</option>` + [...m].sort((a, b) => b[1] - a[1]).map(([v, k]) => `<option value="${esc(v)}"${v === office ? " selected" : ""}>${esc(v)} (${nf(k)})</option>`).join("");
    const picked = Object.values(P).some(x => x.size) || !!office, r = L.filter(d => ok(d)).sort((a, b) => sure(b) - sure(a) || last(b).localeCompare(last(a)));
    $("#su-count").textContent = r.length ? `${many(r.length, "מבחן אחד", "מבחנים")} ${picked ? (r.length === 1 ? "מתאים לתשובות" : "מתאימים לתשובות") : "בתקופה שנבחרה"}` : "לא נמצא מבחן שמתאים לכל התשובות";
    $("#su-go").textContent = r.length ? `הצגת ${many(r.length, "מבחן אחד", "מבחנים")}` : "אין מבחן שמתאים לכל התשובות";
    box.innerHTML = r.slice(0, n).map(card).join("") || `<li class="empty">אפשר להסיר תשובה אחת, או להרחיב את השנים.</li>`; $("#su-more").hidden = r.length <= n; $("#su-clear").hidden = !picked;
    const q = new URLSearchParams(); for (const g in P) if (P[g].size) q.set(g, [...P[g]].join("|")); if (office) q.set("of", office); if (c.isCurrent("support")) c.setParam(q.toString() || null);
  }
  function card(d) {
    const u = U[d.i] || {}, why = Object.keys(P).flatMap(g => vals(g, d).filter(v => P[g].has(v)));
    return `<li class="item"><div class="meta"><span class="src s-su">${esc(vals("of", d).join(", ") || "מבחן תמיכה")}</span>${last(d) ? `<span>עדכון אחרון <span class="num">${fmtDate(last(d))}</span></span>` : ""}${c.badges(d)}</div>
      <h3><a href="#doc=${encodeURIComponent(d.id)}" data-open="${esc(d.id)}">${esc(d.t)}</a></h3>
      ${d.sum ? `<p class="snip"><b class="pre">המטרה:</b> ${esc(d.sum)}</p>` : ""}
      <dl class="mini">${u.start > last(d) ? `<div><dt>תחילה</dt><dd class="num">${fmtDate(u.start)}</dd></div>` : ""}${u.target ? `<div><dt>למי</dt><dd>${esc(u.target.slice(0, 170))}${u.target.length > 170 ? "…" : ""}</dd></div>` : ""}${u.budget ? `<div><dt>תקנה תקציבית</dt><dd class="num">${esc([].concat(u.budget).slice(0, 4).join(", "))}</dd></div>` : ""}</dl>
      ${why.length ? `<p class="why">זוהו במבחן: ${esc(why.join(", "))}</p>` : ""}</li>`;
  }
  $("#view-support").addEventListener("click", e => {
    const b = e.target.closest("[data-sg]"); if (!b) return; const {sg, sv} = b.dataset; P[sg].has(sv) ? P[sg].delete(sv) : P[sg].add(sv); n = 10; draw();
    $$("[data-sg]").find(x => x.dataset.sg === sg && x.dataset.sv === sv)?.focus({preventScroll: true});
  });
  $("#su-office").onchange = e => { office = e.target.value; n = 10; draw(); }; $("#su-since").onchange = e => { since = +e.target.value; n = 10; draw(); }; $("#su-wide").onchange = e => { wide = e.target.checked; n = 10; draw(); };
  $("#su-go").onclick = () => { const h = $("#su-count"); h.tabIndex = -1; h.focus({preventScroll: true}); h.scrollIntoView({block: "start", behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth"}); };
  $("#su-more").onclick = () => { n += 10; draw(); }; $("#su-clear").onclick = () => { for (const g in P) P[g].clear(); office = ""; n = 10; draw(); };
  $("#su-form").addEventListener("submit", e => { e.preventDefault(); const q = $("#su-q").value.trim(); if (q) c.ask(q, "smart", {k: ["su"]}); });
  draw();
}
