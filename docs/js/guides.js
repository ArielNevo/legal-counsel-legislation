/* The book of guidelines: chapters by number, what was updated lately, and which guidelines the other documents refer to. */
import {$, $$, esc, nf, many, load, fmtDate, store} from "./util.js?v=5";
const NOTE = {"משפט מינהלי": "ממשלה, שרים, משרדים, בחירות, מינויים, התקשרויות ומידע.", "משפט פלילי": "חקירה, תביעה, מדיניות אכיפה וחנינה.", "משפט אזרחי": "הליכים שהמדינה צד להם, תאגידים, עבודה ומעמד אישי.", "תכנון ובנייה ושלטון מקומי": "ועדות תכנון, אכיפה ורשויות מקומיות.",
  "חברי הכנסת וחקיקה": "חסינות, הצעות חוק ועבודה מול הכנסת.", "זכויות חוקתיות": "ביטוי, הפגנה, פרטיות ושוויון.", "השירות המשפטי הציבורי": "היועצים המשפטיים במשרדים ודרכי עבודתם.", "משפט בין־לאומי": "הסכמים וקשרים עם מדינות אחרות.", "מיסים": "גבייה והליכים פליליים במס."};
const key = n => { const m = (n || "0.0").match(/^(\d+)(?:\.(\d+))?(.*)$/) || [0, 99, 0, ""]; return +m[1] * 1e5 + +(m[2] || 0) + (m[3] ? .5 : 0); };
export async function start(c) {
  const G = await load("guides.json"), box = $("#guides"), q = $("#gq"), L = c.D.filter(d => d.k === "gl"), last = d => [...(G[d.i]?.up || []), d.d || ""].sort().at(-1), T = c.V.chapters;
  let mode = store.get("gmode", "chapter");
  const row = d => {
    const g = G[d.i] || {}, up = last(d), bits = [up && `עדכון אחרון ${fmtDate(up)}`, g.cl > 2 && `${nf(g.cl)} סעיפים`, g.by && many(g.by, "מסמך אחד מפנה אליה", "מסמכים מפנים אליה"), g.older?.length && "יש נוסח היסטורי"].filter(Boolean);
    return `<li><button type="button" data-open="${esc(d.id)}"><b class="num">${esc(d.no || "")}</b><span>${esc(d.t)}<small>${bits.join(" · ")}</small></span></button></li>`;
  };
  const shut = () => mode !== "cited" && !q.value.trim();      // closed lists: the names of the chapters are the overview
  const sec = (h, note, r, i = 0) => r.length ? `<details class="gl"${shut() && i ? "" : " open"}><summary><h2>${esc(h)} <span class="num muted small">${nf(r.length)}</span></h2></summary>${note ? `<p>${esc(note)}</p>` : ""}<ul>${r.map(row).join("")}</ul></details>` : "";
  const draw = () => {
    const w = q.value.trim().split(/\s+/).filter(Boolean), r = L.filter(d => w.every(x => `${d.no || ""} ${d.t} ${(G[d.i]?.is || []).join(" ")}`.includes(x)));
    for (const b of $$("[data-gmode]")) { const on = b.dataset.gmode === mode; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); }
    $("#g-count").textContent = many(r.length, "הנחיה אחת", "הנחיות");
    if (!r.length) box.innerHTML = `<p class="empty">אין הנחיה שהכותרת או המספר שלה מתאימים. "חיפוש בטקסט ההנחיות" מחפש גם בתוך הסעיפים.</p>`;
    else if (mode === "chapter") box.innerHTML = T.map((t, i) => [t, r.filter(d => d.ch === i).sort((a, b) => key(a.no) - key(b.no))]).sort((a, b) => b[1].length - a[1].length).map(([t, x], i) => sec(t, NOTE[t], x, 1)).join("");
    else if (mode === "new") {
      const by = new Map(); for (const d of [...r].sort((a, b) => last(b).localeCompare(last(a)))) { const y = last(d).slice(0, 4) || "בלי תאריך"; by.set(y, [...(by.get(y) || []), d]); }
      box.innerHTML = [...by].map(([y, x], i) => sec(y, "", x, i)).join("");
    } else box.innerHTML = sec("ההנחיות שמפנים אליהן הכי הרבה", "לפי הפניות שזוהו בשאר מסמכי המאגר.", r.filter(d => G[d.i]?.by).sort((a, b) => G[b.i].by - G[a.i].by).slice(0, 40));
  };
  $("#view-guides").addEventListener("click", e => { const b = e.target.closest("[data-gmode]"); if (b) { mode = b.dataset.gmode; store.set("gmode", mode); draw(); } });
  const go = () => { if (q.value.trim()) c.ask(q.value.trim(), "smart", {k: ["gl"]}); };
  q.addEventListener("input", draw); $("#gq-full").onclick = go; q.addEventListener("keydown", e => { if (e.key === "Enter") go(); }); draw();
}
