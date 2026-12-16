// Scanned verdicts -> raw/ocr/<id>.txt, with Tesseract (tesseract.js, Hebrew). Pages are joined with a form feed.
import {createRequire} from "node:module"; import fs from "node:fs"; import path from "node:path"; import {fileURLToPath} from "node:url";
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), C = path.join(ROOT, ".cache/ocr");
const {createWorker, createScheduler} = createRequire(C + "/")("tesseract.js");
const files = fs.readdirSync(C + "/png").filter(f => !fs.existsSync(`${ROOT}/raw/ocr/${f.split("__")[0]}.txt`)).sort(), out = {}, sch = createScheduler();
for (let i = 0; i < 8; i++) sch.addWorker(await createWorker("heb", 1, {langPath: C + "/node_modules/@tesseract.js-data/heb/4.0.0_best_int", cacheMethod: "none", gzip: true}));
fs.mkdirSync(ROOT + "/raw/ocr", {recursive: true});
const total = {}; for (const f of files) { const id = f.split("__")[0]; total[id] = (total[id] ?? 0) + 1; }
let done = 0;
// a document is written as soon as its last page is read, so a stopped run continues where it ended
await Promise.all(files.map(async f => {
  const {data} = await sch.addJob("recognize", `${C}/png/${f}`); const [id, p] = f.replace(".png", "").split("__");
  const P = (out[id] ??= []); P[+p] = {t: data.text, c: data.confidence};
  if (P.filter(Boolean).length < total[id]) return;
  fs.writeFileSync(`${ROOT}/raw/ocr/${id}.txt`, P.map(x => x.t).join("\f")); out[id] = [];
  console.log(++done, id, P.length, "pages, confidence", Math.round(P.reduce((s, x) => s + x.c, 0) / P.length));
}));
await sch.terminate();
