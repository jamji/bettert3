#!/usr/bin/env sh
# BetterT3 installer / updater.
#   curl -L https://github.com/jamji/bettert3/releases/latest/download/install.sh | sh
# Env: BETTERT3_HOME (default ~/.better-t3), BETTERT3_VERSION (default: latest release), BETTERT3_NO_LAUNCHER=1
set -eu
REPO="jamji/bettert3"
HOME_DIR="${BETTERT3_HOME:-$HOME/.better-t3}"
say() { printf '\033[1;35m[BetterT3]\033[0m %s\n' "$*"; }
need() { command -v "$1" >/dev/null 2>&1 || { say "missing dependency: $1"; exit 1; }; }
need curl; need tar; need node; need python3
[ "$(uname)" = "Linux" ] || say "WARNING: only Linux is tested so far."
case "$(${NODE:-node} --version)" in v2[2-9]*|v[3-9]*) ;; *) say "Node 22+ required (found $(node --version))"; exit 1;; esac

API="https://api.github.com/repos/$REPO/releases"
if [ -n "${BETTERT3_VERSION:-}" ]; then VERSION="$BETTERT3_VERSION"; else
  VERSION="$(curl -fsSL "$API/latest" | python3 -c 'import json,sys; print(json.load(sys.stdin)["tag_name"])')"; fi
VERSION="${VERSION#v}"
BASE="https://github.com/$REPO/releases/download/v$VERSION"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
say "downloading BetterT3 $VERSION"
curl -fsSL "$BASE/bettert3-$VERSION.tar.gz" -o "$TMP/bettert3-$VERSION.tar.gz"
curl -fsSL "$BASE/SHA256SUMS" -o "$TMP/SHA256SUMS"
(cd "$TMP" && grep "bettert3-$VERSION.tar.gz" SHA256SUMS | sha256sum -c - >/dev/null) || { say "checksum mismatch — refusing to install"; exit 1; }
mkdir -p "$HOME_DIR"
tar -xzf "$TMP/bettert3-$VERSION.tar.gz" -C "$HOME_DIR" --strip-components=1
chmod +x "$HOME_DIR/bin/better-t3"
say "installed to $HOME_DIR"
if [ -z "${BETTERT3_NO_LAUNCHER:-}" ]; then "$HOME_DIR/bin/better-t3" install; fi
# PATH convenience: link into ~/.local/bin when it exists or is on PATH
if [ -d "$HOME/.local/bin" ] || echo "$PATH" | tr ':' '\n' | grep -qx "$HOME/.local/bin"; then
  mkdir -p "$HOME/.local/bin"; ln -sf "$HOME_DIR/bin/better-t3" "$HOME/.local/bin/better-t3"; say "command: better-t3"
fi
say "start T3 with:  $HOME_DIR/bin/better-t3 run"
