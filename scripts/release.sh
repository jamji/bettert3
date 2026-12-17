#!/usr/bin/env bash
# Builds per-OS release assets into dist/ for the version in VERSION.
set -euo pipefail
cd "$(dirname "$0")/.."
V="$(tr -d '[:space:]' < VERSION)"
rm -rf dist; mkdir -p dist
for OS in linux macos windows; do
  N="bettert3-$V-$OS"; mkdir -p "dist/$N"
  git archive --format=tar HEAD | tar -x -C "dist/$N"
  case "$OS" in
    windows) (cd dist && zip -qr "$N.zip" "$N");;
    *)       tar -czf "dist/$N.tar.gz" -C dist "$N";;
  esac
  rm -rf "dist/$N"
done
cp install.sh install.ps1 dist/; chmod +x dist/install.sh
(cd dist && { sha256sum bettert3-* install.sh install.ps1 2>/dev/null || shasum -a 256 bettert3-* install.sh install.ps1; } > SHA256SUMS)
ls -la dist | tail -n +2; cat dist/SHA256SUMS
