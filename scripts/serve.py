"""Preview server for docs/: no caching, and byte ranges like GitHub Pages (the search reads parts of pos.bin)."""
import os, re, sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent / "docs"

class H(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm", ".gz": "application/gzip"}
    def __init__(self, *a, **k): super().__init__(*a, directory=str(ROOT), **k)
    def end_headers(self): self.send_header("Cache-Control", "no-store"); super().end_headers()
    def log_message(self, *a): pass
    def do_GET(self):
        m = re.fullmatch(r"bytes=(\d+)-(\d*)", self.headers.get("Range", "")); p = self.translate_path(self.path)
        if not m or not os.path.isfile(p): return super().do_GET()
        size = os.path.getsize(p); a = int(m[1]); b = min(int(m[2] or size - 1), size - 1)
        if a > b: self.send_error(416); return
        self.send_response(206); self.send_header("Content-Type", self.guess_type(p)); self.send_header("Content-Range", f"bytes {a}-{b}/{size}"); self.send_header("Content-Length", str(b - a + 1)); self.end_headers()
        with open(p, "rb") as f: f.seek(a); self.wfile.write(f.read(b - a + 1))

ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 8796), H).serve_forever()
