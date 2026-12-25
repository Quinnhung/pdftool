# 第二十二階段交接（V4.2.0：Windows App 第 1 包）

- 基準：main 的 commit `28539ea84dd7f27c2597109824b659a7afaa4bf7`（上傳 claude/ 資料夾後，main 會多出上傳的 commit，屬正常）
- 新分支：`feat/stage22-windows-app`
- commit 訊息：`feat: V4.2.0 stage 22 open PDFs from Windows with the installed app`
- 完成後分支的 tree hash：`b2d820e193cb11718513bba75323e0a36c191ad0`

## 內容
裝成 App 後，可以從 Windows 直接開啟 PDF，每次開啟都是新視窗。

## 步驟
1. 從最新的 main 建立新分支。
2. 把 `claude/files/` 底下 13 個檔案，依相同路徑複製到 repo（1 個是新檔，其餘覆蓋）。
3. 用 `git hash-object` 逐一比對下表。有一個不符就停止並回報，不要自己修改內容。
4. 在新分支上刪除整個 `claude/` 資料夾。
5. commit，確認 tree hash 相同，開 PR 到 main。

## 檔案與 blob SHA
| 檔案 | blob SHA |
|---|---|
| `Roadmap.md` | `d46b3f42aa5ff9e6e834637999a738c1f0673b2f` |
| `history.md` | `efa5e8aab48690bb2e042dff1fe6524498eeb2dc` |
| `js/app.js` | `ed70b4085c95a7de0692da43f68f81b88b333482` |
| `package-lock.json` | `b49256ea0547d5d5ae9385155f4322ea831fbf23` |
| `package.json` | `1242c98e557d5ed6273486b9a38dcaa22aa0a7cd` |
| `public/manifest.webmanifest` | `68ca4b7a3c60e8e6778e85aace1fba09ad263c25` |
| `public/sw.js` | `44cf57a136fd36d8634c54acc38af0fbf17c198b` |
| `src/test-plan.js` | `9d99f3a338877f1c4eea1b0f64b304f606e5f054` |
| `test-plan.html` | `979047ff983c1bacfe00068e9dd4685d5e10c84e` |
| `tests/e2e/app.spec.mjs` | `856a60861c1fe21f6b1c463c8fee49d66874b81d` |
| `tests/e2e/file-launch.spec.mjs` | `b587bcd8245d0f319afea542859c1667b7b61d24` |
| `tests/e2e/test-plan.spec.mjs` | `32d9c68f48b7e893ff90ef1d74eb031b3139b190` |
| `tests/pwa-regression.test.mjs` | `b873feecff58415c03ef767a3768f4e5612a989b` |

## 預期結果
- 單元測試 47 項通過，E2E 156 passed。
