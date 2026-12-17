#!/bin/zsh
cd "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null || ! node -e 'process.exit(+process.versions.node.split(".")[0]>=18?0:1)' >/dev/null 2>&1; then
  echo "未检测到合适的 Node.js 环境，将打开单机版。"
  open dist/index.html
  exit
fi
exec node launch.mjs "$@"
