#!/usr/bin/env bash
# 產生安卓 App 的固定簽章金鑰：bash scripts/make-signing-key.sh <資料夾>
# 資料夾要放在 repo 外面。兩個 .txt 的內容就是 GitHub Secrets 要貼的值。
# 金鑰弄丟＝之後的版本不能覆蓋安裝舊版；外流＝別人能做出冒充的更新。
set -euo pipefail
export MSYS_NO_PATHCONV=1   # Git Bash 會把 /CN=SIIOS 當成路徑

dir=$1
[ -e "$dir/siios-release.p12" ] && { echo "金鑰已經在了，不覆蓋：$dir" >&2; exit 1; }
mkdir -p "$dir"
cd "$dir"
trap 'rm -f key.pem cert.pem' EXIT

openssl rand -hex 24 | tr -d '\r\n' > ANDROID_KEYSTORE_PASSWORD.txt
KS_PASS=$(cat ANDROID_KEYSTORE_PASSWORD.txt)
export KS_PASS
openssl req -x509 -newkey rsa:4096 -sha256 -days 10950 -noenc -subj '/CN=SIIOS' -keyout key.pem -out cert.pem 2>/dev/null
openssl pkcs12 -export -name siios -inkey key.pem -in cert.pem -out siios-release.p12 -passout env:KS_PASS
openssl base64 -A -in siios-release.p12 > ANDROID_KEYSTORE_BASE64.txt
openssl x509 -in cert.pem -noout -fingerprint -sha256
