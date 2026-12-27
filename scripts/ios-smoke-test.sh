#!/usr/bin/env bash
set -euo pipefail

APP_PATH="${1:-build/ios/Build/Products/Debug-iphonesimulator/App.app}"
BUNDLE_ID="app.tosho.ios"
SHOT="build/ios-smoke.png"
LOG="build/ios-smoke.log"

if [ ! -d "$APP_PATH" ]; then
  echo "App not found: $APP_PATH"
  exit 1
fi

mkdir -p build

UDID="$(xcrun simctl list devices available \
  | grep -E '[[:space:]]iPhone' \
  | head -n 1 \
  | grep -Eo '[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}')"
if [ -z "$UDID" ]; then
  echo "No iPhone simulator is available."
  xcrun simctl list devices available
  exit 1
fi
echo "Simulator: $UDID"

xcrun simctl boot "$UDID" 2>/dev/null || true
xcrun simctl bootstatus "$UDID" -b

xcrun simctl install "$UDID" "$APP_PATH"
xcrun simctl launch "$UDID" "$BUNDLE_ID" | tee "$LOG"

sleep 15

PROCESSES="$(xcrun simctl spawn "$UDID" launchctl list || true)"
case "$PROCESSES" in
  *"$BUNDLE_ID"*)
    echo "App is running."
    ;;
  *)
    echo "App is not running after start. Last processes:"
    printf '%s\n' "$PROCESSES" | tail -n 20 || true
    exit 1
    ;;
esac

xcrun simctl io "$UDID" screenshot "$SHOT"
xcrun simctl terminate "$UDID" "$BUNDLE_ID" || true
echo "Screenshot saved: $SHOT"
