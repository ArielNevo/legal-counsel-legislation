// A small file server for a first look. Needs Node only:  node server/serve.mjs   then open http://localhost:8370
// It answers only this computer. Another port: node server/serve.mjs 9000. Another folder: node server/serve.mjs 9000 path/to/folder
import { createServer } from "node:http";
import { createReadStream, statSync } from "node:fs";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(process.argv[3] ?? join(dirname(fileURLToPath(import.meta.url)), "..", "app")), port = Number(process.argv[2] ?? 8370), u = "; charset=utf-8";
const TYPES = {".html": `text/html${u}`, ".js": `text/javascript${u}`, ".mjs": `text/javascript${u}`, ".css": `text/css${u}`, ".csv": `text/csv${u}`, ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".mp4": "video/mp4", ".vtt": `text/vtt${u}`};
createServer((q, r) => {
  let file;
  try { file = resolve(join(root, decodeURIComponent(new URL(q.url, "http://x").pathname))); if (file.includes("\0")) throw 0; } catch { r.writeHead(400).end(); return; }
  if (file !== root && !file.startsWith(root + sep)) { r.writeHead(403).end(); return; }
  try {
    if (statSync(file).isDirectory()) file = join(file, "index.html");
    const size = statSync(file).size, m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range ?? ""), a = m ? Number(m[1]) : 0, b = m && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (m && a > b) { r.writeHead(416, {"Content-Range": `bytes */${size}`}).end(); return; }
    const head = {"Content-Type": TYPES[extname(file).toLowerCase()] ?? "application/octet-stream", "Content-Length": b - a + 1, "Accept-Ranges": "bytes", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-cache"};
    if (m) head["Content-Range"] = `bytes ${a}-${b}/${size}`;
    r.writeHead(m ? 206 : 200, head);
    if (q.method === "HEAD" || !size) r.end(); else createReadStream(file, {start: a, end: b}).on("error", () => r.destroy()).pipe(r);
  } catch { r.writeHead(404).end("404"); }
}).listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}`));
