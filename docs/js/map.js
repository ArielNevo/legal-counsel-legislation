/* The map of the country: which places the documents name. Our own drawing, so nothing is loaded from another site.
   The picture is for the eye and the mouse; the lists beside it hold the same regions and places as buttons. */
import {$, esc, nf, many, KIND} from "./util.js?v=2";
import {bindTips} from "./charts.js?v=2";
let C, M, A, W, H;
// where the name of each region stands, and for the narrow ones a line from the sea
const AREA = [[70, 88, 160, 110], [45, 190, 136, 205], [35, 262, 118, 300], [35, 330, 112, 345], [40, 400, 150, 418], [140, 640], [325, 300, 258, 325]];
export function init(c, m, api) { C = c; M = m; A = api; W = m.w; H = m.h; }
const main = () => A.st.lv === "1";
const inRegion = r => A.ids.filter(i => (C.D[i][main() ? "rm" : "rg"] || []).includes(r)), atPlace = p => A.ids.filter(i => (C.D[i][main() ? "pm" : "pl"] || []).includes(p));
/** the part of the picture around one region */
function frame(r) {
  if (r === "") return [-10, -8, W + 20, H + 16];
  const n = [...M.shapes[r].matchAll(/(-?[\d.]+),(-?[\d.]+)/g)], xs = n.map(x => +x[1]), ys = n.map(x => +x[2]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), p = 14;
  return [x0 - p, y0 - p, x1 - x0 + 2 * p, y1 - y0 + 2 * p];
}
export function draw(box) {
  const st = A.st, R = C.V.regions, per = R.map((_, r) => inRegion(r)), max = Math.max(1, ...per.map(x => x.length)), z = st.z === "" || !R[+st.z] ? "" : +st.z, some = new Set(per.flat());
  const pc = new Map(); for (const i of A.ids) for (const p of C.D[i][main() ? "pm" : "pl"] || []) pc.set(p, (pc.get(p) || 0) + 1);
  const P = [...pc].filter(([p]) => z === "" || M.places[p][0] === z).sort((a, b) => b[1] - a[1]), big = Math.max(1, ...P.map(p => p[1])), vb = frame(z), k = z === "" ? 1 : Math.max(vb[2] / 380, vb[3] / 560), rad = n => (z === "" ? 2 + 7 * Math.sqrt(n / big) : 3 + 9 * Math.sqrt(n / big)) * k;
  const names = []; if (z !== "") for (const [p, n] of P) { const [, x, y] = M.places[p], t = C.V.places[p].replace("מועצה אזורית ", ""), w = t.length * 6.6 * k, h = 13 * k, r = rad(n), b = [x - w / 2, y - r - h - 2 * k, x + w / 2, y - r]; if (names.length < 22 && b[0] > vb[0] && b[2] < vb[0] + vb[2] && b[1] > vb[1] && !names.some(q => q.b[0] < b[2] && q.b[2] > b[0] && q.b[1] < b[3] && q.b[3] > b[1])) names.push({b, t, x, y: y - r - 4 * k}); }
  const svg = `<svg class="mapsvg" viewBox="${vb.map(x => x.toFixed(1)).join(" ")}" aria-hidden="true" focusable="false">${M.shapes.map((d, r) => `<path d="${d}" data-z="${r}" class="rg${z === r ? " on" : z !== "" ? " off" : ""}" style="--p:${per[r].length ? Math.round(10 + 52 * per[r].length / max) : 0}%;stroke-width:${1.6 * k}" data-tip="<b>${esc(esc(R[r]))}</b><br>${many(per[r].length, "מסמך אחד", "מסמכים")}"/>`).join("")}
    ${P.filter(([, n], i) => z !== "" || n > 2 || i < 25).map(([p, n]) => `<circle data-pl="${p}" cx="${M.places[p][1]}" cy="${M.places[p][2]}" r="${rad(n).toFixed(1)}" style="stroke-width:${k}" data-tip="<b>${esc(esc(C.V.places[p]))}</b><br>${many(n, "מסמך אחד", "מסמכים")}"/>`).join("")}
    ${z === "" ? AREA.map(([x, y, x2, y2], r) => `<g class="rl">${x2 ? `<line x1="${x2 > x ? x + 38 : x - 52}" y1="${y}" x2="${x2}" y2="${y2}"/>` : ""}<text x="${x}" y="${y - 2}">${esc(R[r])}</text><text x="${x}" y="${y + 17}" class="n">${nf(per[r].length)}</text></g>`).join("") : names.map(n => `<text class="pn" x="${n.x}" y="${n.y.toFixed(1)}" style="font-size:${(12 * k).toFixed(1)}px;stroke-width:${3 * k}px">${esc(n.t)}</text>`).join("")}</svg>`;
  const top = per.map((L, r) => [r, L.length]).sort((a, b) => b[1] - a[1]), src = z === "" ? [] : Object.keys(KIND).map(x => [x, per[z].filter(i => C.D[i].k === x).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
  const gaza = z === "" ? A.ids.filter(i => C.D[i].gz) : [];
  box.innerHTML = `<section class="fig"><h2>${z === "" ? "אילו מקומות בארץ המסמכים מזכירים" : `${esc(R[z])}: ${many(per[z].length, "מסמך אחד", "מסמכים")}`}</h2><p>המספר הוא של מסמכים שמזכירים יישוב, רשות מקומית או את שם האזור. ${z === "" ? `${nf(some.size)} מתוך ${nf(A.ids.length)} המסמכים שנבחרו מזכירים מקום. ` : ""}לחיצה על אזור מגדילה אותו.</p>
    <div class="an-bar in"><label class="chk"><input type="checkbox" id="an-lv"${main() ? " checked" : ""}> רק מסמכים שעוסקים במקום עצמו</label><label>חיפוש מקום<input type="search" id="an-pl" list="an-pls" autocomplete="off" placeholder="למשל: אריאל"><datalist id="an-pls">${[...C.V.places].sort((a, b) => a.localeCompare(b, "he")).map(x => `<option value="${esc(x)}">`).join("")}</datalist></label>${z === "" ? "" : `<button type="button" class="btn" data-z="">חזרה לכל הארץ</button>`}</div>
    <div class="mapgrid"><div class="mapbox">${svg}</div><div>
      ${z === "" ? `<h3>אזורים</h3><ul class="hb">${top.map(([r, n]) => `<li><button type="button" data-z="${r}"><span>${esc(R[r])}</span><span class="t" style="width:${Math.max(1, 100 * n / max)}%"></span><span class="num">${nf(n)}</span></button></li>`).join("")}</ul>`
        : `<button type="button" class="btn primary" data-rd="${z}"${per[z].length ? "" : " disabled"}>כל המסמכים שמזכירים את האזור</button><h3>מאילו מקורות</h3><ul class="an-rows">${src.map(([x, n]) => `<li><span>${KIND[x].label}</span><span class="b"><i style="width:${80 * n / src[0][1]}%;background:var(${KIND[x].c})"></i><em class="num">${nf(n)}</em></span></li>`).join("")}</ul>`}
      <h3>${z === "" ? "המקומות שנזכרים הכי הרבה" : "יישובים ורשויות באזור"}</h3>${P.length ? `<div class="pick">${P.slice(0, z === "" ? 16 : 40).map(([p, n]) => `<button type="button" data-pl="${p}">${esc(C.V.places[p])} <small>${nf(n)}</small></button>`).join("")}</div>` : `<p class="muted small">המסמכים שנבחרו מזכירים את שם האזור, ולא יישוב מסוים.</p>`}
      ${gaza.length ? `<p class="small muted">${many(gaza.length, "מסמך אחד מזכיר", "מסמכים מזכירים")} את חבל עזה או את רצועת עזה, בעיקר בעניין ההתנתקות. <button type="button" class="link" data-rd="gz">למסמכים</button></p>` : ""}
    <p class="src-note"><b>מה המספרים לא אומרים.</b> המאגר לא כולל פניות של אזרחים, ולכן המפה אינה מראה כמה פניות הגיעו מכל אזור. המקומות זוהו אוטומטית לפי ההקשר. כתובות, שמות של בתי משפט ופסקי דין מצוטטים לא נספרו, ומקום שנכתב בצורה לא רגילה עלול להיות חסר.</p>
    <p class="src-note">הגבולות הם שרטוט להתמצאות, ואין בהם קביעה משפטית. מקורות: המרכז למיפוי ישראל (GovMap), רשימת היישובים של רשות האוכלוסין, ‏Natural Earth וויקינתונים.</p></div></div></section>`;
  bindTips($(".mapbox", box)); $(".mapsvg", box).addEventListener("click", e => { const t = e.target.closest("[data-pl],[data-z]"); if (t) click(t.dataset); });
}
function place(p) {
  const L = atPlace(p), n = C.V.places[p], D = C.D, deal = L.filter(i => (D[i].pm || []).includes(p)).length, st = A.st;
  const f = main() ? null : {pl: [n]}; if (f) { if (st.k) f.k = [st.k]; if (st.f) f.f = [st.f]; if (st.y0 || st.y1) f.y = [+st.y0 || 0, +st.y1 || 0]; }
  A.showDocs(n, L, f, L.length && !main() ? (deal ? `${many(deal, "מסמך אחד עוסק", "מסמכים עוסקים")} במקום עצמו. השאר רק מזכירים אותו.` : "כל המסמכים רק מזכירים את המקום, ואינם עוסקים בו.") : !L.length && D.some(d => (d.pl || []).includes(p)) ? `בסינון שבחרתם אין מסמכים על המקום. בלי הסינון, ${many(D.filter(d => (d.pl || []).includes(p)).length, "מסמך אחד מזכיר", "מסמכים מזכירים")} אותו.` : "");
}
export function click(x) {
  if (x.pl !== undefined) place(+x.pl); else if (x.z !== undefined) { A.set({z: A.st.z === x.z ? "" : x.z}); }
  else if (x.rd === "gz") A.showDocs("חבל עזה ורצועת עזה", A.ids.filter(i => C.D[i].gz), null);
  else if (x.rd !== undefined) { const r = +x.rd, st = A.st, f = main() ? null : {rg: [C.V.regions[r]]}; if (f) { if (st.k) f.k = [st.k]; if (st.f) f.f = [st.f]; if (st.y0 || st.y1) f.y = [+st.y0 || 0, +st.y1 || 0]; } A.showDocs(C.V.regions[r], inRegion(r), f); }
}
export function change(t) {
  if (t.id === "an-lv") A.set({lv: t.checked ? "1" : ""});
  if (t.id === "an-pl" && t.value.trim()) { const v = t.value.trim(), P = C.V.places, p = P.indexOf(v) >= 0 ? P.indexOf(v) : P.findIndex(x => x.includes(v)); p >= 0 ? place(p) : C.toast("המקום לא נזכר במסמכי המאגר"); }
}
