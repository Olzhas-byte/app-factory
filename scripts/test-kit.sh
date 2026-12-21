#!/usr/bin/env bash
# Runs on a macOS runner. Runs FactoryKit tests on the newest available iPhone simulator.
set -euo pipefail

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

xcodebuild test -scheme FactoryKit-Package -destination "id=$simulator" \
  -derivedDataPath "${RUNNER_TEMP:-/tmp}/DerivedData" -quiet

echo "FactoryKit tests passed."
