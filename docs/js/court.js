/* The Attorney General in court: the legal question, the position, and what the court wrote when the ruling was published with it. */
import {$, $$, esc, nf, many, load, fmtDate} from "./util.js?v=2";
const cut = (s, n) => { s = String(s || "").replace(/\s+/g, " "); return s.length <= n ? s : s.slice(0, s.lastIndexOf(" ", n)) + "…"; };
export async function start(c) {
  const A = await load("court.json"), L = c.D.filter(d => d.k === "ap"), q = $("#ct-q"); let tag = "", court = "", only = false, n = 10;
  const tally = f => { const m = new Map(); for (const d of L) for (const v of f(d)) m.set(v, (m.get(v) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
  $("#ct-tags").innerHTML = [["", L.length], ...tally(c.valsOf.tg).filter(([v, k]) => k > 2 && v !== "אחר")].map(([v, k]) => `<button type="button" role="radio" data-ctag="${esc(v)}">${esc(v || "כל הנושאים")} <small>${nf(k)}</small></button>`).join("");
  $("#ct-court").innerHTML = `<option value="">כל הערכאות</option>` + tally(c.valsOf.ct).map(([v, k]) => `<option value="${esc(v)}">${esc(v)} (${nf(k)})</option>`).join("");
  const part = (cls, h, x, d, len) => x ? `<div class="${cls}"><b>${h}</b><p>${esc(cut(x, len))}</p><button type="button" class="link small" data-open="${esc(d.id)}" data-say="${esc(String(x).replace(/\s+/g, " ").slice(0, 50))}">במקום שבו זה כתוב</button></div>` : "";
  const card = d => {
    const a = A[d.i] || {};
    return `<li class="item ct"><div class="meta">${d.ct !== undefined ? `<b>${esc(c.V.courts[d.ct])}</b>` : ""}<span class="num">${fmtDate(d.d)}</span>${c.badges(d)}</div>
      <h3><a href="#doc=${encodeURIComponent(d.id)}" data-open="${esc(d.id)}">${esc(d.t)}</a></h3>
      ${d.sum ? `<p class="ct-q"><b class="pre">השאלה:</b> ${esc(d.sum)}</p>` : ""}
      <div class="sides">${part("side-p", "העמדה שהוגשה", a.pos || a.concl, d, 420)}${part("side-r", a.rq ? "מה כתב בית המשפט על העמדה" : "איך הסתיים פסק הדין", a.rq || a.re, d, 420)}</div>
      <div class="chips">${c.valsOf.tg(d).map(v => c.chip("tg", v)).join("")}${c.valsOf.f(d).slice(0, 2).map(v => c.chip("f", v)).join("")}</div></li>`;
  };
  const draw = () => {
    for (const b of $$("[data-ctag]")) { const on = b.dataset.ctag === tag; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); }
    const w = q.value.trim().split(/\s+/).filter(Boolean), r = L.filter(d => (!tag || c.valsOf.tg(d).includes(tag)) && (!court || c.valsOf.ct(d).includes(court)) && (!only || d.rl) && w.every(x => `${d.t} ${d.sum || ""} ${A[d.i]?.pos || ""}`.includes(x)));
    $("#ct-count").textContent = many(r.length, "הליך אחד", "הליכים"); $("#ct-list").innerHTML = r.slice(0, n).map(card).join("") || `<li class="empty">אין הליך שמתאים לבחירה הזאת. אפשר להסיר סינון, או לחפש בטקסט המלא.</li>`; $("#ct-more").hidden = r.length <= n;
  };
  const again = () => { n = 10; draw(); };
  $("#view-court").addEventListener("click", e => { const b = e.target.closest("[data-ctag]"); if (b) { tag = b.dataset.ctag; again(); } });
  $("#ct-court").onchange = e => { court = e.target.value; again(); }; $("#ct-only").onchange = e => { only = e.target.checked; again(); }; $("#ct-more").onclick = () => { n += 10; draw(); };
  const go = () => { if (q.value.trim()) c.ask(q.value.trim(), "smart", {k: ["ap"]}); }; q.addEventListener("input", again); q.addEventListener("keydown", e => { if (e.key === "Enter") go(); }); $("#ct-full").onclick = go;
  draw();
}
