/* Where every field came from, how much of it is missing, and what was found to be wrong in the source. */
import {$, esc, nf, load, KIND, fmtDate} from "./util.js?v=4";
export async function start(c) {
  const q = await load("quality.json"), p = (a, b) => b ? Math.round(100 * a / b) : 0, total = q.rows.reduce((a, r) => a + r.n, 0), text = q.rows.reduce((a, r) => a + r.text, 0), ocr = q.rows.reduce((a, r) => a + r.ocr, 0), R = q.rules;
  const items = L => `<ul>${L.map(i => `<li><button type="button" class="link" data-open="${esc(c.D[i].id)}">${esc(c.D[i].t)}</button></li>`).join("")}</ul>`;
  $("#quality").innerHTML = `
    <h3 aria-level="2">כמה מסמכים יש כאן</h3>
    <p>נאספו ${nf(total)} מסמכים משבע רשימות, ול־${nf(text)} מהם יש כאן טקסט מלא. ${nf(ocr)} פורסמו כתמונה סרוקה, והטקסט שלהם זוהה אוטומטית.</p>
    <div class="tscroll" tabindex="0" role="region" aria-label="מסמכים וכיסוי השדות לפי מקור" style="max-height:none"><table class="q"><thead><tr><th scope="col">מקור</th><th scope="col">ברשימה הרשמית</th><th scope="col">כאן</th><th scope="col">סרוקים</th>${Object.values(q.cols).map(h => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead>
    <tbody>${q.rows.map(r => `<tr><th scope="row">${KIND[r.k].label}</th><td class="num">${nf(r.listed)}</td><td class="num">${nf(r.n)}</td><td class="num">${nf(r.ocr)}</td>${Object.keys(q.cols).map(f => `<td><div class="covbar" style="background:var(--paper-2)"><i style="width:${p(r[f], r.n)}%;background:var(${KIND[r.k].c})"></i></div><span class="num">${p(r[f], r.n)}%</span></td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <p class="small muted">בחוות הדעת יש כאן מסמך אחד יותר מברשימה, כי מסמך שמופיע באתר הרשמי בין מבחני התמיכה הוא חוות דעת. עמדה אחת הופיעה פעמיים ואוחדה. בתזכירים הרשימה סופרת רק פרסומים עם קובץ. שדה ריק אומר שהפרט לא זוהה, ולא שהוא חסר במסמך.</p>
    <h3 aria-level="2">מאיפה הגיע כל פרט</h3>
    <ul>
      <li><b>מהרשימות הרשמיות:</b> הכותרות, רוב התאריכים, המשרד, הערכאה, השאלה המשפטית בעמדות, והמועד האחרון להערות בתזכירים.</li>
      <li><b>מתוך הטקסט, לפי כללים קבועים:</b> מטרת התמיכה (${nf(R.goal)} מבחנים), עמדת היועץ או היועצת (${nf(R.pos)} עמדות), פסק הדין שצורף (${nf(R.rul)}), סיכום בלשון המסמך (${nf(R.concl)}), וסעיפי ההנחיות. אלה העתקות של משפטים מהמסמך, ולא ניסוח חדש.</li>
      <li><b>לפי מילים:</b> חלק מתחומי המשפט, ובמבחני התמיכה תחום הפעילות, האוכלוסייה, סוג הגוף והאזור. זהו סיווג משוער, שנועד לצמצם רשימה.</li>
      <li><b>חיקוקים ופסקי דין:</b> השמות ומספרי ההליכים זוהו בטקסט. כתיבים שונים של אותו חוק אוחדו, ולכן ייתכנו החמצות וכפילויות בודדות.</li>
      <li><b>מקומות בארץ:</b> שמות של יישובים, רשויות ואזורים זוהו בטקסט לפי ההקשר, ב־${nf(c.D.filter(d => d.rg).length)} מסמכים. כתובות, שמות של בתי משפט ופסקי דין מצוטטים לא נספרו. חוות הדעת במשפט עברי לא נבדקו, ובהנחיות ההיסטוריות נספרו רק מקומות שכתוב לידם שהם עירייה, מועצה או יישוב. בדקנו מדגם, ולא את כל המסמכים.</li>
      <li><b>הקשר בין הנחיה היסטורית לעדכנית:</b> ${nf(R.older)} הנחיות עדכניות קושרו לנוסח קודם, לפי המספר הישן שמודפס עליהן.</li>
    </ul>
    <h3 aria-level="2">מה חשוב לדעת לפני שמסתמכים</h3>
    <ul>
      <li><b>הנוסח המחייב הוא המקור.</b> לכל מסמך יש קישור לקובץ הרשמי. לפני ציטוט או החלטה צריך לפתוח אותו.</li>
      <li><b>ההנחיות ההיסטוריות קשות לקריאה.</b> הן הודפסו במכונת כתיבה ונסרקו. בכלל המסמכים הסרוקים, בערך ${q.known_share}% מהמילים שזוהו הן מילים מוכרות, והשאר כוללות גם שמות וגם שגיאות קריאה. חיפוש עלול לפספס מילה ששובשה.</li>
      <li><b>מבחן תמיכה הוא לא קול קורא.</b> המבחן קובע כללים לחלוקה. אם יש תקציב ואם אפשר להגיש בקשה, בודקים באתר המשרד שמפרסם אותו.</li>
      <li><b>לא כל מה שנכתב פורסם.</b> המאגר כולל רק מסמכים שפורסמו באתרים הרשמיים.</li>
      <li><b>המפה לא סופרת פניות.</b> היא מראה כמה מסמכים מזכירים כל מקום. פניות של אזרחים לא פורסמו, והן לא נמצאות כאן.</li>
      <li><b>הנתונים לא מתעדכנים מעצמם.</b> האיסוף האחרון היה ב־${fmtDate(q.built)}. מה שפורסם אחר כך לא נמצא כאן.</li>
      <li><b>שמות ופרטים</b> מופיעים כאן כפי שפורסמו באתר הרשמי.</li>
    </ul>
    <h3 aria-level="2">תקלות שמצאנו במקור</h3>
    <ul>
      <li>ב־${nf(q.other_file.length)} עמדות הקובץ שמקושר באתר הרשמי שייך לתיק אחר. בכל אחת מהן יש על כך הערה.</li>
      ${q.missing.length ? `<li>${nf(q.missing.length)} קבצים של הנחיות היסטוריות לא ירדו מהאתר הרשמי, גם בניסיון חוזר.</li>` : ""}
      <li>${nf(q.own_title.length)} מסמכים מופיעים ברשימה הרשמית בלי כותרת. הכותרת שלהם כאן נכתבה אחרי קריאת המסמך.</li>
    </ul>
    <details class="how"><summary>העמדות שהקובץ שלהן שייך לתיק אחר</summary>${items(q.other_file)}</details>
    <details class="how"><summary>מסמכים בלי טקסט (${nf(q.nofile.length)})</summary>${items(q.nofile)}</details>
    <h3 aria-level="2">הנתונים להורדה</h3>
    <p><a class="btn" href="data/documents.csv" download>כל הרשומות בקובץ לאקסל</a></p>
    <h3 aria-level="2">עדכונים</h3>
    <ul><li><b class="num">17.12.2026</b> האתר סודר מחדש: ארבע לשוניות ולשוניות משנה, עמוד "כל המקורות" ותיבת חיפוש בכל עמוד.</li><li><b class="num">16.12.2026</b> נוספו ניתוחים ומפה, ונוסף סינון לפי אזור ולפי יישוב.</li><li><b class="num">16.12.2026</b> גרסה ראשונה.</li></ul>`;
}
