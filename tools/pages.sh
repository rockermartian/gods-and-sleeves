#!/bin/sh
# Reconstruit la branche gh-pages : main à la racine du site, v2 dans /v2/. Ne touche à aucune des deux branches.
set -e
cd "$(dirname "$0")/.."
T=$(mktemp -d); I=$(mktemp -u)
git archive origin/main | tar -x -C "$T"
mkdir "$T/v2"; git archive v2 | tar -x -C "$T/v2"
sed -i 's/"Gods & Sleeves"/"Gods \& Sleeves v2"/' "$T/v2/manifest.webmanifest"
sed -i 's/Gods &amp; Sleeves<\/title>/Gods \&amp; Sleeves v2<\/title>/; s/content="Gods &amp; Sleeves"/content="Gods \&amp; Sleeves v2"/' "$T/v2/index.html"
(cd "$T/v2" && node tools/build-sw.js && rm -rf tools test tests docs README.md package.json .nojekyll .github .gitignore)
touch "$T/.nojekyll"
GIT_INDEX_FILE=$I git --work-tree="$T" add -A
TREE=$(GIT_INDEX_FILE=$I git write-tree)
P=$(git rev-parse -q --verify origin/gh-pages || true)
C=$(git commit-tree "$TREE" ${P:+-p "$P"} -m "${1:-Site : main à la racine, v2 dans /v2/}")
git update-ref refs/heads/gh-pages "$C"
rm -rf "$T" "$I"
echo "gh-pages prête ($C) : git push origin gh-pages"
