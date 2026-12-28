#!/usr/bin/env bash
# 在模擬器上確認要發出去的那個 APK 裝得起來、開得起來：bash tests/app/check-release.sh <apk> <store|web>
set -euo pipefail
pkg=io.github.siixii00.siios

adb uninstall "$pkg"   # 剛才測試用的除錯版簽章不同
adb install "$1"
adb shell am start -W -n "$pkg/.MainActivity"
sleep 40
adb shell pidof "$pkg"
mkdir -p out
adb exec-out screencap -p > "out/android-$2-5-release.png"
adb install -r "$1"    # 同一把金鑰可以直接蓋上去
