# 手機實機等級測試

在 GitHub 的雲端執行器上，用「真的」Safari 引擎與「真的」Android Chrome 測 SIIOS。工作流程是 `.github/workflows/device-test.yml`，只在 `ci/device-test` 分支被推送時執行。

| 平台 | 在哪裡跑 | 怎麼控制 | 點擊方式 |
|---|---|---|---|
| `mac-webkit` | macOS 上的 Playwright WebKit（Safari 的引擎），iPhone 15 Pro 規格 | Playwright | `page.touchscreen.tap`（真實觸控事件） |
| `ios-sim` | iOS 模擬器裡的 **Mobile Safari**（iOS 18 的 iPhone 16、iOS 26 的 iPhone 17） | Appium XCUITest，WebDriver | `nativeWebTap`（模擬器的原生觸控） |
| `android` | Android 14 模擬器（Pixel 7）裡的 **Chrome** | Playwright `_android`（adb） | `page.touchscreen.tap`（CDP 觸控） |

## 測試內容（`run-suite.sh <suite>`）

- `sweep-<ios|android>-<light|dark|auto>-<第幾份>of<共幾份>`：全專案掃描（`sweep.mjs`）。對每個路由找出所有可點元素，滾到畫面中、檢查有沒有被蓋住，用觸控點下去，看有沒有反應、有沒有噴錯；點出彈窗會再點一層。`ios`／`android` 是 App 的「桌面外觀」。
- `tests`：外觀切換（`test-appearance.mjs`）、聊天（`test-chat.mjs`）、主畫面（`test-home.mjs`，iOS／Android 兩種外觀）、各種 iPhone 規格的版面（`ios-layout.mjs`，只有 mac-webkit）。
- `ios-system`（只有 ios-sim）：用 `xcrun simctl ui` 切換 **iOS 系統**的淺色／深色，看「跟隨系統」有沒有跟著動；旋轉橫向；Mobile Safari 的功能支援（service worker、WebGL2、backdrop-filter…）。

範圍由 `profile.env` 決定（`smoke` 只掃幾頁；放大成全專案要改這個檔）。

## 結果在哪裡

公開倉庫的 artifact 要登入才能下載，所以最後一個 job（`collect`）會把所有結果推到 `ci-results` 分支：每個 job 一個資料夾，裡面有 `summary.txt`、各測試的 log、截圖（`shots/`、`sweep/*/*.jpg`）。

## 本機重跑

```bash
cd tests/device && npm install && npx playwright install webkit
ENGINE=webkit bash run-suite.sh sweep-ios-light-0of1     # 在 Windows 的 Git Bash 要加 MSYS_NO_PATHCONV=1
```

`android` 需要先有一台開著的模擬器（`adb devices` 看得到），`ios-sim` 需要 macOS＋Xcode＋Appium（步驟見工作流程檔）。

## 限制

- 模擬器不是實體 iPhone／Android：沒有真的 GPU、靜音開關、系統檔案選擇器、主畫面 App（standalone）的安全區域。
- 雲端執行器沒有實體鍵盤／軟鍵盤的行為。
- iOS 模擬器的 WebGL 是軟體繪圖，3D 的效能數字不代表真機。
