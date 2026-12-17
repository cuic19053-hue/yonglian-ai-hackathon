#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  echo "请安装 Node.js 22 或更高版本后再打开。"
  exit 1
fi
node guide/server.mjs --open
