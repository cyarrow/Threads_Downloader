#!/usr/bin/env bash
# Starts the release build on a running emulator the way a user would and fails if it
# doesn't come up: a crash at launch (build 48) passes every other test, since the
# browser tests run the web build.
#   app/ci/smoke.sh path/to/app.apk [output dir]
set -uo pipefail
APK=$1
OUT=${2:-smoke-out}
PKG=com.cyarrow.threadsdownloader
mkdir -p "$OUT"

# An adb call can hang for good when the app or the emulator is stuck.
adb() { timeout -k 5 "${LIMIT:-30}" "$(type -P adb)" "$@"; }

finish() {
  adb logcat -d > "$OUT/logcat.txt" 2>/dev/null
  adb exec-out screencap -p > "$OUT/screen.png" 2>/dev/null
  adb shell dumpsys activity activities > "$OUT/activities.txt" 2>/dev/null
}
fail() {
  finish
  echo "::error::Smoke test: $1"
  adb logcat -d -b crash | tail -60
  grep -E "ReactNative|AndroidRuntime|ActivityManager|ANR|DEBUG|threadsdownloader" "$OUT/logcat.txt" | tail -80 | cut -c1-240
  exit 1
}
# A busy emulator reports its own launcher as not responding, in a dialog over our app.
close_dialog() {
  local b
  b=$(grep -o 'text="Close app"[^>]*bounds="[^"]*"' "$OUT/ui.xml" | head -1 | grep -o '\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]' | tr -c '0-9\n' ' ')
  echo "  closing a system dialog about another app"
  # shellcheck disable=SC2086
  set -- $b
  [ $# -eq 4 ] && adb shell input tap $(( ($1 + $3) / 2 )) $(( ($2 + $4) / 2 ))
}
# Waits up to $2 seconds for the text $1 to be on screen; the app must stay alive.
wait_for() {
  local end=$(( SECONDS + $2 )) seen=
  while [ "$SECONDS" -lt "$end" ]; do
    sleep 3
    if adb shell pidof "$PKG" > /dev/null; then seen=1
    elif [ -n "$seen" ]; then fail "the app closed (waiting for $1)"
    else continue; fi
    adb exec-out uiautomator dump /dev/tty 2>/dev/null > "$OUT/ui.xml"
    grep -q 'error-screen\|畫面出了問題\|打不開收藏' "$OUT/ui.xml" && fail "the app shows its error screen"
    if grep -q "isn't responding\|isn&apos;t responding\|keeps stopping" "$OUT/ui.xml"; then
      grep -q 'text="Threads 收藏 [^"]*\(responding\|stopping\)' "$OUT/ui.xml" && fail "Android says the app is not responding"
      close_dialog
      continue
    fi
    grep -q "$1" "$OUT/ui.xml" && { echo "  \"$1\" is on screen"; return 0; }
  done
  fail "\"$1\" never appeared"
}

adb shell getprop ro.product.cpu.abilist
LIMIT=180 adb install -r "$APK" || fail "the APK does not install"
adb logcat -c

echo "First launch"
adb shell am start -n "$PKG/.MainActivity"
wait_for "還沒有收藏" 120

echo "Second launch, with the database already there"
adb shell am force-stop "$PKG"
adb shell am start -n "$PKG/.MainActivity"
wait_for "還沒有收藏" 90

echo "A link shared from another app"
adb shell am start -a android.intent.action.SEND -t text/plain \
  --es android.intent.extra.TEXT "https://www.threads.com/@threads/post/SMOKETEST1" -n "$PKG/.MainActivity"
wait_for "未分類" 60

adb logcat -d -b crash | grep -q "Process: $PKG" && fail "a crash was logged"
finish
echo "Smoke test passed."
