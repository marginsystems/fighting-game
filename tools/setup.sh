#!/bin/bash
# A browser for the picture tool on a fresh Linux machine. Several runs may ask at once: the first does the work, the others wait.
set -e
mkdir -p /tmp/fg
exec 8> /tmp/fg/pw.lock
flock 8
[ -d node_modules/playwright-core ] || npm install --no-fund --no-audit
if [ ! -f /tmp/fg/pw.ok ]; then
  PLAYWRIGHT_BROWSERS_PATH=/tmp/fg/pw npx -y playwright-core@$(node -p "require('./node_modules/playwright-core/package.json').version") install --with-deps chromium > /tmp/fg/pw.log 2>&1 || (tail -20 /tmp/fg/pw.log; exit 1)
  touch /tmp/fg/pw.ok
fi
echo "setup ok"
