#!/usr/bin/env bash
# 產生 Capacitor 原生專案：bash scripts/make-native.sh <android|ios> <store|web>
# 在 GitHub Actions 上執行（需要 Node 22+；Android 要 Java 21，iOS 要 macOS＋Xcode）。
set -euo pipefail
platform=$1
edition=$2
app=build/app

rm -rf "$app"
mkdir -p "$app/assets"
node scripts/build-app.mjs "$edition" "$app/www"
cp assets/icons/icon-1024.png "$app/assets/icon-only.png"
cd "$app"
echo '{ "name": "siios-app", "version": "1.0.0", "private": true }' > package.json
echo '{ "appId": "io.github.siixii00.siios", "appName": "SIIOS", "webDir": "www" }' > capacitor.config.json
# 鍵盤外掛：不裝的話 iOS 打字時整頁往上跑、標題列跑出畫面。Android 本來就正常，不裝
keyboard=''
[ "$platform" = ios ] && keyboard='@capacitor/keyboard@8'
npm install --no-audit --no-fund @capacitor/core@8 @capacitor/cli@8 "@capacitor/$platform@8" @capacitor/filesystem@8 @capacitor/share@8 @capacitor/assets@4 $keyboard
npx cap add "$platform"
npx capacitor-assets generate "--$platform" --iconBackgroundColor '#ffffff' --splashBackgroundColor '#ffffff'
npx cap sync "$platform"

# 麥克風（語音訊息、通話）、大略位置（天氣、傳送位置）
if [ "$platform" = android ]; then
    manifest=android/app/src/main/AndroidManifest.xml
    sed -i 's|<uses-permission android:name="android.permission.INTERNET" />|&\n    <uses-permission android:name="android.permission.RECORD_AUDIO" />\n    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />\n    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />|' "$manifest"
    grep -q RECORD_AUDIO "$manifest"
    # 查手機看真實手機：只放網頁版。上架版不能有這些權限（Google Play 會擋）
    if [ "$edition" = web ]; then
        java=android/app/src/main/java/io/github/siixii00/siios
        test -f "$java/MainActivity.java"
        cp ../../native/android/*.java "$java/"
        perms=''
        for p in PACKAGE_USAGE_STATS READ_CALENDAR READ_MEDIA_IMAGES READ_MEDIA_VISUAL_USER_SELECTED; do
            perms="$perms    <uses-permission android:name=\"android.permission.$p\" />\\n"
        done
        perms="$perms    <uses-permission android:name=\"android.permission.READ_EXTERNAL_STORAGE\" android:maxSdkVersion=\"32\" />\\n"
        queries='    <queries><intent><action android:name="android.intent.action.MAIN" /><category android:name="android.intent.category.LAUNCHER" /></intent></queries>'
        service='        <service android:name=".NotificationReader" android:label="SIIOS" android:exported="false" android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE"><intent-filter><action android:name="android.service.notification.NotificationListenerService" /></intent-filter></service>'
        sed -i "s|</application>|$service\\n    </application>|; s|</manifest>|$perms$queries\\n</manifest>|" "$manifest"
        grep -q NotificationReader "$manifest"
        grep -q PACKAGE_USAGE_STATS "$manifest"
    fi
    # versionCode 要一次比一次大，才能蓋掉舊版安裝
    if [ -n "${VERSION_CODE:-}" ]; then
        sed -i "s/versionCode 1\$/versionCode $VERSION_CODE/" android/app/build.gradle
        grep -q "versionCode $VERSION_CODE\$" android/app/build.gradle
    fi
else
    plist=ios/App/App/Info.plist
    add() { /usr/libexec/PlistBuddy -c "Add :$1 string $2" "$plist"; }
    add NSMicrophoneUsageDescription "錄語音訊息和語音通話時使用麥克風"
    add NSCameraUsageDescription "拍照傳給角色時使用相機"
    add NSPhotoLibraryUsageDescription "選照片當頭像、桌布或傳給角色"
    add NSLocationWhenInUseUsageDescription "天氣和傳送位置時使用大略位置"
fi
