#!/usr/bin/env bash
# Runs on the macOS runner. Tests FactoryKit and builds apps for the simulator, unsigned.
# Inputs (env): APPS (space separated), KIT (true/false), TEMPLATE (true/false).
set -euo pipefail

command -v xcodegen >/dev/null || brew install xcodegen
xcodebuild -version

derived="${RUNNER_TEMP:-/tmp}/DerivedData"

if [ "${KIT:-false}" = true ]; then
  echo "::group::FactoryKit tests"
  simulator="$(xcrun simctl list devices available -j | python3 -c '
import json, re, sys
best = None
for runtime, devices in json.load(sys.stdin)["devices"].items():
    match = re.search(r"iOS-(\d+)-(\d+)", runtime)
    if not match:
        continue
    version = (int(match.group(1)), int(match.group(2)))
    for device in devices:
        if device["name"].startswith("iPhone") and (best is None or version > best[0]):
            best = (version, device["udid"])
print(best[1] if best else "")
')"
  if [ -z "$simulator" ]; then
    echo "No iPhone simulator available on this runner" >&2
    exit 1
  fi
  (
    cd Packages/FactoryKit
    xcodebuild test -scheme FactoryKit-Package -destination "id=$simulator" \
      -derivedDataPath "$derived" -quiet
  )
  echo "::endgroup::"
fi

apps="${APPS:-}"
if [ "${TEMPLATE:-false}" = true ]; then
  node scripts/new-app.mjs TemplateCheck
  apps="$apps TemplateCheck"
fi

for app in $apps; do
  echo "::group::Build $app"
  (
    cd "apps/$app"
    xcodegen generate
    xcodebuild build -project "$app.xcodeproj" -scheme "$app" \
      -destination 'generic/platform=iOS Simulator' \
      -derivedDataPath "$derived" \
      CODE_SIGNING_ALLOWED=NO ARCHS=arm64 -quiet
  )
  echo "::endgroup::"
done

echo "All good."
