"""Download every published file of the six listings.
Input : data/sources/*.json (exported from the public gov.il pages)   Output: raw/<kind>/<id>.<ext>, data/files.json
Uses /usr/bin/curl with its default User-Agent, a few files at a time. Re-running skips files that already exist."""
import hashlib, json, os, re, subprocess, sys, time, urllib.parse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "raw")
BLOB = "https://www.gov.il/BlobFolder/dynamiccollectorresultitem/%s/he/%s"
PRE = {"opinions": "op", "guidelines": "gl", "historical": "hi", "appearances": "ap", "jewish": "jl", "supports": "su"}


def rec_id(kind, r):
    if kind in ("opinions", "guidelines"):
        return PRE[kind] + "-" + hashlib.sha1(r["Data"]["Document"][0]["FileName"].rsplit("/", 1)[-1].encode()).hexdigest()[:8]
    return PRE[kind] + "-" + re.sub(r"[^0-9A-Za-z_]+", "-", r["UrlName"]).strip("-")


def files_of(kind, r):
    d = r["Data"]
    if kind in ("opinions", "guidelines"):
        return [(f["FileName"], (f.get("Extension") or "pdf").lower()) for f in d["Document"]]
    return [(BLOB % (urllib.parse.quote(r["UrlName"]), urllib.parse.quote(f["FileName"])), (f.get("Extension") or "pdf").lower()) for f in d.get("file") or d.get("File") or []]


def jobs():
    out = []
    for kind in PRE:
        seen = Counter()
        for r in json.load(open(os.path.join(ROOT, "data", "sources", kind + ".json"), encoding="utf-8"))["results"]:
            i = rec_id(kind, r); seen[i] += 1
            if seen[i] > 1: i += f"-{seen[i]}"
            for n, (u, e) in enumerate(files_of(kind, r)):
                out.append((i + (f"-f{n+1}" if n else ""), kind, e, u))
    return out


def ok(p):
    """complete on disk; a PDF that was cut in the middle has no end mark"""
    if not os.path.exists(p) or os.path.getsize(p) <= 500: return False
    if not p.endswith(".pdf"): return True
    with open(p, "rb") as fh:
        fh.seek(max(0, os.path.getsize(p) - 4096)); return b"%%EOF" in fh.read()


def fetch_batch(batch):
    """one curl process and one connection for the whole batch"""
    for k in range(4):
        left = [(os.path.join(RAW, kind, f"{i}.{e}"), u) for i, kind, e, u in batch if not ok(os.path.join(RAW, kind, f"{i}.{e}"))]
        if not left: break
        time.sleep(k * 9); cfg = []
        for p, u in left:
            os.makedirs(os.path.dirname(p), exist_ok=True); cfg += ['url = "%s"' % u, 'output = "%s.part"' % p]
        subprocess.run(["/usr/bin/curl", "-4", "-sS", "-L", "--fail", "--globoff", "--connect-timeout", "30", "--speed-limit", "100", "--speed-time", "60", "-K", "-"], input="\n".join(cfg), text=True, capture_output=True)
        for p, _ in left:
            if os.path.exists(p + ".part"):
                h = open(p + ".part", "rb").read(400)
                good = os.path.getsize(p + ".part") > 500 and not h.lstrip().lower().startswith((b"<!doctype", b"<html", b"{"))
                os.replace(p + ".part", p) if good else os.remove(p + ".part")


def record(j):
    i, kind, ext, url = j; p = os.path.join(RAW, kind, f"{i}.{ext}")
    if not ok(p): return i, {"kind": kind, "url": url, "error": "not downloaded"}
    return i, {"kind": kind, "url": url, "file": os.path.relpath(p, ROOT), "size": os.path.getsize(p), "sha": hashlib.sha256(open(p, "rb").read()).hexdigest()[:16]}


if __name__ == "__main__":
    J = jobs(); print("files", len(J), Counter(j[1] for j in J), Counter(j[2] for j in J), flush=True)
    B = [J[i:i + 15] for i in range(0, len(J), 15)]
    with ThreadPoolExecutor(6) as ex:
        for n, _ in enumerate(ex.map(fetch_batch, B), 1):
            if n % 10 == 0: print(n * 15, "/", len(J), flush=True)
    files = dict(map(record, J))
    json.dump(files, open(os.path.join(ROOT, "data", "files.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    print(Counter((f["kind"], "ok" if "file" in f else "FAILED") for f in files.values()))
    print("MB", round(sum(f.get("size", 0) for f in files.values()) / 1e6)); print([(k, f["url"], f["error"]) for k, f in files.items() if "error" in f][:15])
