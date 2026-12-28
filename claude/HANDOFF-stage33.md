# 第三十三階段交接（V4.10.1：關掉視窗和下載前的提醒）

- 基準：main 的 commit `9e04e4d3e2692cdfeda37dd23d1bf57a806434c4`，tree `4b7eff637f59c751dd84b1b6aca9d903213631db`（上傳 claude/ 資料夾後，main 會多出上傳的 commit，屬正常）
- 新分支：`feat/stage33-reminders`
- commit 訊息：`feat: V4.10.1 stage 33 say what would be lost before closing and downloading`
- 完成後分支的 tree hash：`3ad42e6a1ee9ff77b1989ae2a3d2e966a92ea5b6`
- 內容：27 個檔案（2 個新檔，其餘覆蓋），沒有要刪除的檔案。其中有兩張 WebP 圖片和一個 PDF，**不要讀出內容再寫回**，只用 blob SHA。

## 做法 A（建議，不用複製檔案）
`claude/files/` 裡的檔案已經在 repo 裡，它們的 blob SHA 和下表相同，直接引用就好。
1. 用 Git Data API「Create a tree」，參數就是 `claude/tree.json` 的完整內容（`base_tree` 是上傳前的 tree，所以結果不會有 `claude/`）。
2. 回傳的 tree SHA 必須等於上面的 tree hash。不同就停止並回報。
3. 「Create a commit」：訊息用上面那一行，tree 用這個 SHA，parent 是目前 main 的最新 commit。
4. 建立新分支指向這個 commit，開 PR 到 main。

## 做法 B（不能用 Git Data API 時）
1. 從最新的 main 建立上面的新分支。
2. 把 `claude/files/` 底下 27 個檔案，依相同路徑放到 repo，並逐一比對下表的 blob SHA。
3. 刪除整個 `claude/` 資料夾。
4. commit（用上面的訊息），確認 tree hash 相同，開 PR 到 main。

兩種做法都等 CI 跑完再回報；超過 20 分鐘還沒結束就先回報。

## 限制
- 不要改 main、不要合併 PR、不要刪任何分支、不要自己修改檔案內容。
- SHA 或 tree hash 有任何不符，立刻停止並回報。

## 檔案與 blob SHA（在 `claude/files/` 底下，路徑相同）
| 檔案 | blob SHA |
|---|---|
| `doc/HANDOVER.md` | `e722c6a8eb99b1a885a210b4ad9c8b7b06eaf161` |
| `doc/manual/manual.html` | `7b943b41a015c63217b026810237026aa7ec9428` |
| `guide/img/app-update.webp` | `5b7f1e3b98337dc64ee2c34f4e62f014c436b395` |
| `guide/img/op-crop.webp` | `646a480d1fd9fb3d2e2d9c27167eec18b9475d55` |
| `guide/img/shots.json` | `f4cf242b4eb98962c17df3b9b9c02ec4da999d4b` |
| `guide/index.html` | `bd2f0acf261e2149569e21feca2329c2676e2479` |
| `history.md` | `d945c147f96692a7d23234b9d567b5dd6d345b48` |
| `js/app.js` | `e43b2f83eeaf5b58405befa1168bc0710ef4bd05` |
| `js/core.js` | `751429776b79b1e31d23f3e4b11194c6ee3ff72a` |
| `js/doc-state.js` | `a248b9fbb8288198cab54278778a88e3d0401569` |
| `js/notes-edit.js` | `fd932cb8d6e33f08568937ef7534cf25c4d561ec` |
| `js/ops.js` | `92d15412f5b8d61d518a25eb89c071e37b9a2397` |
| `js/panel-ops.js` | `8025b5cca9aa225ac121dca516993baaf55e1908` |
| `js/panel-output.js` | `2fd5cc1ee3c443003454590a5ca0fe777bf75a10` |
| `js/pipeline.js` | `32cda2f3449f816ee745b6c68673799cf230cce4` |
| `js/protection.js` | `7fbc92ed92189a833df4e4d0cf65c39625b2093a` |
| `js/workspace.js` | `d592a7b5ae106dbe1dedcc3db97d946798187bb0` |
| `package-lock.json` | `78ce041690c764a5bb5865760ba15df5c855e80e` |
| `package.json` | `d330ebb6bc14d6a5d4800d07c7ef84c707f1fe26` |
| `public/guide/pdf-workspace-manual.pdf` | `99fa3cac0d3cc821d22b2c0b017fcb4bfb57d0da` |
| `src/styles.css` | `da16afb0746256c3b0b379bbff49aea37516f556` |
| `src/test-plan.js` | `13d387393f4879a7a5870b3650b36ed147f65368` |
| `tests/e2e/encrypted.spec.mjs` | `4bc3ac555c8ded9371b5ff72bbf859f9c02bbe0d` |
| `tests/e2e/guide.spec.mjs` | `024888250543dc14848f51d92aa080b03ccd37d1` |
| `tests/e2e/reminders.spec.mjs` | `e8fcdf1a588c4d5e2239b86fe928602b1b8e4f96` |
| `tests/pdf-functions.test.mjs` | `22bb8db3854a42978404db18e6cc63ac6304cace` |
| `tests/tool-regression.test.mjs` | `675d280970d360e0c30de320e91f1868e0973a33` |

## 回報（只要這幾行）
```
第三十三階段 完成／停止｜PR #__｜做法 A／B
tree hash：相符／不符（不符時附上實際值與不符的檔案）
CI：成功／失敗／進行中（單元測試 91 項；E2E 4 組合計預期 369 passed、3 skipped）
問題或偏離：無／說明
```
CI 失敗時，另附失敗的測試名稱和 log 最後 30 行。
