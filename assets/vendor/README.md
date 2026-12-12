# 自架的第三方檔案

這些檔案原本是執行時從別人的網站（CDN）載入的，現在放在 repo 裡，隨 App 一起存進離線快取，使用時不會再連到那些網站。授權文字都在 [licenses/](licenses/)。

| 項目 | 版本／來源 | 授權 | 放在哪裡 |
|---|---|---|---|
| Inter、Be Vietnam Pro、Space Grotesk、Overpass Mono、JetBrains Mono | Google Fonts（2026-12-12 下載，Google 提供的每個子集都留，和以前載入的一樣；中文由系統字型負責） | SIL Open Font License 1.1（各自的版權人見 `licenses/*-OFL.txt`） | `fonts/`，`css/fonts.css` 引用 |
| Material Symbols Outlined（圖示字型，變動字型 wght 100–700、FILL 0–1） | Google Fonts（2026-12-12 下載） | Apache License 2.0 | `fonts/material-symbols-outlined.woff2` |
| Font Awesome Free 6.5.1 | npm `@fortawesome/fontawesome-free@6.5.1`（只放 CSS 與 woff2 字型） | 圖示 CC BY 4.0、字型 SIL OFL 1.1、程式碼 MIT | `fontawesome/` |
| idb 8.0.4（IndexedDB 的小包裝） | jsDelivr 打包好的單一檔案（`/npm/idb@8/+esm`） | ISC | `js/vendor/idb.js` |

另外，樣式用的 Tailwind CSS 3.4.17 不放在這裡：它是建置工具，產生的 `css/tailwind.css` 是我們自己的輸出（`npm run build:css`）。

仍從網路載入的外部程式庫只剩 three.js（3D 預覽）與 JSZip（MCP 市集），用到時才從 jsDelivr 下載。
