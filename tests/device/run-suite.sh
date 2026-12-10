#!/usr/bin/env bash
# 用法：ENGINE=webkit|android|ios-sim bash tests/device/run-suite.sh <suite>
#   suite：tests ｜ sweep-<ios|android>-<light|dark|auto>-<第幾份>of<共幾份>
# 會自己啟動測試用的網站（8091）與假 AI（8093）；結果放在 tests/device/out/<ENGINE>-<suite>/
cd "$(dirname "$0")" || exit 1
suite=${1:?要給 suite}; ENGINE=${ENGINE:-webkit}; export ENGINE
out="$PWD/out/$ENGINE-$suite"; rm -rf "$out"; mkdir -p "$out"; export SP_OUT="$out"
. ./profile.env

P1=; P2=   # 已經有人開著伺服器（例如同時跑好幾份掃描）就直接用
curl -sf http://localhost:8091/siios/index.html > /dev/null || { node serve.mjs > "$out/serve.log" 2>&1 & P1=$!; }
curl -sf http://localhost:8093/v1/models > /dev/null || { node mock-ai.mjs 8093 > "$out/mock-ai.log" 2>&1 & P2=$!; }
trap 'kill $P1 $P2 2>/dev/null' EXIT
for _ in $(seq 1 30); do curl -sf http://localhost:8091/siios/index.html > /dev/null && break; sleep 1; done
if [ "$ENGINE" = android ]; then adb reverse tcp:8091 tcp:8091; adb reverse tcp:8093 tcp:8093; fi

# 每個測試最多跑 $1 秒（macOS 沒有 timeout 指令，用 perl 的 alarm）
run() { secs=$1; name=$2; shift 2; echo "### $name"; perl -e 'alarm shift; exec @ARGV' "$secs" "$@" > "$out/$name.log" 2>&1; code=$?
  echo "$name exit=$code PASS=$(grep -c '^PASS' "$out/$name.log") FAIL=$(grep -c '^FAIL' "$out/$name.log")" | tee -a "$out/summary.txt"; grep '^FAIL' "$out/$name.log" | cut -c1-240 | tee -a "$out/summary.txt"; }

case "$suite" in
  tests)
    run 1500 test-appearance node --no-warnings test-appearance.mjs
    run 1200 test-chat node --no-warnings test-chat.mjs
    run 900 test-home-ios env UI=ios node --no-warnings test-home.mjs
    run 900 test-home-android env UI=android node --no-warnings test-home.mjs
    [ "$ENGINE" = webkit ] && run 1500 ios-layout env ONLY='iPhone 15 Pro' node --no-warnings ios-layout.mjs
    ;;
  ios-system)
    run 900 ios-system node --no-warnings ios-system.mjs
    ;;
  android-system)
    run 900 android-system node --no-warnings android-system.mjs
    ;;
  switcher)
    run 900 switcher-touch node --no-warnings switcher-touch.mjs
    ;;
  sweep-*)
    IFS=- read -r _ ui mode part <<EOF
$suite
EOF
    i=${part%of*}; n=${part#*of}
    run "$SWEEP_TIMEOUT" "$suite" env UI="$ui" MODE="$mode" PART="$i/$n" TAG="$ui-$mode-p$i" DISCOVER="$SWEEP_DISCOVER" ONLY="$SWEEP_ONLY" SKIP=appearance MAXCLICK="$SWEEP_MAXCLICK" BUDGET="$SWEEP_BUDGET" node --no-warnings sweep.mjs
    grep -h '===== 完成' "$out/$suite.log" | tee -a "$out/summary.txt"
    ;;
  *) echo "不認得的 suite：$suite"; exit 2 ;;
esac
[ -s "$out/summary.txt" ] || { echo "沒有任何結果"; exit 1; }
exit 0
