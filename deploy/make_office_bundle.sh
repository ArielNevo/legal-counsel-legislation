#!/bin/bash
# Build the folder that is moved to the ministry's internal server. Usage: bash deploy/make_office_bundle.sh [target]
# Everything comes from the committed version (HEAD), so the folder always equals what is in git.
set -e
cd "$(dirname "$0")/.."
OUT="${1:-office-deployment}"
[ -z "$(git status --porcelain)" ] || { echo "יש שינויים שלא נשמרו ב-git"; exit 1; }
mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"
[ ! -e "$OUT/.git" ] || { echo "היעד הוא מאגר git"; exit 1; }
T="$(mktemp -d)"
git archive --format=tar HEAD | tar -x -C "$T"
mkdir -p "$OUT/app" "$OUT/server" "$OUT/source"
rsync -a --delete "$T/" "$OUT/source/"
rsync -a --delete "$T/docs/" "$OUT/app/"
# the sharing tags point to the public address; an internal copy does not need them
sed -i.bak -e '/<meta property="og:/d' -e '/<meta name="twitter:/d' "$OUT/app/index.html" && rm "$OUT/app/index.html.bak"
cp deploy/office/web.config "$OUT/app/"
cp deploy/office/web.config deploy/office/nginx.conf deploy/office/Dockerfile deploy/office/serve.mjs deploy/office/start-windows.ps1 deploy/office/verify.ps1 "$OUT/server/"
cp deploy/office/start.cmd deploy/office/README.md "$OUT/"
git bundle create "$OUT/source/repo.bundle" HEAD main 2>/dev/null
git rev-parse HEAD > "$OUT/VERSION"
rm -rf "$T"
(cd "$OUT" && find . -type f ! -name MANIFEST.sha256 ! -name .DS_Store -print0 | LC_ALL=C sort -z | xargs -0 shasum -a 256 > MANIFEST.sha256)
du -sh "$OUT"/*
echo "מוכן: $OUT"
