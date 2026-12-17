#!/usr/bin/env bash
# Builds release assets into dist/ for the version in VERSION.
set -euo pipefail
cd "$(dirname "$0")/.."
V="$(tr -d '[:space:]' < VERSION)"; NAME="bettert3-$V"; rm -rf dist "$NAME"; mkdir -p dist
git archive --format=tar --prefix="$NAME/" HEAD | tar -x
tar -czf "dist/$NAME.tar.gz" "$NAME"; rm -rf "$NAME"
cp install.sh dist/; chmod +x dist/install.sh
(cd dist && sha256sum "$NAME.tar.gz" install.sh > SHA256SUMS)
echo "dist/:"; ls -la dist | tail -n +2; cat dist/SHA256SUMS
