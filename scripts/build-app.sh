#!/usr/bin/env bash
# Runs on a macOS runner. Generates the Xcode project of one app and builds it
# for the simulator, unsigned. Usage: build-app.sh <app directory>
set -euo pipefail

app_dir="${1:-.}"
cd "$app_dir"

name="$(sed -n 's/^name: *//p' app.yaml | head -1)"
if [ -z "$name" ]; then
  echo "app.yaml has no name" >&2
  exit 1
fi

# An app may fetch what it cannot keep in its repository (prebuilt frameworks and the like).
if [ -f scripts/prepare.sh ]; then
  bash scripts/prepare.sh simulator
fi

command -v xcodegen >/dev/null || brew install xcodegen
xcodebuild -version
xcodegen generate
xcodebuild build -project "$name.xcodeproj" -scheme "$name" \
  -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath "${RUNNER_TEMP:-/tmp}/DerivedData" \
  CODE_SIGNING_ALLOWED=NO ARCHS=arm64 -quiet

echo "Built $name."
