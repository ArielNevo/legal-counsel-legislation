/* The films: one player with captions, a transcript and a download, and the same player inside the story cards. Nothing loads before a click. */
import {$, $$, esc, load, copy} from "./util.js?v=5";
export const FILMS = [
  {id: "guide", kind: "מדריך", t: "איך משתמשים במאגר", s: "משאלה במילים שלכם ועד למסמך המקורי, על המסכים של האתר.", to: [["לחיפוש", "search"], ["לתזכירים הפתוחים", "memos"], ["למבחני התמיכה", "support"]]},
  {id: "data", kind: "מדריך", t: "מהנתונים למעורבות", s: "איך בודקים שאלה בנתונים, ואיך מעירים על חוק לפני שהוא מתקבל.", to: [["לתובנות", "analysis", "findings"], ["לניתוח לפי בחירה", "analysis", "build"], ["לתזכירים הפתוחים", "memos"]]},
  {id: "home", kind: "סיפור להמחשה", t: "כשהבית הוא הרבה יותר מנכס", s: "הגנה על קשישים בהתחדשות עירונית.", story: "s-home", to: [["לסיפור ולמקורות", "body"]]},
  {id: "grant", kind: "סיפור להמחשה", t: "המענק שנועד להגיע למשפחה", s: "הגנה על מענקי סיוע מפני עיקול.", story: "s-grant", to: [["לסיפור ולמקורות", "body"]]},
  {id: "door", kind: "סיפור להמחשה", t: "הזכות להיכנס בדלת", s: "מחובת נגישות על הנייר לחובה שאפשר לאכוף.", story: "s-door", to: [["לסיפור ולמקורות", "body"]]},
];
const clock = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`, src = (f, x, i) => `media/films/${f.id}.${x}?v=${i.v}`;
const player = (f, i) => `<video controls playsinline preload="none" tabindex="0" poster="${src(f, "jpg", i)}" width="1280" height="720" aria-label="${esc(f.t)}"><source src="${src(f, "mp4", i)}" type="video/mp4"><track kind="captions" src="${src(f, "vtt", i)}" srclang="he" label="עברית" default></video>`;
export const NOTE = f => `הקריינות היא בקולו של ד״ר אריאל נבו, והופקה בבינה מלאכותית. ${f.story ? "גם התמונות והתנועה הופקו בבינה מלאכותית, והאנשים שנראים בהן אינם אנשים אמיתיים. " : "המסכים והמספרים לקוחים מהאתר. "}הסרטון אינו רשמי.`;
let info = null;
const need = async () => info ??= await load("films.json");
async function show(p, focus) {
  const I = await need(), f = FILMS.find(x => x.id === p && I[x.id]) || FILMS[0], i = I[f.id];
  $("#film").innerHTML = `${player(f, i)}<div class="film-row"><div><p class="kicker">${esc(f.kind)} · <span class="num">${clock(i.s)}</span></p><h2>${esc(f.t)}</h2><p>${esc(f.s)}</p></div>
    <div class="film-act"><button type="button" class="btn small-btn" data-filmlink="${f.id}">העתקת קישור</button><a class="btn small-btn" href="${src(f, "mp4", i)}" download="legal-counsel-${f.id}.mp4">הורדה (<span class="num">${i.mb}</span> MB)</a></div></div>
    <p class="chips">${f.to.map(([t, v, tool]) => `<button type="button" class="chip" data-view="${v}"${tool ? ` data-tool="${tool}"` : ""}${v === "body" ? ` data-to="${f.story}"` : ""}>${esc(t)}</button>`).join("")}</p>
    <details class="how"><summary>התמליל המלא</summary>${i.text.map(t => `<p>${esc(t)}</p>`).join("")}</details><p class="small muted">${NOTE(f)}</p>`;
  $("#reel").innerHTML = FILMS.filter(x => I[x.id]).map(x => `<li><button type="button" data-film="${x.id}" aria-pressed="${x.id === f.id}"><span class="pic"><img src="${src(x, "jpg", I[x.id])}" alt="" width="640" height="360" loading="lazy" decoding="async"><i class="num">${clock(I[x.id].s)}</i></span><small>${esc(x.kind)}</small><b>${esc(x.t)}</b></button></li>`).join("");
  if (focus) { const v = $("#film video"); v.scrollIntoView({block: "center", behavior: "instant"}); v.focus({preventScroll: true}); }
}
export {show};
export async function start(ctx) {
  $("#view-films").addEventListener("click", e => {
    const b = e.target.closest("[data-film]"), l = e.target.closest("[data-filmlink]");
    if (b) { ctx.setParam(b.dataset.film); show(b.dataset.film, true); }
    if (l) copy(`${location.origin}${location.pathname}#view=films&p=${l.dataset.filmlink}`, "הקישור לסרטון הועתק");
  });
  await show(ctx.param);
}
/** a poster with a play button inside a page; the click puts the player in its place */
export async function posters(root) {
  const I = await need().catch(() => null); if (!I) return;
  for (const el of $$("[data-poster]", root)) {
    const f = FILMS.find(x => x.id === el.dataset.poster), i = I[f.id]; if (!i) { el.hidden = true; continue; }
    el.innerHTML = `<button type="button" class="poster" aria-label="הפעלת הסרטון: ${esc(f.t)}, ${clock(i.s)}"><img src="${src(f, "jpg", i)}" alt="" width="1280" height="720" loading="lazy" decoding="async"><span class="play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg></span><i class="num" aria-hidden="true">${clock(i.s)}</i></button>`;
    $("button", el).onclick = () => { el.innerHTML = player(f, i); const v = $("video", el); v.focus(); v.play().catch(() => {}); };
  }
}
