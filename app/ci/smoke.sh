#!/usr/bin/env bash
# Starts the release APK on a running emulator the way a user would and fails if it
# doesn't come up: a crash at launch (build 48) passes every other test, since the
# browser tests run the web build.
#   app/ci/smoke.sh path/to/app.apk [output dir]
set -uo pipefail
APK=$1
OUT=${2:-smoke-out}
PKG=com.cyarrow.threadsdownloader
mkdir -p "$OUT"

finish() {
  adb logcat -d > "$OUT/logcat.txt" 2>/dev/null
  adb exec-out screencap -p > "$OUT/screen.png" 2>/dev/null
}
fail() {
  finish
  echo "::error::Smoke test: $1"
  adb logcat -d -b crash | tail -60
  grep -E "ReactNativeJS|AndroidRuntime" "$OUT/logcat.txt" | tail -40
  exit 1
}
# Waits up to $2 seconds for the text $1 to be on screen; the app must stay alive.
wait_for() {
  for _ in $(seq 1 "$(( $2 / 3 ))"); do
    sleep 3
    adb shell pidof "$PKG" > /dev/null || fail "the app is not running (waiting for $1)"
    adb exec-out uiautomator dump /dev/tty 2>/dev/null > "$OUT/ui.xml"
    grep -q 'error-screen\|畫面出了問題\|打不開收藏' "$OUT/ui.xml" && fail "the app shows its error screen"
    grep -q "$1" "$OUT/ui.xml" && return 0
  done
  fail "\"$1\" never appeared"
}

adb shell getprop ro.product.cpu.abilist
adb install -r "$APK" || fail "the APK does not install"
adb logcat -c

echo "First launch"
adb shell am start -W -n "$PKG/.MainActivity"
wait_for "還沒有收藏" 120

echo "Second launch, with the database already there"
adb shell am force-stop "$PKG"
adb shell am start -W -n "$PKG/.MainActivity"
wait_for "還沒有收藏" 90

echo "A link shared from another app"
adb shell am start -W -a android.intent.action.SEND -t text/plain \
  --es android.intent.extra.TEXT "https://www.threads.com/@threads/post/SMOKETEST1" -n "$PKG/.MainActivity"
wait_for "未分類" 60

adb logcat -d -b crash | grep -q "Process: $PKG" && fail "a crash was logged"
finish
echo "Smoke test passed."
