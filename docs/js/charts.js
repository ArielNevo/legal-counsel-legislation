/* Small SVG charts, redrawn to the width of their box, each with a tooltip and a table of the same numbers. */
import {esc, nf} from "./util.js?v=1";
let tip = null;
function showTip(e, html) {
  if (!tip) { tip = document.createElement("div"); tip.className = "ctip"; tip.setAttribute("aria-hidden", "true"); document.body.append(tip); }
  tip.innerHTML = html; tip.hidden = false;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, e.clientX - w / 2)) + "px"; tip.style.top = (e.clientY - h - 14 < 8 ? e.clientY + 18 : e.clientY - h - 14) + "px";
}
const hideTip = () => { if (tip) tip.hidden = true; };
addEventListener("scroll", hideTip, {passive: true});
export function bindTips(el) {
  el.addEventListener("pointermove", e => { const t = e.target.closest("[data-tip]"); t ? showTip(e, t.dataset.tip) : hideTip(); });
  el.addEventListener("pointerleave", hideTip);
}
/** draws now and again whenever the width changes */
export function responsive(el, draw) {
  let last = 0; const go = () => { const cs = getComputedStyle(el), w = Math.round(el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)); if (w && Math.abs(w - last) > 3) { last = w; el.innerHTML = draw(w); } };
  el._redraw = () => { last = 0; go(); };
  if (!el._ro) { el._ro = new ResizeObserver(() => el._go?.()); el._ro.observe(el); bindTips(el); }
  el._go = go; go(); el._redraw();
}
const nice = m => { const p = 10 ** Math.floor(Math.log10(m || 1)), x = m / p; return (x <= 1 ? 1 : x <= 2 ? 2 : x <= 2.5 ? 2.5 : x <= 5 ? 5 : 10) * p; };
const colPath = (x, y, w, h) => { const r = Math.min(4, w / 2, h); return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`; };

/** columns: rows [{label, v, tip, hot, data}] */
export function columns(w, rows, {h = 220, color = "--c1", fmt = nf, every = 1, labels = true, title = ""} = {}) {
  const L = 40, B = 26, T = 18, max = nice(Math.max(...rows.map(r => r.v), 1)), bw = (w - L - 6) / rows.length, y = v => T + (h - T - B) * (1 - v / max);
  const g = [0, .5, 1].map(t => `<line x1="${L}" x2="${w}" y1="${y(max * t)}" y2="${y(max * t)}" class="grid"/><text x="${L - 6}" y="${y(max * t) + 4}" text-anchor="end">${fmt(max * t)}</text>`).join("");
  return `<svg class="ch" width="${w}" height="${h}" role="img" aria-label="${esc(title)}">${g}${rows.map((r, i) => {
    const x = L + i * bw, gap = Math.min(6, Math.max(2, bw * .22));
    return `<g data-tip="${esc(r.tip || `<b>${r.label}</b> ${fmt(r.v)}`)}"${r.data ? ` ${r.data} class="hit"` : ""}><rect x="${x}" y="${T}" width="${bw}" height="${h - T - B}" fill="transparent"/>${r.v ? `<path d="${colPath(x + gap / 2, y(r.v), bw - gap, Math.max(1, y(0) - y(r.v)))}" fill="var(${r.c || color})"${r.dim ? ' opacity=".45"' : ""}/>` : ""}${labels && bw > 30 && r.v ? `<text x="${x + bw / 2}" y="${y(r.v) - 5}" text-anchor="middle" class="val">${fmt(r.v)}</text>` : ""}${i % every === 0 ? `<text x="${x + bw / 2}" y="${h - 8}" text-anchor="middle">${esc(r.label)}</text>` : ""}</g>`;
  }).join("")}</svg>`;
}

/** 100% columns by year: rows [{label, parts:[n…], data}] · keys [{name, c}] */
export function shares(w, rows, keys, {h = 260, title = ""} = {}) {
  const L = 40, B = 40, T = 8, bw = (w - L) / rows.length, H = h - T - B;
  const g = [0, .5, 1].map(t => `<line x1="${L}" x2="${w}" y1="${T + H * (1 - t)}" y2="${T + H * (1 - t)}" class="grid"/><text x="${L - 6}" y="${T + H * (1 - t) + 4}" text-anchor="end">${t * 100}%</text>`).join("");
  return `<svg class="ch" width="${w}" height="${h}" role="img" aria-label="${esc(title)}">${g}${rows.map((r, i) => {
    const n = r.parts.reduce((a, b) => a + b, 0) || 1, x = L + i * bw, gap = Math.min(8, Math.max(3, bw * .2)); let y = T + H;
    const tipH = `<b>${esc(r.label)}</b> · ${nf(n)} החלטות<br>` + keys.map((k, j) => r.parts[j] ? `${esc(k.name)}: ${nf(r.parts[j])} (${Math.round(100 * r.parts[j] / n)}%)<br>` : "").join("");
    return `<g data-tip="${esc(tipH)}"><rect x="${x}" y="${T}" width="${bw}" height="${H}" fill="transparent"/>${keys.map((k, j) => { const hh = H * r.parts[j] / n; y -= hh; return hh > .5 ? `<rect x="${x + gap / 2}" y="${y + 1}" width="${bw - gap}" height="${Math.max(.5, hh - 2)}" rx="2" fill="var(${k.c})"/>${bw > 38 && hh > 18 ? `<text x="${x + bw / 2}" y="${y + hh / 2 + 4}" text-anchor="middle" class="on">${Math.round(100 * r.parts[j] / n)}%</text>` : ""}` : ""; }).join("")}<text x="${x + bw / 2}" y="${h - 22}" text-anchor="middle">${esc(bw < 30 ? "'" + r.label.slice(2) : r.label)}</text><text x="${x + bw / 2}" y="${h - 7}" text-anchor="middle" class="sub">${nf(n)}</text></g>`;
  }).join("")}</svg>`;
}

/** lines over a shared list of periods: series [{name, c, v:[number|null…]}] */
export function lines(w, xs, series, {h = 300, fmt = String, min, max, xlab = x => x, title = ""} = {}) {
  const all = series.flatMap(s => s.v.filter(v => v !== null)), L = 52, R = w > 560 ? 108 : 12, T = 14, B = 28;
  const lo = min ?? Math.min(...all), top = max ?? Math.max(...all), gapT = nice((top - lo) / 5), hi = max ?? lo + Math.ceil((top - lo) / gapT - 1e-9) * gapT, X = i => L + (w - L - R) * (xs.length > 1 ? i / (xs.length - 1) : .5), Y = v => T + (h - T - B) * (1 - (v - lo) / (hi - lo || 1));
  const ticks = []; for (let t = lo; t <= hi + 1e-9; t += gapT) ticks.push(t);
  const firsts = xs.map((x, i) => i).filter(i => i === 0 || xlab(xs[i]) !== xlab(xs[i - 1])), step = Math.max(1, Math.ceil(firsts.length / ((w - L - R) / 46)));      // each year once
  const ends = series.map(s => { let i = s.v.length - 1; while (i >= 0 && s.v[i] === null) i--; return {s, i, y: Y(s.v[i])}; }).sort((a, b) => a.y - b.y);
  for (let k = 1; k < ends.length; k++) ends[k].ty = Math.max(ends[k].y, (ends[k - 1].ty ?? ends[k - 1].y) + 15);
  const path = v => { let d = "", on = false; v.forEach((y, i) => { if (y === null) return; d += `${on ? "L" : "M"}${X(i).toFixed(1)},${Y(y).toFixed(1)}`; on = true; }); return d; };
  return `<svg class="ch" width="${w}" height="${h}" role="img" aria-label="${esc(title)}">${ticks.map(t => `<line x1="${L}" x2="${w - R}" y1="${Y(t)}" y2="${Y(t)}" class="grid"/><text x="${L - 7}" y="${Y(t) + 4}" text-anchor="end">${fmt(t)}</text>`).join("")}
    ${firsts.filter((_, k) => k % step === 0).filter((i, k, f) => k === f.length - 1 || X(f[k + 1]) - X(i) >= 34).map(i => `<text x="${X(i)}" y="${h - 8}" text-anchor="middle">${esc(xlab(xs[i]))}</text>`).join("")}
    ${series.map(s => `<path d="${path(s.v)}" fill="none" stroke="var(${s.c})" stroke-width="2.200" stroke-linejoin="round" stroke-linecap="round"/>`).join("")}
    ${ends.map(e => `<circle cx="${X(e.i)}" cy="${e.y}" r="4" fill="var(${e.s.c})" stroke="var(--card)" stroke-width="2"/>${R > 20 ? `<text x="${X(e.i) + 9}" y="${(e.ty ?? e.y) + 4}" class="end">${esc(e.s.name)}</text>` : ""}`).join("")}
    ${xs.map((x, i) => { const bw = (w - L - R) / Math.max(1, xs.length - 1); return `<g class="slice" data-tip="${esc(`<b>${esc(xlab(x, true))}</b><br>` + series.filter(s => s.v[i] !== null).map(s => `<i style="background:var(${s.c})"></i>${esc(s.name)}: ${fmt(s.v[i], true)}`).join("<br>"))}"><rect x="${X(i) - bw / 2}" y="${T}" width="${bw}" height="${h - T - B}" fill="transparent"/><line x1="${X(i)}" x2="${X(i)}" y1="${T}" y2="${h - B}" class="cross"/></g>`; }).join("")}</svg>`;
}
export const legend = keys => `<p class="keys">${keys.map(k => `<span><i style="background:var(${k.c})"></i>${esc(k.name)}</span>`).join("")}</p>`;
export const table = (head, rows, label = "הנתונים בטבלה") => `<details class="how"><summary>${label}</summary><div class="tscroll" tabindex="0" role="region" aria-label="טבלת הנתונים"><table class="q"><thead><tr>${head.map(h => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => i ? `<td class="num">${c}</td>` : `<th scope="row">${c}</th>`).join("")}</tr>`).join("")}</tbody></table></div></details>`;
