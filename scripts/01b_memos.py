"""Download the published file of every memorandum and draft regulation of the Ministry of Justice (data/sources/tazkirim.json) → raw/memos/.
Uses /usr/bin/curl with its default User-Agent, six files at a time. Re-running skips files that already exist."""
import glob, hashlib, json, os, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "raw", "memos")
SIG = {b"%PDF": ".pdf", b"PK\x03\x04": ".docx", b"\xd0\xcf\x11\xe0": ".doc", b"{\\rt": ".rtf"}


def have(i): return next((p for p in glob.glob(os.path.join(OUT, i + ".*")) if not p.endswith(".part")), None)


def one(j):
    i, u = j
    if have(i): return i, "have"
    p = os.path.join(OUT, i + ".part"); why = ""
    for k in range(3):
        time.sleep(k * 8)
        r = subprocess.run(["/usr/bin/curl", "-sS", "-L", "--fail", "--globoff", "--connect-timeout", "30", "--max-time", "240", "-o", p, u], capture_output=True, text=True)
        if r.returncode == 0 and os.path.getsize(p) > 500:
            with open(p, "rb") as fh: h = fh.read(4); fh.seek(max(0, os.path.getsize(p) - 4096)); tail = fh.read()
            ext = SIG.get(h)
            if ext and (ext != ".pdf" or b"%%EOF" in tail): os.replace(p, os.path.join(OUT, i + ext)); return i, "ok"
            why = f"unknown file {h!r}"
        else: why = r.stderr.strip()[:120]
    if os.path.exists(p): os.remove(p)
    return i, "FAILED " + why


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    X = json.load(open(os.path.join(ROOT, "data/sources/tazkirim.json"), encoding="utf-8"))
    J = [("me-" + x["id"] + (f"-f{n + 1}" if n else ""), u) for x in X for n, u in enumerate(x["files"] or [])]
    print("files", len(J), flush=True); bad = []
    with ThreadPoolExecutor(6) as ex:
        for n, (i, s) in enumerate(ex.map(one, J), 1):
            if s.startswith("FAILED"): bad.append((i, s))
            if n % 25 == 0: print(n, "failed", len(bad), flush=True)
    F = {}
    for i, u in J:
        p = have(i); F[i] = {"url": u, "file": os.path.relpath(p, ROOT), "size": os.path.getsize(p), "sha": hashlib.sha256(open(p, "rb").read()).hexdigest()[:16]} if p else {"url": u, "error": "not downloaded"}
    json.dump(F, open(os.path.join(ROOT, "data/files-memos.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    print("ok", sum("file" in f for f in F.values()), "failed", bad[:20], "MB", round(sum(f.get("size", 0) for f in F.values()) / 1e6))
