#!/bin/sh
# Builds the Mac DMG and checks what a user's Mac will check, as Lyssna's script
# does: the app and the lid bridge are inside and signed, the app may use the
# camera under hardened runtime, and Gatekeeper accepts it.
# Without a Developer ID certificate the signature is ad hoc, and Gatekeeper
# rejects the app on other Macs.
set -e
SCRIPT_DIR=$(CDPATH= cd "$(dirname "$0")" && pwd -P)
SCRIPT_PATH="$SCRIPT_DIR/$(basename "$0")"
cd "$SCRIPT_DIR/.."

case "${1-}" in
  '') [ "$#" -eq 0 ] || { echo 'Unexpected argument.' >&2; exit 2; }; MODE=release ;;
  --ad-hoc)
    [ "$#" -eq 1 ] || { echo 'Unexpected argument.' >&2; exit 2; }
    if [ "${CARGO_TARGET_DIR+x}" ]; then
      echo 'A custom CARGO_TARGET_DIR is not supported for this release build.' >&2
      exit 1
    fi
    # Keep only build inputs that do not select a signing identity or secrets.
    # This is not a filesystem or network sandbox.
    set -- /bin/sh "$SCRIPT_PATH" --ad-hoc-clean
    [ "${SDKROOT+x}" ] && set -- "SDKROOT=$SDKROOT" "$@"
    [ "${RUSTFLAGS+x}" ] && set -- "RUSTFLAGS=$RUSTFLAGS" "$@"
    [ "${CARGO_BUILD_JOBS+x}" ] && set -- "CARGO_BUILD_JOBS=$CARGO_BUILD_JOBS" "$@"
    [ "${CARGO_HOME+x}" ] && set -- "CARGO_HOME=$CARGO_HOME" "$@"
    [ "${RUSTUP_HOME+x}" ] && set -- "RUSTUP_HOME=$RUSTUP_HOME" "$@"
    [ "${DEVELOPER_DIR+x}" ] && set -- "DEVELOPER_DIR=$DEVELOPER_DIR" "$@"
    [ "${PLAYWRIGHT_BROWSERS_PATH+x}" ] && set -- "PLAYWRIGHT_BROWSERS_PATH=$PLAYWRIGHT_BROWSERS_PATH" "$@"
    exec /usr/bin/env -i "PATH=$PATH" "HOME=$HOME" "TMPDIR=${TMPDIR:-/tmp}" \
      "APPLE_SIGNING_IDENTITY=-" "CARGO_NET_OFFLINE=true" "LIDSCAPE_ADHOC_CLEAN=1" "$@"
    ;;
  --ad-hoc-clean)
    [ "$#" -eq 1 ] && [ "${LIDSCAPE_ADHOC_CLEAN-}" = 1 ] && [ "${APPLE_SIGNING_IDENTITY-}" = '-' ] && \
      [ "${CARGO_NET_OFFLINE-}" = true ] || { echo 'Use --ad-hoc.' >&2; exit 2; }
    # Guard the internal entry point against inherited signing credentials.
    if [ "${APPLE_API_KEY+x}" ] || [ "${APPLE_API_ISSUER+x}" ] || [ "${APPLE_API_KEY_PATH+x}" ] || \
       [ "${APPLE_ID+x}" ] || [ "${APPLE_PASSWORD+x}" ] || [ "${APPLE_TEAM_ID+x}" ] || \
       [ "${APPLE_CERTIFICATE+x}" ] || [ "${APPLE_CERTIFICATE_PASSWORD+x}" ] || \
       [ "${APPLE_PROVIDER_SHORT_NAME+x}" ] || [ "${APPLE_DEVELOPMENT_TEAM+x}" ] || \
       [ "${API_PRIVATE_KEYS_DIR+x}" ] || [ "${TAURI_SIGNING_PRIVATE_KEY+x}" ] || \
       [ "${TAURI_SIGNING_PRIVATE_KEY_PASSWORD+x}" ] || [ "${TAURI_SIGNING_RPM_KEY+x}" ] || \
       [ "${TAURI_SIGNING_RPM_KEY_PASSPHRASE+x}" ] || [ "${KEYCHAIN_PASSWORD+x}" ] || \
       [ "${LIDSCAPE_NOTARIZE_WALLPAPER+x}" ]; then
      echo 'Use --ad-hoc with a clean environment.' >&2
      exit 2
    fi
    MODE=adhoc
    ;;
  *) echo 'Usage: build-dmg.sh [--ad-hoc]' >&2; exit 2 ;;
esac

# Tauri clears its DMG output directory. A private Cargo target keeps existing
# candidates safe if the build fails. Staging still uses the shared worktree.
if [ "${CARGO_TARGET_DIR+x}" ]; then
  echo 'A custom CARGO_TARGET_DIR is not supported for this release build.' >&2
  exit 1
fi
BUILD_ROOT=$(mktemp -d "${TMPDIR:-/tmp}/lidscape-release.XXXXXXXX")
BUILD_ROOT=$(cd "$BUILD_ROOT" && pwd -P)
export CARGO_TARGET_DIR="$BUILD_ROOT/target"
MP=
WALLPAPER_CHECK=
PUBLISH_DIR=
MOUNT_MAY_EXIST=0
cleanup() {
  if [ "$MOUNT_MAY_EXIST" = 1 ] && hdiutil detach -quiet "$MP"; then MOUNT_MAY_EXIST=0; fi
  if [ "$MOUNT_MAY_EXIST" = 0 ] && [ -n "$MP" ]; then rmdir "$MP" 2>/dev/null || true; fi
  if [ -n "$WALLPAPER_CHECK" ]; then rm -rf "$WALLPAPER_CHECK"; fi
  if [ -n "$PUBLISH_DIR" ]; then rm -rf "$PUBLISH_DIR"; fi
  if [ "$MOUNT_MAY_EXIST" = 1 ]; then
    printf 'Could not detach %s. The build remains at %s.\n' "$MP" "$BUILD_ROOT" >&2
  else
    rm -rf "$BUILD_ROOT"
  fi
}
trap cleanup EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM

# Nothing secret is in the repo:
# - the Developer ID certificate lives in the login keychain,
# - the App Store Connect API key is ~/.private_keys/AuthKey_<KEY_ID>.p8,
# - Key ID and Issuer ID come from ~/.config/lidscape/notarize.env, or Lyssna's
#   file with the same team key (APPLE_API_KEY=..., APPLE_API_ISSUER=...).
TEAM_ID=VDE8E369XE
NOTARIZE=
unset LIDSCAPE_NOTARIZE_WALLPAPER
IDENTITY=
if [ "$MODE" = adhoc ]; then
  echo 'Ad hoc test build. It is not notarized and is not for distribution.'
else
  IDENTITY=$(security find-identity -v -p codesigning | grep "Developer ID Application: .*($TEAM_ID)" | head -1 | sed -E 's/.*"(.+)"/\1/')
  ENV_FILE="$HOME/.config/lidscape/notarize.env"
  [ -f "$ENV_FILE" ] || ENV_FILE="$HOME/.config/lyssna/notarize.env"
  if [ -n "$IDENTITY" ]; then
    export APPLE_SIGNING_IDENTITY="$IDENTITY"
    echo "Signerar med: $IDENTITY"
    if [ -f "$ENV_FILE" ]; then
      . "$ENV_FILE"
      export APPLE_API_KEY APPLE_API_ISSUER
      export APPLE_API_KEY_PATH="$HOME/.private_keys/AuthKey_$APPLE_API_KEY.p8"
      test -f "$APPLE_API_KEY_PATH" || { echo "FAIL: den privata nyckelfilen saknas"; exit 1; }
      NOTARIZE=1
      export LIDSCAPE_NOTARIZE_WALLPAPER=1
      echo "Notariserar med App Store Connect"
    else
      echo "VARNING: notarize.env saknas, så appen notariseras inte."
    fi
  else
    echo "VARNING: inget Developer ID-certifikat för $TEAM_ID, så signaturen blir ad hoc."
  fi
fi

sh scripts/stage.sh
sh scripts/check-macros.sh
VERSION=$(sed -n 's/.*"version": "\(.*\)".*/\1/p' src-tauri/tauri.conf.json | head -1)
case "$VERSION" in
  ''|*[!A-Za-z0-9.+-]*) echo 'Invalid release version.' >&2; exit 1 ;;
esac
DMG="$CARGO_TARGET_DIR/release/bundle/dmg/Lidscape_${VERSION}_aarch64.dmg"
# A broken proc-macro library from the linker fails the first build; clean and retry once.
if [ "$MODE" = adhoc ]; then
  bunx --no-install tauri build --bundles dmg || { sh scripts/check-macros.sh && bunx --no-install tauri build --bundles dmg; }
else
  bunx tauri build --bundles dmg || { sh scripts/check-macros.sh && bunx tauri build --bundles dmg; }
fi
test -f "$DMG" || { echo "FAIL: $DMG missing"; exit 1; }

if [ -n "$NOTARIZE" ]; then
  # Tauri notarizes the app; the DMG around it gets its own ticket so installs work offline.
  codesign --force --sign "$IDENTITY" --timestamp "$DMG"
  xcrun notarytool submit "$DMG" --key "$APPLE_API_KEY_PATH" --key-id "$APPLE_API_KEY" --issuer "$APPLE_API_ISSUER" --wait
  xcrun stapler staple "$DMG"
fi

MP=$(mktemp -d)
WALLPAPER_CHECK=$(mktemp -d)
# Set this before attach: a signal can arrive after mounting but before the
# command returns. If detach cannot confirm cleanup, preserve the image.
MOUNT_MAY_EXIST=1
hdiutil attach -nobrowse -readonly -mountpoint "$MP" "$DMG" >/dev/null
APP="$MP/Lidscape.app"
for b in lidscape lid-bridge; do
  test -x "$APP/Contents/MacOS/$b" || { echo "FAIL: $b missing"; exit 1; }
  codesign --verify --strict "$APP/Contents/MacOS/$b" || { echo "FAIL: $b is not signed"; exit 1; }
done
python3 scripts/check-macos-target.py "$APP/Contents/Info.plist" "$APP/Contents/MacOS/lid-bridge"
SAVER="$APP/Contents/Resources/LidscapeScreenSaver.saver"
test -f "$SAVER/Contents/Resources/web/saver.js" || { echo "FAIL: screen saver missing"; exit 1; }
codesign --verify --deep --strict "$SAVER" || { echo "FAIL: screen saver signature invalid"; exit 1; }
python3 scripts/check-macos-target.py "$SAVER/Contents/Info.plist" "$SAVER/Contents/MacOS/LidscapeSaver"
SENSOR_APP="$SAVER/Contents/Resources/Lidscape Sensor.app"
python3 scripts/check-macos-target.py "$SENSOR_APP/Contents/Info.plist" "$SENSOR_APP/Contents/MacOS/lid-bridge"
WALLPAPER_ARCHIVE="$APP/Contents/Resources/Lidscape Wallpaper.zip"
test -f "$WALLPAPER_ARCHIVE" || { echo "FAIL: wallpaper archive missing"; exit 1; }
/usr/bin/ditto -x -k "$WALLPAPER_ARCHIVE" "$WALLPAPER_CHECK"
WALLPAPER_APP="$WALLPAPER_CHECK/Lidscape Wallpaper.app"
codesign --verify --deep --strict "$WALLPAPER_APP" || { echo "FAIL: wallpaper signature invalid"; exit 1; }
if [ -n "$IDENTITY" ]; then
  codesign --verify --deep --strict -R '=anchor apple generic and identifier "se.sandstream.lidscape.wallpaper" and certificate leaf[subject.OU] = "VDE8E369XE" and certificate leaf[field.1.2.840.113635.100.6.1.13] exists' "$WALLPAPER_APP" || { echo "FAIL: wallpaper identity invalid"; exit 1; }
fi
codesign -d --entitlements - "$APP/Contents/MacOS/lidscape" 2>&1 | grep -q "com.apple.security.device.camera" \
  || { echo "FAIL: the app lacks the camera entitlement"; exit 1; }
/usr/libexec/PlistBuddy -c "Print :NSCameraUsageDescription" "$APP/Contents/Info.plist" >/dev/null \
  || { echo "FAIL: NSCameraUsageDescription missing"; exit 1; }
codesign --verify --deep --strict "$APP" || { echo "FAIL: invalid signature"; exit 1; }
if [ -n "$NOTARIZE" ]; then
  xcrun stapler validate "$WALLPAPER_APP" >/dev/null || { echo "FAIL: wallpaper app lacks a notarization ticket"; exit 1; }
  spctl -a -vv -t exec "$APP" 2>&1 | grep -q "source=Notarized Developer ID" || { echo "FAIL: Gatekeeper godkänner inte appen"; spctl -a -vv -t exec "$APP"; exit 1; }
  xcrun stapler validate "$APP" >/dev/null || { echo "FAIL: appen saknar notariseringsbiljett"; exit 1; }
  xcrun stapler validate "$DMG" >/dev/null || { echo "FAIL: DMG saknar notariseringsbiljett"; exit 1; }
fi
AUTHORITY=$(codesign -dv "$APP" 2>&1 | grep -E '^Authority=' | head -1)
hdiutil detach -quiet "$MP"
MOUNT_MAY_EXIST=0

# Tauri names the DMG after productName, which stays Lidscape so that the app file
# keeps its name. The release file carries the name people see, Glugg.
# Copy on the destination volume, then publish with an atomic link that fails
# if the name already exists. A failed build never replaces an older candidate.
FINAL_DIR="src-tauri/target/release/bundle/dmg"
mkdir -p "$FINAL_DIR"
PUBLISH_DIR=$(mktemp -d "$FINAL_DIR/.lidscape-candidate.XXXXXXXX")
PUBLISH_FILE="$PUBLISH_DIR/candidate.dmg"
if [ "$MODE" = adhoc ]; then
  FINAL_DMG="$FINAL_DIR/Glugg_${VERSION}_aarch64_adhoc_${PUBLISH_DIR##*.}.dmg"
else
  FINAL_DMG="$FINAL_DIR/Glugg_${VERSION}_aarch64_${PUBLISH_DIR##*.}.dmg"
fi
cp "$DMG" "$PUBLISH_FILE"
cmp -s "$DMG" "$PUBLISH_FILE"
if [ -n "$NOTARIZE" ]; then
  codesign --verify --strict "$PUBLISH_FILE"
  xcrun stapler validate "$PUBLISH_FILE" >/dev/null
fi
python3 - "$PUBLISH_FILE" "$FINAL_DMG" <<'PY'
import os
import sys

os.link(sys.argv[1], sys.argv[2])
PY
echo "OK: $FINAL_DMG ($(du -h "$FINAL_DMG" | cut -f1)), $AUTHORITY"
