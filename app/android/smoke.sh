#!/usr/bin/env bash
# 가짜 휴대폰(에뮬레이터)에 깔고 켜서 게임이 떴는지 본다. 쓰는 법: smoke.sh <apk> <화면을 둘 폴더>
set -euo pipefail
APK=$1 OUT=$2
APP=kr.nogada.game
BIN="$ANDROID_HOME/cmdline-tools/latest/bin"
IMAGE='system-images;android-34;google_apis;x86_64'
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
# 두 도구가 서로 다른 곳을 볼 때가 있어 자리를 정해 준다
export ANDROID_AVD_HOME="$HOME/.android/avd"
mkdir -p "$OUT" "$ANDROID_AVD_HOME"
(yes || true) | "$BIN/sdkmanager" platform-tools emulator "$IMAGE" >/dev/null
echo no | "$BIN/avdmanager" create avd -n smoke -k "$IMAGE" -d pixel_6 --force
emulator -avd smoke -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect >"$OUT/emulator.log" 2>&1 &
trap 'tail -20 "$OUT/emulator.log"; timeout 20 adb logcat -d >"$OUT/logcat.txt" || true; timeout 20 adb emu kill || true' EXIT
timeout 120 adb wait-for-device
timeout 300 bash -c 'until [ "$(adb shell getprop sys.boot_completed | tr -d "\r")" = 1 ]; do sleep 3; done'
sleep 10
adb install "$APK"
open() { adb shell am start -W -n "$APP/.GameActivity"; sleep 20; }
shot() {
  adb exec-out screencap -p >"$OUT/$1.png"
  echo "화면 $1: $(convert "$OUT/$1.png" -resize 360x -quality 45 jpg:- | base64 -w0)"
}
why() {
  adb logcat -d -b main,system,crash | grep -E "nogada|FATAL|Fatal signal|has died|lowmemorykiller" | tail -60 | cut -c1-260
}
# 앱이 살아 있는지. 막 켠 가짜 휴대폰은 구글 서비스가 스스로 갱신하며 죽고, 그 글꼴을 쓰던 앱을 안드로이드가 함께 닫는다.
# 기록에 그 까닭이 적혀 있을 때만 한 번 다시 연다. 다른 까닭으로 죽었으면 실패다
alive() {
  adb shell pidof "$APP" && return
  adb logcat -d | grep "Killing [0-9]*:$APP/.*depends on provider com.google.android.gms/" >/dev/null || { why; exit 1; }
  echo '구글 서비스가 갱신되며 함께 닫혀 다시 엽니다'
  adb logcat -c
  open
  shot "$1-again"
  adb shell pidof "$APP" || { why; exit 1; }
}
open
shot first
# 게임이 화면을 다 그리면 글이 화면 읽기 목록에 잡힌다
for _ in 1 2 3; do
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null || true
  adb shell grep -q 물빛나루 /sdcard/ui.xml && break
  sleep 5
done
adb pull /sdcard/ui.xml "$OUT/ui.xml" >/dev/null
alive first
if adb logcat -d | grep -E "FATAL EXCEPTION|CONSOLE.*(Uncaught|Error)"; then exit 1; fi
# 껐다 켜도, 덮어 설치하고 켜도 열리는지
adb shell am force-stop "$APP"
open
shot reopen
alive reopen
adb install -r "$APK"
# 설치하자마자 열면 휴대폰이 옛 앱을 정리하면서 같이 닫는다
sleep 10
open
shot update
alive update
grep -q '물빛나루' "$OUT/ui.xml"
