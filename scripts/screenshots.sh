#!/usr/bin/env bash
# Runs on a macOS runner. Builds one app for the simulator and takes store
# screenshots of its demo screens (the app must support `-demo <screen>`).
# Usage: screenshots.sh <app directory> <output directory> "<languages>" "<screens>"
set -euo pipefail

app_dir="$(cd "${1:-.}" && pwd)"
out_dir="${2:-screenshots}"
languages="${3:-en}"
screens="${4:-list}"
mkdir -p "$out_dir"
out_dir="$(cd "$out_dir" && pwd)"
cd "$app_dir"

name="$(sed -n 's/^name: *//p' app.yaml | head -1)"
bundle_id="$(sed -n 's/^bundle_id: *//p' app.yaml | head -1)"
derived="${RUNNER_TEMP:-/tmp}/ShotsDerivedData"

# An app may fetch what it cannot keep in its repository (prebuilt frameworks and the like).
if [ -f scripts/prepare.sh ]; then
  bash scripts/prepare.sh simulator
fi

command -v xcodegen >/dev/null || brew install xcodegen
xcodegen generate

# The largest iPhone gives the 6.9" size App Store Connect asks for.
device="$(xcrun simctl list devices available | grep -E 'iPhone [0-9]+ Pro Max' | tail -1 | sed -E 's/.*\(([0-9A-F-]{36})\).*/\1/')"
if [ -z "$device" ]; then
  echo "No Pro Max simulator found" >&2
  exit 1
fi
xcrun simctl list devices available | grep "$device"

xcodebuild build -project "$name.xcodeproj" -scheme "$name" -configuration Debug \
  -destination "id=$device" -derivedDataPath "$derived" CODE_SIGNING_ALLOWED=NO -quiet

xcrun simctl boot "$device" || true
xcrun simctl bootstatus "$device" -b
xcrun simctl status_bar "$device" override --time "9:41" --batteryState charged --batteryLevel 100 \
  --cellularBars 4 --wifiBars 3 --dataNetwork wifi || true
xcrun simctl install "$device" "$derived/Build/Products/Debug-iphonesimulator/$name.app"

# True while the app still shows its empty white launch screen: a busy runner can need
# much longer than usual, and a white picture must never reach the store.
is_blank() {
  local pixel="${RUNNER_TEMP:-/tmp}/pixel.bmp"
  sips -s format bmp -z 1 1 "$1" --out "$pixel" >/dev/null
  local red
  red="$(tail -c 4 "$pixel" | od -An -tu1 | awk '{print $1}')"
  [ "$red" -gt 235 ]
}

for language in $languages; do
  index=1
  for screen in $screens; do
    xcrun simctl terminate "$device" "$bundle_id" 2>/dev/null || true
    xcrun simctl launch "$device" "$bundle_id" -demo "$screen" -AppleLanguages "($language)" -AppleLocale "$language"
    file="$out_dir/${language}-${index}-${screen}.png"
    waited=6
    sleep 6
    xcrun simctl io "$device" screenshot "$file"
    while is_blank "$file"; do
      if [ "$waited" -ge 60 ]; then
        echo "$language $screen is still blank after ${waited}s" >&2
        exit 1
      fi
      sleep 4
      waited=$((waited + 4))
      xcrun simctl io "$device" screenshot "$file"
    done
    echo "READY $language $screen after ${waited}s"
    index=$((index + 1))
  done
done
ls -la "$out_dir"
