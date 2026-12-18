# 自架的第三方檔案

這些檔案原本是執行時從別人的網站（CDN）載入的，現在放在 repo 裡，隨 App 一起存進離線快取，使用時不會再連到那些網站。授權文字都在 [licenses/](licenses/)。

| 項目 | 版本／來源 | 授權 | 放在哪裡 |
|---|---|---|---|
| Inter、Be Vietnam Pro、Space Grotesk、Overpass Mono、JetBrains Mono | Google Fonts（2026-12-12 下載，Google 提供的每個子集都留，和以前載入的一樣；中文由系統字型負責） | SIL Open Font License 1.1（各自的版權人見 `licenses/*-OFL.txt`） | `fonts/`，`css/fonts.css` 引用 |
| Material Symbols Outlined（圖示字型，變動字型 wght 100–700、FILL 0–1） | Google Fonts（2026-12-12 下載） | Apache License 2.0 | `fonts/material-symbols-outlined.woff2` |
| Font Awesome Free 6.5.1 | npm `@fortawesome/fontawesome-free@6.5.1`（只放 CSS 與 woff2 字型） | 圖示 CC BY 4.0、字型 SIL OFL 1.1、程式碼 MIT | `fontawesome/` |
| idb 8.0.4（IndexedDB 的小包裝） | jsDelivr 打包好的單一檔案（`/npm/idb@8/+esm`） | ISC | `js/vendor/idb.js` |
| three.js 0.160.0（3D 預覽） | npm `three@0.160.0` 的 `build/three.module.min.js`（原檔、沒改；封包雜湊與 npm 登錄庫一致，2026-12-18 下載） | MIT | `js/vendor/three.module.min.js`，授權 `licenses/three.js-MIT-LICENSE.txt` |
| JSZip 3.10.2（MCP 市集打包下載） | npm `jszip@3.10.2` 的 `dist/jszip.min.js`（原檔、沒改；封包雜湊與 npm 登錄庫一致，2026-12-18 下載；它是傳統 script，載入後在 `window.JSZip`） | MIT 或 GPLv3（擇一） | `js/vendor/jszip.min.js`，授權 `licenses/JSZip-LICENSE.markdown` |

另外，樣式用的 Tailwind CSS 3.4.17 不放在這裡：它是建置工具，產生的 `css/tailwind.css` 是我們自己的輸出（`npm run build:css`）。

App 本身不再從任何外部網站載入程式碼：three.js 與 JSZip 也自架了，隨 App 存進離線快取（`js/` 底下的檔案都在 `sw.js` 的離線快取清單，由 `node scripts/update-sw-assets.mjs` 產生）。要升級版本時，從 npm 重新下載同名檔案取代，並更新這個表與 `js/core/legal-text.js` 致謝頁的版本。
