# 使用條款、隱私權政策與免責聲明（獨立網站）

這些文件不放在 SIIOS（App）裡，而是放在 Cloudflare Pages 的獨立網站：<https://siios-disclaimer.pages.dev/>（繁體中文）與 <https://siios-disclaimer.pages.dev/legal-sc.html>（简体中文）。App 的「設定」只是打開這個網址。

- `text-tc.mjs`、`text-sc.mjs`：文字（繁體、簡體各自撰寫；節數、段落與清單的數量要一致，`tests/unit/legal-pages.test.mjs` 會檢查）。
- `public/`：產生出來的網頁（不要手改）。改了文字後執行 `node scripts/build-legal-pages.mjs`。
- 部署（要手動，推 main 不會自動更新）：在 `mcp-worker` 資料夾執行
  `./node_modules/.bin/wrangler pages deploy ../legal-site/public --project-name siios-disclaimer --branch main --commit-dirty=true`
- 根目錄的 `privacy.html`、`terms.html`、`disclaimer.html`（GitHub Pages）只是轉到這個網站的小頁，舊連結才不會失效。
