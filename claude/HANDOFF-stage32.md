# 第三十二階段交接（V4.10.0：App 離線優先、檢查更新）

- 基準：main 的 commit `55d30f13d762f1c9f64c98a1c8eafedee4f6f9dd`，tree `11cef21e23ef728e7f8347d6eeae9a6d5c80a016`（上傳 claude/ 資料夾後，main 會多出上傳的 commit，屬正常）
- 新分支：`feat/stage32-offline-app`
- commit 訊息：`feat: V4.10.0 stage 32 app works offline first, check for updates`
- 完成後分支的 tree hash：`4b7eff637f59c751dd84b1b6aca9d903213631db`
- 內容：32 個檔案（6 個新檔，其餘覆蓋），沒有要刪除的檔案。其中有一張 WebP 圖片和一個 PDF，**不要讀出內容再寫回**，只用 blob SHA。

## 做法 A（建議，不用複製檔案）
`claude/files/` 裡的檔案已經在 repo 裡，它們的 blob SHA 和下表相同，直接引用就好。
1. 用 Git Data API「Create a tree」，參數就是 `claude/tree.json` 的完整內容（`base_tree` 是上傳前的 tree，所以結果不會有 `claude/`）。
2. 回傳的 tree SHA 必須等於上面的 tree hash。不同就停止並回報。
3. 「Create a commit」：訊息用上面那一行，tree 用這個 SHA，parent 是目前 main 的最新 commit。
4. 建立新分支指向這個 commit，開 PR 到 main。

## 做法 B（不能用 Git Data API 時）
1. 從最新的 main 建立上面的新分支。
2. 把 `claude/files/` 底下 32 個檔案，依相同路徑放到 repo，並逐一比對下表的 blob SHA。
3. 刪除整個 `claude/` 資料夾。
4. commit（用上面的訊息），確認 tree hash 相同，開 PR 到 main。

兩種做法都等 CI 跑完再回報；超過 20 分鐘還沒結束就先回報。

## 限制
- 不要改 main、不要合併 PR、不要刪任何分支、不要自己修改檔案內容。
- SHA 或 tree hash 有任何不符，立刻停止並回報。

## 檔案與 blob SHA（在 `claude/files/` 底下，路徑相同）
| 檔案 | blob SHA |
|---|---|
| `README.md` | `43b7b4e14de135f1ea69ff8f44558a473f754f5a` |
| `doc/HANDOVER.md` | `7034c87140cecc0a10b9fc11bb0314654c5bc430` |
| `doc/manual/manual.html` | `6fb73502e939351cd0cca5b0f82dac8edbf6be4d` |
| `guide/img/app-update.webp` | `6ebd27ce8d17dcef7586c28edc1584b224066f07` |
| `guide/img/shots.json` | `9d61832299006048942532cd3dd9fd2d73bc2287` |
| `guide/index.html` | `00d686c9421688d3e09ad6d85138a3eb6c47bfff` |
| `guide/manual.json` | `912383aba6f29bb6752c4029bf8f42ea7c19a7d0` |
| `history.md` | `919aa38e33cf48dbdaa5c27f2c88c30515825268` |
| `js/app.js` | `6b6464f94a2145f0e79cc8730d1353bbaacdac75` |
| `js/core.js` | `c28f9d947827e8f1c1e297cd6b34a7e3fea2a7ba` |
| `js/update.js` | `72e446ca8d89599dcbca2f1666590aebbe06eb00` |
| `package-lock.json` | `414c6451fb71d5428371a243835c10b69f42d52f` |
| `package.json` | `0b523d4c7092041a972c1b4ab2cc0e96c6e2dd9f` |
| `public/guide/pdf-workspace-manual.pdf` | `e324441758b515459662b1fdbd9fc4d5b97b32f3` |
| `public/sw.js` | `77e0ba1f891afbd540f3cd152d79000940b715ca` |
| `scripts/check-bundle.mjs` | `07dae7811770622d8bf3ec4df5488d07af007201` |
| `scripts/manual/images.mjs` | `a24f3744689d3d745d231faf9a1580b4c47d9b9e` |
| `scripts/manual/studio.mjs` | `ec54923b4080ef47e42d5f1e9c527519f1e88fba` |
| `scripts/site-files.mjs` | `7a9311f694e3a99b8ea851f119145007c33e0a7b` |
| `src/main.js` | `ac57d17d6459b45193547fc4f88ce9e67aa91169` |
| `src/start-over.js` | `cb27e60853c1ce24edf9acba587ee9dba19b7327` |
| `src/styles.css` | `a64a22da7b65d5da7e1dc9e872adf08608a5382a` |
| `src/test-plan.js` | `62273251848bcd14999eb0ab2951b97a5540b4d3` |
| `tests/e2e/app.spec.mjs` | `2831855a3e4bfcf8e40fedbf293c33c75cf4e33e` |
| `tests/e2e/helpers.mjs` | `a2251d010483db8937fbd369b9efc875c1ad297b` |
| `tests/e2e/offline.spec.mjs` | `19d772b036a426009dad7a2624d62219ba0d57cb` |
| `tests/e2e/pdfjs-assets.spec.mjs` | `a20a88d96229eb6891ac41caa562913f07c348a3` |
| `tests/e2e/site.mjs` | `be6f4d2b3bd7875ccd5879b00c1541033b720c0b` |
| `tests/guide.test.mjs` | `52b7233c79df41d7ea2379011a4cc8c0ba97b4de` |
| `tests/pwa-regression.test.mjs` | `2e6ea56f4aad86d073bd8f03b1cc6b9a320d7820` |
| `tests/tool-regression.test.mjs` | `14e9338d5c7e347ff7d150fb4a0d6902b84240ca` |
| `vite.config.js` | `6fdf89606c908c4b556129cb3093b3a498413e05` |

## 回報（只要這幾行）
```
第三十二階段 完成／停止｜PR #__｜做法 A／B
tree hash：相符／不符（不符時附上實際值與不符的檔案）
CI：成功／失敗／進行中（單元測試 90 項；E2E 4 組合計預期 357 passed、3 skipped）
問題或偏離：無／說明
```
CI 失敗時，另附失敗的測試名稱和 log 最後 30 行。
