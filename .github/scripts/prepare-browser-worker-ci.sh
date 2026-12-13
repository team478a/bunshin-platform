#!/usr/bin/env bash
set -euo pipefail

pnpm --filter @bunshin/browser-worker exec playwright install chromium --with-deps
# Permit user namespaces only for the installed headless shell on this CI runner.
# Chromium's sandbox remains enabled.
# https://chromium.googlesource.com/chromium/src/+/main/docs/security/apparmor-userns-restrictions.md
chromium_path=$(pnpm --silent --filter @bunshin/browser-worker exec node --input-type=module -e "import { chromium } from 'playwright'; console.log(chromium.executablePath())")
chromium_dir=$(basename "$(dirname "$(dirname "$chromium_path")")")
revision=${chromium_dir#chromium-}
shell_dir="$HOME/.cache/ms-playwright/chromium_headless_shell-$revision"
shell_path="$shell_dir/chrome-headless-shell-linux64/chrome-headless-shell"
test -x "$shell_path"
sudo chown -R root:root "$shell_dir"
sudo chmod -R go-w "$shell_dir"
printf 'abi <abi/4.0>,\ninclude <tunables/global>\nprofile bunshin-playwright "%s" flags=(unconfined) {\n  userns,\n}\n' "$shell_path" | sudo tee /etc/apparmor.d/bunshin-playwright >/dev/null
sudo apparmor_parser -r /etc/apparmor.d/bunshin-playwright
pnpm --filter @bunshin/browser-worker exec node --input-type=module -e "import { chromium } from 'playwright'; const browser = await chromium.launch({ chromiumSandbox: true }); await browser.close();"
