#!/bin/sh
# Publie main : GitHub Pages sert la branche gh-pages, qui doit être une copie exacte de main.
set -e
cd "$(dirname "$0")/.."
git fetch -q origin main gh-pages
C=$(git commit-tree 'origin/main^{tree}' -p origin/gh-pages -m "${1:-Site : copie de main}")
git push origin "$C:refs/heads/gh-pages"
