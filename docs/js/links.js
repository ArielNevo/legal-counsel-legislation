/* The map of links: one statute, the documents that mention it, the sections they deal with, and the statutes that come with it. */
import {$, $$, esc, nf, many, load, KIND} from "./util.js?v=5";
import {bindTips} from "./charts.js?v=5";
let C, L, at = new Map(), OF, cur = "", sec = "", kind = "", n = 12;
export async function start(c) {
  C = c; L = await load("links.json"); L.laws.forEach((x, i) => at.set(x.n, i));
  OF = c.D.map(() => []); L.laws.forEach((x, i) => { for (const [d, m] of x.d) OF[d].push([i, m]); });
  $("#lk-names").innerHTML = L.laws.map(x => `<option value="${esc(x.n)}">`).join("");
  const top = L.laws.map((x, i) => [i, x.d.filter(r => c.D[r[0]].k !== "su").length]).sort((a, b) => b[1] - a[1]).slice(0, 14);
  $("#lk-top").innerHTML = top.map(([i, k]) => `<button type="button" data-lk="${esc(L.laws[i].n)}">${esc(L.laws[i].n)} <small>${nf(k)}</small></button>`).join("");
  $("#lk-cases").innerHTML = L.cases.slice(0, 12).map(([no, name, d]) => `<li><button type="button" data-ask="&quot;${esc(no.replace(/^[^\d]+/, ""))}&quot;" data-askmode="exact">${esc([no, name].filter(Boolean).join(" "))}<small>${many(d.length, "מסמך אחד", "מסמכים")}</small></button></li>`).join("");
  $("#lk-guides").innerHTML = L.guides.slice(0, 12).map(([i, d]) => c.li(i, many(d.length, "מסמך אחד מפנה אליה", "מסמכים מפנים אליה"))).join("");
  $("#lk-form").addEventListener("submit", e => { e.preventDefault(); find($("#lk-in").value); }); $("#lk-in").addEventListener("change", e => at.has(e.target.value) && pick(e.target.value));
  $("#view-links").addEventListener("click", e => {
    const b = e.target.closest("[data-lk],[data-sec],[data-lkind],[data-lkmore]"); if (!b) return; const x = b.dataset;
    if (x.lk !== undefined) { pick(x.lk); $("#lk-in").scrollIntoView({block: "center"}); } else if (x.sec !== undefined) { sec = sec === x.sec ? "" : x.sec; n = 12; list(); } else if (x.lkind !== undefined) { kind = kind === x.lkind ? "" : x.lkind; n = 12; list(); } else { n += 20; list(); }
  });
  $("#view-links").addEventListener("keydown", e => { const g = e.target.closest?.("g[data-lk]"); if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pick(g.dataset.lk); } });
  bindTips($("#lk-net")); new ResizeObserver(() => net()).observe($("#lk-net")); pick(c.param && at.has(c.param) ? c.param : L.laws[top[0][0]].n);
}
function find(v) {
  v = v.trim(); if (!v) return; if (at.has(v)) { pick(v); return; }
  const w = v.split(/\s+/), r = L.laws.filter(x => w.every(y => x.n.includes(y))); if (r.length) pick(r[0].n); else C.toast("החיקוק לא נמצא במסמכי המאגר");
}
export function pick(name) {
  if (!at.has(name)) { C.toast("החיקוק לא נמצא במסמכי המאגר"); return; } if (cur === name) return;
  cur = name; sec = kind = ""; n = 12; $("#lk-in").value = name; if (C.isCurrent("links")) C.setParam(name);
  for (const b of $$("#lk-top button")) b.classList.toggle("on", b.dataset.lk === name);
  const x = L.laws[at.get(name)], secs = new Map(); for (const [, , s] of x.d) for (const [k] of s || []) secs.set(k, (secs.get(k) || 0) + 1);
  const top = [...secs].sort((a, b) => b[1] - a[1]).slice(0, 12), max = top[0]?.[1] || 1;
  $("#lk-title").textContent = name; $("#lk-lead").innerHTML = `${many(x.d.length, "מסמך אחד מזכיר", "מסמכים מזכירים")} את החיקוק. <button type="button" class="link" data-only="${esc(JSON.stringify({l: [name]}))}">לחיפוש בתוכם</button>`;
  $("#lk-secs").innerHTML = top.length ? top.map(([k, v]) => `<li><button type="button" data-sec="${esc(k)}" aria-pressed="false"><span>סעיף ${esc(k)}</span><span class="t" style="width:${Math.max(2, 100 * v / max)}%"></span><span class="num">${nf(v)}</span></button></li>`).join("") : `<li class="muted small">לא זוהו הפניות לסעיפים מסוימים.</li>`;
  list(); net();
}
function list() {
  const x = L.laws[at.get(cur)], inSec = x.d.filter(r => !sec || (r[2] || []).some(s => s[0] === sec)), m = {}; for (const [d] of inSec) m[C.D[d].k] = (m[C.D[d].k] || 0) + 1;
  const r = inSec.filter(([d]) => !kind || C.D[d].k === kind).sort((a, b) => b[1] - a[1]);
  for (const b of $$("[data-sec]")) { const on = b.dataset.sec === sec; b.setAttribute("aria-pressed", on); b.classList.toggle("on", on); }
  $("#lk-kinds").innerHTML = Object.keys(KIND).filter(k => m[k]).map(k => `<button type="button" data-lkind="${k}" class="${k === kind ? "on" : ""}" aria-pressed="${k === kind}">${KIND[k].label} <small>${nf(m[k])}</small></button>`).join("");
  $("#lk-count").textContent = `${many(r.length, "מסמך אחד", "מסמכים")}${sec ? `, סעיף ${sec}` : ""}, מהמסמך שמזכיר אותו הכי הרבה`;
  $("#lk-list").innerHTML = r.slice(0, n).map(([d, k, s]) => C.li(d, [many(k, "אזכור אחד", "אזכורים"), s?.length && `סעיפים ${s.slice(0, 5).map(y => y[0]).join(", ")}`].filter(Boolean).join(" · "))).join(""); $("#lk-more").hidden = r.length <= n;
}
/** the statutes that are mentioned in the same documents more than chance would suggest, around the chosen one */
function near() {
  const x = L.laws[at.get(cur)], me = at.get(cur), m = new Map(), N = C.D.length; for (const [d] of x.d) for (const [i] of OF[d]) if (i !== me) m.set(i, (m.get(i) || 0) + 1);
  return [...m].filter(([, k]) => k >= Math.min(3, Math.max(1, x.d.length * .04))).map(([i, k]) => [i, k, k * Math.log(1 + k * N / (x.d.length * L.laws[i].d.length))]).sort((a, b) => b[2] - a[2]).slice(0, 12);
}
function net() {
  const box = $("#lk-net"), w = Math.round(box.clientWidth); if (!w || !cur) return; const r = near();
  $("#lk-near").innerHTML = r.map(([i, k]) => `<li><button type="button" data-lk="${esc(L.laws[i].n)}">${esc(L.laws[i].n)}<small>${many(k, "מסמך משותף אחד", "מסמכים משותפים")}</small></button></li>`).join("") || `<li class="muted small">לא נמצאו חיקוקים שמופיעים איתו שוב ושוב.</li>`;
  if (w < 520 || r.length < 3) { box.innerHTML = ""; box.hidden = r.length < 3; return; } box.hidden = false;
  const h = 440, cx = w / 2, cy = h / 2, rx = Math.min(w / 2 - 110, 330), ry = 170, max = r[0] ? Math.max(...r.map(y => y[1])) : 1;
  const base = s => s.replace(/ \(.*$/, ""), twin = new Set(r.map(([i]) => base(L.laws[i].n)).filter((x, i, a) => a.indexOf(x) !== i));
  const wrap = (s, k) => { const out = [""]; for (const y of (twin.has(base(s)) ? s : base(s)).split(" ")) { if ((out.at(-1) + " " + y).length > k && out.at(-1)) out.push(y); else out[out.length - 1] = (out.at(-1) + " " + y).trim(); } return out.length > 3 ? [...out.slice(0, 2), out[2] + "…"] : out; };
  const pos = r.map((y, j) => { const a = -Math.PI / 2 + 2 * Math.PI * j / r.length; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
  const text = (s, x, y, cls) => s.map((l, j) => `<text x="${x}" y="${y + (j - (s.length - 1) / 2) * 15 + 4}" text-anchor="middle" class="${cls}">${esc(l)}</text>`).join(" ");
  box.innerHTML = `<svg class="ch net" width="${w}" height="${h}" role="group" aria-label="חיקוקים שמופיעים באותם מסמכים עם ${esc(cur)}. אותו מידע מופיע גם כרשימה">${r.map((y, j) => `<line x1="${cx}" y1="${cy}" x2="${pos[j][0]}" y2="${pos[j][1]}" stroke="var(--line-2)" stroke-width="${1 + 7 * y[1] / max}" stroke-linecap="round"/>`).join("")}
    ${r.map(([i, k], j) => { const s = wrap(L.laws[i].n, 18), bw = Math.max(...s.map(l => l.length)) * 7 + 22, bh = s.length * 15 + 14, [x, y] = pos[j]; return `<g class="hit" data-lk="${esc(L.laws[i].n)}" tabindex="0" role="button" aria-label="${esc(L.laws[i].n)}, ${many(k, "מסמך משותף אחד", "מסמכים משותפים")}" data-tip="<b>${esc(esc(L.laws[i].n))}</b><br>${many(k, "מסמך משותף אחד", "מסמכים משותפים")}"><rect x="${x - bw / 2}" y="${y - bh / 2}" width="${bw}" height="${bh}" rx="10" class="nb"/>${text(s, x, y, "nt")}</g>`; }).join("")}
    <g>${(s => { const bw = Math.max(...s.map(l => l.length)) * 8 + 34, bh = s.length * 17 + 22; return `<rect x="${cx - bw / 2}" y="${cy - bh / 2}" width="${bw}" height="${bh}" rx="14" class="nc"/>${text(s, cx, cy, "nct")}`; })(wrap(cur, 20))}</g></svg>`;
}
