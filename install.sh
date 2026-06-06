#!/usr/bin/env bash
set -euo pipefail

BOLD="\033[1m"
BLUE="\033[34m"
GREEN="\033[32m"
YELLOW="\033[33m"
RED="\033[31m"
DIM="\033[2m"
RESET="\033[0m"

USAGE="Usage: ./install.sh [--binary] [path-to-project]"

show_help() {
  echo -e "${BOLD}${BLUE}fab installer${RESET}\n"
  echo -e "$USAGE\n"
  echo -e "Options:"
  echo -e "  --binary       Compile a standalone binary (no Bun required to run)"
  echo -e "  path-to-project  Install from a specific project directory\n"
  echo -e "Examples:"
  echo -e "  ${DIM}$ ./install.sh${RESET}              # symlink install"
  echo -e "  ${DIM}$ ./install.sh --binary${RESET}     # compile + install binary"
  exit 0
}

# --- parse args --------------------------------------------------------------

BINARY=false
PROJECT_DIR=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --help|-h) show_help ;;
    --binary) BINARY=true; shift ;;
    -*)
      echo -e "${RED}Unknown flag: $1${RESET}\n$USAGE"
      exit 1
      ;;
    *)
      PROJECT_DIR="$1"
      shift
      ;;
  esac
done

# --- resolve project dir -----------------------------------------------------

if [[ -z "$PROJECT_DIR" ]]; then
  PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
fi
PROJECT_DIR="$(cd "$PROJECT_DIR" && pwd)"

if [[ ! -f "$PROJECT_DIR/src/index.ts" ]]; then
  echo -e "${RED}Error:${RESET} Could not find src/index.ts in $PROJECT_DIR"
  echo -e "$USAGE"
  exit 1
fi

echo -e "${BOLD}${BLUE}fab installer${RESET}\n"
echo -e "Project: ${BLUE}$PROJECT_DIR${RESET}"

# --- pick bin dir ------------------------------------------------------------

BIN_DIR=""

for candidate in /usr/local/bin "$HOME/.local/bin"; do
  if [[ -d "$candidate" ]] && [[ -w "$candidate" ]]; then
    BIN_DIR="$candidate"
    break
  fi
done

if [[ -z "$BIN_DIR" ]]; then
  echo -e "\n${YELLOW}No writable bin directory found.${RESET}"
  echo "Tried: /usr/local/bin, ~/.local/bin"

  read -rp "Create ~/.local/bin? [Y/n] " REPLY
  if [[ "${REPLY:-y}" =~ ^[Yy]?$ ]]; then
    BIN_DIR="$HOME/.local/bin"
    mkdir -p "$BIN_DIR"
  else
    echo -e "\n${RED}Aborted.${RESET} No install location available."
    exit 1
  fi
fi

BIN_PATH="$BIN_DIR/fab"

# --- install method ----------------------------------------------------------

if $BINARY; then
  # --- compile binary --------------------------------------------------------

  echo -e "\n${BOLD}Compiling standalone binary...${RESET}"

  mkdir -p "$PROJECT_DIR/dist"

  (cd "$PROJECT_DIR" && bun build ./src/index.ts \
    --compile \
    --minify \
    --bytecode \
    --outfile dist/fab)

  echo -e "\n${DIM}Binary size: $(du -h "$PROJECT_DIR/dist/fab" | cut -f1)${RESET}"

  # --- install binary --------------------------------------------------------

  echo -e "Installing ${BLUE}$BIN_PATH${RESET}"

  rm -f "$BIN_PATH"
  cp "$PROJECT_DIR/dist/fab" "$BIN_PATH"
  chmod +x "$BIN_PATH"

else
  # --- install deps ----------------------------------------------------------

  if [[ ! -d "$PROJECT_DIR/node_modules" ]]; then
    echo -e "\nInstalling dependencies..."
    (cd "$PROJECT_DIR" && bun install --frozen-lockfile) || {
      echo -e "${YELLOW}Warning:${RESET} frozen lockfile failed, falling back..."
      (cd "$PROJECT_DIR" && bun install)
    }
  fi

  # --- symlink wrapper -------------------------------------------------------

  echo -e "\nLinking ${BLUE}$BIN_PATH${RESET} → script"

  rm -f "$BIN_PATH"

  cat > "$BIN_PATH" <<SCRIPT
#!/usr/bin/env bash
exec bun "$PROJECT_DIR/src/index.ts" "\$@"
SCRIPT

  chmod +x "$BIN_PATH"
fi

# --- verify ------------------------------------------------------------------

echo -e "\nVerifying..."
if "$BIN_PATH" --version >/dev/null 2>&1; then
  echo -e "${GREEN}✓${RESET} Install successful"
else
  echo -e "${RED}✗${RESET} Verification failed."
  exit 1
fi

# --- check PATH --------------------------------------------------------------

if ! echo "$PATH" | tr ':' '\n' | grep -qxF "$BIN_DIR"; then
  echo -e "\n${YELLOW}⚠${RESET}  $BIN_DIR is not in your PATH."
  echo "    Add this to your shell config (~/.zshrc or ~/.bashrc):"
  echo ""
  echo -e "    ${BOLD}export PATH=\"\$HOME/.local/bin:\$PATH\"${RESET}"
  echo ""
fi

# --- done --------------------------------------------------------------------

echo ""
echo -e "${BOLD}Done!${RESET} Run:"
echo -e "  ${GREEN}fab${RESET}              # interactive"
echo -e "  ${GREEN}fab my-app --yes${RESET}      # one-liner"
echo -e "  ${GREEN}fab --help${RESET}           # options"
echo ""

# --- uninstall tip -----------------------------------------------------------

echo -e "${BOLD}To uninstall:${RESET}"
echo -e "  rm ${BIN_PATH}"
echo ""
