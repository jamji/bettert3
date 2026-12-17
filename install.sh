#!/usr/bin/env sh
# BetterT3 installer / updater (Linux, macOS; Windows: use install.ps1)
#   curl -L https://github.com/jamji/bettert3/releases/latest/download/install.sh | sh
# Env: BETTERT3_HOME (default ~/.better-t3), BETTERT3_VERSION, BETTERT3_NO_LAUNCHER=1
set -eu
REPO="jamji/bettert3"
HOME_DIR="${BETTERT3_HOME:-$HOME/.better-t3}"
say() { printf '\033[1;35m[BetterT3]\033[0m %s\n' "$*"; }
need() { command -v "$1" >/dev/null 2>&1 || { say "missing dependency: $1"; exit 1; }; }
need curl; need tar
case "$(uname -s)" in
  Linux) OS=linux ;;
  Darwin) OS=macos; need python3 ;;
  *) say "unsupported OS $(uname -s)"; exit 1 ;;
esac
if ! command -v node >/dev/null 2>&1; then
  say "Node.js 22+ is required"; case "$OS" in macos) say "  brew install node";; *) say "  e.g. sudo pacman -S nodejs  /  sudo apt install nodejs";; esac; exit 1; fi
case "$(node --version)" in v2[2-9]*|v[3-9]*) ;; *) say "Node 22+ required (found $(node --version))"; exit 1;; esac

API="https://api.github.com/repos/$REPO/releases"
VERSION="${BETTERT3_VERSION:-$(curl -fsSL "$API/latest" | sed -n 's/.*"tag_name": *"v\{0,1\}\([^"]*\)".*/\1/p' | head -1)}"
[ -n "$VERSION" ] || { say "could not determine latest version"; exit 1; }
BASE="https://github.com/$REPO/releases/download/v$VERSION"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
say "downloading BetterT3 $VERSION ($OS)"
curl -fsSL "$BASE/bettert3-$VERSION-$OS.tar.gz" -o "$TMP/bettert3-$VERSION-$OS.tar.gz"
curl -fsSL "$BASE/SHA256SUMS" -o "$TMP/SHA256SUMS"
(cd "$TMP" && grep "bettert3-$VERSION-$OS.tar.gz\$" SHA256SUMS | sha256sum -c - >/dev/null 2>&1 || { [ "$OS" = macos ] && grep "bettert3-$VERSION-$OS.tar.gz\$" SHA256SUMS | shasum -a 256 -c - >/dev/null; }) || { say "checksum mismatch — refusing to install"; exit 1; }
mkdir -p "$HOME_DIR"
tar -xzf "$TMP/bettert3-$VERSION-$OS.tar.gz" -C "$HOME_DIR" --strip-components=1
chmod +x "$HOME_DIR/bin/better-t3" "$HOME_DIR/host/"*.mjs "$HOME_DIR/host/"*.cjs 2>/dev/null || true
say "installed to $HOME_DIR"
[ -z "${BETTERT3_NO_LAUNCHER:-}" ] && "$HOME_DIR/bin/better-t3" install
case ":$PATH:" in *":$HOME/.local/bin:"*) mkdir -p "$HOME/.local/bin"; ln -sf "$HOME_DIR/bin/better-t3" "$HOME/.local/bin/better-t3"; say "command: better-t3";; esac
say "start T3 from the BetterT3 launcher, or:  $HOME_DIR/bin/better-t3 run"
