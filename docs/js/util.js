/* Small helpers shared by every view. */
export const REL = "v=3";                                   // bumped on each release by scripts/bump_release.py
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
export const nf = n => Number(n).toLocaleString("he-IL");
export const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
/** 2026-05-14 → 14.05.2026 ; 2003-02 → 02.2003 */
export const fmtDate = s => s ? s.split("-").reverse().join(".") : "";
export const many = (n, one, pl) => n === 1 ? one : `${nf(n)} ${pl}`;
export const json = f => fetch(`data/${f}?${REL}`).then(r => { if (!r.ok) throw new Error(f + " " + r.status); return r.json(); });
const once = new Map();
/** a data file, fetched once; a failure is forgotten so the next try can succeed */
export const load = f => { if (!once.has(f)) once.set(f, json(f).catch(e => { once.delete(f); throw e; })); return once.get(f); };
const docs = new Map();
/** one document: {m: its details, t: its text}. Both are in one compressed file, the details on the first line */
export function getDoc(id) {
  if (!docs.has(id)) docs.set(id, fetch(`data/t/${encodeURIComponent(id)}.gz?${REL}`).then(async r => {
    if (!r.ok) throw new Error(id + " " + r.status);
    const b = await r.arrayBuffer(), u = new Uint8Array(b);
    const s = u[0] === 0x1f && u[1] === 0x8b ? await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).text() : new TextDecoder().decode(b);
    const n = s.indexOf("\n"); return {m: JSON.parse(n < 0 ? s : s.slice(0, n)), t: n < 0 ? "" : s.slice(n + 1)};
  }).catch(e => { docs.delete(id); throw e; }));
  return docs.get(id);
}
export const getText = id => getDoc(id).then(x => x.t, () => "");
export const KIND = {
  op: {label: "חוות דעת", one: "חוות דעת", sub: "של היועצת והמשנים", c: "--c1"},
  gl: {label: "הנחיות היועמ״ש", one: "הנחיית יועמ״ש", sub: "הקובץ העדכני", c: "--c2"},
  hi: {label: "הנחיות היסטוריות", one: "הנחיה היסטורית", sub: "סרוקות, משנת 1967", c: "--c3"},
  ap: {label: "עמדות בבתי המשפט", one: "עמדה בבית המשפט", sub: "עם השאלה המשפטית", c: "--c4"},
  jl: {label: "משפט עברי", one: "משפט עברי", sub: "בשאלות של היום", c: "--c5"},
  su: {label: "מבחני תמיכה", one: "מבחן תמיכה", sub: "לעמותות ולמוסדות ציבור", c: "--c6"},
  me: {label: "תזכירים וטיוטות", one: "תזכיר או טיוטה", sub: "שפורסמו להערות הציבור", c: "--c7"},
};
/** what a document is called in a list: a memorandum can also be a draft of regulations, of a procedure or of a support test */
export const oneOf = (d, V) => d.k === "me" && d.mt !== undefined ? V.mtypes[d.mt] : KIND[d.k].one;
/** days from today to a date, by the calendar of Israel; negative when it has passed */
export const daysTo = s => { const t = new Date().toLocaleDateString("en-CA", {timeZone: "Asia/Jerusalem"}); return Math.round((Date.parse(s) - Date.parse(t)) / 864e5); };
export const leftText = n => n === 0 ? "היום הוא היום האחרון" : n === 1 ? "נשאר יום אחד" : n === 2 ? "נשארו יומיים" : `נשארו ${nf(n)} ימים`;
export function toast(msg, ms = 2400) { const t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); t.textContent = msg; ($("dialog[open]") || document.body).appendChild(t); setTimeout(() => t.remove(), ms); }
/** an internal server without https has no clipboard service in the browser, so there the old way is used */
export async function copy(text, msg) {
  try { await navigator.clipboard.writeText(text); toast(msg); return; } catch { /* the old way */ }
  const back = document.activeElement, t = document.createElement("textarea"); t.value = text; t.style.cssText = "position:fixed;top:0;opacity:0"; ($("dialog[open]") || document.body).appendChild(t); t.select();
  let ok = false; try { ok = document.execCommand("copy"); } catch { /* reported below */ }
  t.remove(); back?.focus?.({preventScroll: true}); toast(ok ? msg : "ההעתקה לא הצליחה");
}
export function highlight(text, re) {
  const src = String(text ?? ""); if (!re) return esc(src);
  let out = "", last = 0;
  for (const m of src.matchAll(re)) { out += esc(src.slice(last, m.index)) + "<mark>" + esc(m[0]) + "</mark>"; last = m.index + m[0].length; }
  return out + esc(src.slice(last));
}
const cell = v => { const s = String(v ?? ""); return '"' + (/^[=+\-@]/.test(s) && isNaN(s) ? "'" + s : s).replace(/"/g, '""') + '"'; };
export const csvText = rows => "﻿" + rows.map(r => r.map(cell).join(",")).join("\r\n");
export function download(name, text, type = "text/csv") { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], {type})); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
/** something kept on this device only */
export const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem("yv-" + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("yv-" + k, JSON.stringify(v)); } catch { /* a private window: nothing is kept */ } },
};
