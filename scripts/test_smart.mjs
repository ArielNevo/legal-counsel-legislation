// The search exam, in a real browser: every question of tests/search_exam.json is asked in smart mode, and the first ten
// documents and the quoted answer are checked for the words a right answer must have.
//   node scripts/test_smart.mjs [http://localhost:8796/] [--show]
import { createRequire } from "node:module"; import { readFileSync } from "node:fs"; import { gunzipSync } from "node:zlib"; import os from "node:os"; import path from "node:path";
const { chromium } = createRequire(path.join(os.homedir(), ".cache/ariel-site/x.js"))("playwright-core");
const url = process.argv.find(a => a.startsWith("http")) || "http://localhost:8796/", show = process.argv.includes("--show");
const text = id => { const b = readFileSync(`docs/data/t/${id}.gz`); return gunzipSync(b).toString("utf8"); };
const b = await chromium.launch({channel: "chrome"}), p = await b.newPage({viewport: {width: 1280, height: 900}}); p.on("pageerror", e => console.log("ERR", e.message));
const no = Object.fromEntries(JSON.parse(readFileSync("docs/data/decisions.json", "utf8")).d.filter(d => d.k === "gl" && d.no).map(d => [d.id, d.no]));
let docs = 0, quotes = 0, n = 0, want = 0, got = 0;
for (const {q, any, no: need} of JSON.parse(readFileSync("tests/search_exam.json", "utf8"))) {
  const t = Date.now(); await p.goto("about:blank"); await p.goto(`${url}#q=${encodeURIComponent(q)}`);
  await p.waitForFunction(() => /חיפוש לפי מילים בלבד|פועל/.test(document.querySelector("#model-state").textContent) && !document.querySelector(".typing"), null, {timeout: 120000});
  const r = await p.evaluate(() => ({ids: [...document.querySelectorAll("#list [data-open]")].map(e => e.dataset.open).filter((x, i, a) => a.indexOf(x) === i).slice(0, 10), ans: document.querySelector("#answer")?.innerText || "", state: document.querySelector("#model-state").textContent.trim()}));
  const hit = s => any.some(w => s.includes(w)), good = r.ids.filter(id => hit(text(id))).length, ok = hit(r.ans); n++; docs += good / Math.max(1, r.ids.length); quotes += ok; const at = need ? r.ids.findIndex(i => no[i] === need) + 1 : 0; if (need) { want++; got += at > 0 && at <= 5; }
  console.log(`${ok ? "ok  " : "MISS"} ${good}/${r.ids.length} ${Date.now() - t}ms | ${q}${need ? ` [${need} at ${at || "-"}]` : ""}${/בלבד/.test(r.state) ? " [no model]" : ""}`); if (show || !ok) console.log("      " + r.ans.replace(/\s+/g, " ").slice(0, 700));
}
console.log(`documents ${(100 * docs / n).toFixed(0)}% · quoted answers ${quotes}/${n} · the expected guideline in the first five ${got}/${want}`); await b.close();
