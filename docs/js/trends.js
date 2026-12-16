/* What the published documents add up to. Every figure is about what was published, and says so. */
import {$, esc, nf, load, KIND} from "./util.js?v=4";
import {columns, table, responsive} from "./charts.js?v=4";
export async function start(c) {
  const s = await load("stats.json"), KS = Object.keys(KIND), F = Object.entries(s.fields).map(([f, v]) => [f, v, KS.reduce((a, k) => a + v[k], 0)]).sort((a, b) => b[2] - a[2]);
  const bars = (rows, f) => { const max = rows[0]?.[1] || 1; return `<ul class="hb">${rows.map(([v, k]) => `<li><button type="button" data-only="${esc(JSON.stringify(f(v)))}"><span>${esc(v)}</span><span class="t" style="width:${Math.max(1, 100 * k / max)}%"></span><span class="num">${nf(k)}</span></button></li>`).join("")}</ul>`; };
  const rul = c.D.filter(d => d.rl).length, ten = y => `${Math.floor(y / 10) * 10}`;
  $("#trends").innerHTML = `
  <section class="fig"><h2>מתי פורסם כל סוג של מסמך</h2><p>כל תרשים הוא מקור אחד, בסולם משלו. ההנחיות העדכניות מסודרות לפי התאריך שרשום עליהן, ולא לפי העדכון האחרון.</p>
    <div class="small-m">${KS.map(k => `<div><h3><i style="background:var(${KIND[k].c})"></i>${KIND[k].label} <span class="num muted small">${nf(s.kinds[k])}</span></h3><div class="chart" id="tr-${k}"></div></div>`).join("")}</div>
    ${table(["עשור", ...KS.map(k => KIND[k].label)], (() => { const m = {}; for (const k of KS) for (const [y, v] of Object.entries(s.perYear[k])) ((m[ten(+y)] ??= {})[k] = (m[ten(+y)][k] || 0) + v); return Object.keys(m).sort().map(d => [`שנות ה־${d}`, ...KS.map(k => nf(m[d][k] || 0))]); })())}</section>
  <section class="fig"><h2>במה עוסק כל מקור</h2><p>מספר המסמכים בכל תחום. הגוון נקבע בתוך כל עמודה: כהה יותר הוא חלק גדול יותר מאותו מקור. מסמך יכול להשתייך לכמה תחומים. לחיצה על מספר פותחת את הרשימה.</p>
    <div class="tscroll" tabindex="0" role="region" aria-label="תחומים לפי מקור" style="max-height:none"><table class="q heat"><thead><tr><th scope="col">תחום</th>${KS.map(k => `<th scope="col">${KIND[k].label}</th>`).join("")}</tr></thead><tbody>${F.map(([f, v]) => `<tr><th scope="row">${esc(f)}</th>${KS.map(k => { const p = v[k] / s.kinds[k]; return `<td>${v[k] ? `<button type="button" style="--p:${Math.round(Math.min(.56, p * .9) * 100)}%" data-only="${esc(JSON.stringify({k: [k], f: [f]}))}" aria-label="${esc(f)}, ${KIND[k].label}: ${nf(v[k])} מסמכים">${nf(v[k])}</button>` : `<span class="muted">–</span>`}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div></section>
  <div class="two"><section class="fig"><h2>אילו משרדים מפרסמים מבחני תמיכה</h2><p>לפי הרשימה הרשמית. המספר הוא של מבחנים, ולא של כסף.</p>${bars(s.offices.slice(0, 12), v => ({k: ["su"], of: [v]}))}</section>
    <section class="fig"><h2>באילו נושאים הוגשו עמדות</h2><p>לפי הסיווג באתר הרשמי, בעמדות שפורסמו.</p>${bars(s.tags.filter(x => x[0] !== "אחר").slice(0, 12), v => ({k: ["ap"], tg: [v]}))}</section></div>
  <section class="fig"><h2>עוד שני דברים שאפשר לבדוק</h2><div class="finding"><b class="num">${nf(rul)}</b><span>עמדות פורסמו יחד עם פסק הדין, ואפשר לקרוא אותן זו לצד זה. <button type="button" class="link" data-view="court">לעמדות בבתי המשפט</button></span></div>
    <div class="finding"><b class="num">${esc(String(Math.round(s.window[Object.keys(s.window).at(-1)][0])))}</b><span>ימים ניתנו להערות הציבור, בחציון, בשנת ${Object.keys(s.window).at(-1)}. <button type="button" class="link" data-view="memos" data-to="mm-window-h">לפי שנים</button></span></div></section>
  <p class="small muted">המספרים מתארים את מה שפורסם באתרים הרשמיים עד ${s.built.split("-").reverse().join(".")}, ולא את כל העבודה של ייעוץ וחקיקה. עלייה או ירידה יכולה לנבוע גם משינוי במדיניות הפרסום.</p>`;
  for (const k of KS) {
    const m = s.perYear[k], ys = Object.keys(m).map(Number), a = Math.min(...ys), b = Math.max(...ys), rows = []; for (let y = a; y <= b; y++) rows.push({label: String(y), v: m[y] || 0, tip: `<b>${y}</b><br>${nf(m[y] || 0)} מסמכים`});
    responsive($("#tr-" + k), w => columns(w, rows, {h: 150, color: KIND[k].c, labels: false, every: Math.max(1, Math.ceil(rows.length / (w / 52))), title: `${KIND[k].label}, מספר המסמכים בכל שנה`}));
  }
}
