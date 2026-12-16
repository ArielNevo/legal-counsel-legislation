/* Search engine checks in Node, on the files the site serves. */
import {readFileSync} from "node:fs";
import {Engine} from "../docs/js/engine.js";
const D = "docs/data/", buf = f => { const b = readFileSync(D + f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const db = JSON.parse(readFileSync(D + "decisions.json", "utf8")), e = new Engine(db.d);
let t = performance.now(); await e.open(buf("index.bin")); await e.openLengths(buf("plen.bin"));
const pos = readFileSync(D + "pos.bin");
console.log("open", Math.round(performance.now() - t), "ms;", e.words.length, "words; positions end", e.positions.off.at(-1), "of", pos.length);
const OPT = {prefix: true, suffix: true, derive: true, substring: true};
let bytes = 0; const read = (a, b) => { bytes += b - a; return new Uint8Array(pos.subarray(a, b)); };
for (const q of process.argv.slice(2).length ? process.argv.slice(2) : ['ניגוד עניינים', '"ניגוד עניינים"', '"תקופת בחירות"', "חנינה קציבה", "=שימוע", "תמיכות -ספורט", "עמוטה", "חוק העונשין 61", "1.1501"]) {
  t = performance.now(); bytes = 0;
  if (e.needsPositions(q)) await e.loadPositions(q, OPT, read);
  const r = e.run(q, OPT), top = [...r.scores].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([d]) => db.d[d].t.slice(0, 60));
  console.log(`${q} → ${r.scores.size} | ${Math.round(performance.now() - t)} ms, ${Math.round(bytes / 1024)} KB |`, top.join(" || "));
}
