#!/bin/sh
# RelyCode one-line installer. Downloads a standalone binary from the public
# GitHub Release, installs it to ~/.local/bin and adds that folder to PATH.
# No account, no telemetry, no build tools required.

set -eu

VERSION="${RELYCODE_VERSION:-v1.0.4}"
REPO="RELYBAL-HUB/RelyCode"
BASE="https://github.com/$REPO/releases/download/$VERSION"
INSTALL_DIR="${RELYCODE_INSTALL_DIR:-$HOME/.local/bin}"

os=$(uname -s)
arch=$(uname -m)

case "$os" in
  Darwin)
    case "$arch" in
      arm64|aarch64) asset="relycode-macos-arm64" ;;
      x86_64) asset="relycode-macos-x64" ;;
      *) echo "RelyCode: unsupported Mac architecture: $arch" >&2; exit 1 ;;
    esac
    ;;
  Linux)
    case "$arch" in
      x86_64|amd64) asset="relycode-linux-x64" ;;
      *) echo "RelyCode: unsupported Linux architecture: $arch" >&2; exit 1 ;;
    esac
    ;;
  *)
    echo "RelyCode: unsupported operating system: $os" >&2
    echo "Windows users: irm https://raw.githubusercontent.com/RELYBAL-HUB/RelyCode/main/install.ps1 | iex" >&2
    exit 1
    ;;
esac

echo "Installing RelyCode $VERSION ($asset)..."
mkdir -p "$INSTALL_DIR"

tmp="$INSTALL_DIR/.relycode-download.$$"
cleanup() { rm -f "$tmp" 2>/dev/null || true; }
trap cleanup EXIT HUP INT TERM

if command -v curl >/dev/null 2>&1; then
  curl -fL --retry 3 "$BASE/$asset" -o "$tmp"
elif command -v wget >/dev/null 2>&1; then
  wget -q -O "$tmp" "$BASE/$asset"
else
  echo "RelyCode: curl or wget is required." >&2
  exit 1
fi

# Basic sanity check: compiled binaries are tens of megabytes.
size=$(wc -c < "$tmp" | tr -d ' ')
if [ "$size" -lt 10000000 ]; then
  echo "RelyCode: downloaded file is too small ($size bytes). Check the release asset." >&2
  exit 1
fi

chmod +x "$tmp"
mv -f "$tmp" "$INSTALL_DIR/relycode"
trap - EXIT HUP INT TERM

# Add the install folder to PATH for future shells.
case "$SHELL" in
  */fish)
    profile="$HOME/.config/fish/config.fish"
    mkdir -p "$(dirname "$profile")"
    if ! grep -q 'fish_add_path.*\.local/bin' "$profile" 2>/dev/null; then
      printf '\nfish_add_path %s\n' "$INSTALL_DIR" >> "$profile"
    fi
    ;;
  */zsh|*/bash|*)
    profile="$HOME/.zshrc"
    if [ ! -f "$profile" ]; then profile="$HOME/.bashrc"; fi
    if [ ! -f "$profile" ]; then profile="$HOME/.profile"; fi
    line="export PATH=\"$INSTALL_DIR:\$PATH\""
    if [ -f "$profile" ] && ! grep -Fq "$INSTALL_DIR" "$profile"; then
      printf '\n%s\n' "$line" >> "$profile"
    fi
    ;;
esac

echo ""
echo "RelyCode installed to $INSTALL_DIR/relycode"
echo "Open a new terminal, go to any project folder, and run: relycode"
echo "No account, no telemetry. Everything stays on this machine."
