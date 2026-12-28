# 第三十四階段交接（V4.10.2：修正 App 無法更新）

- 基準：main 的 commit `2eb28e4e860bbb4f24e9bfcf3d3034c720a1349a`，tree `3ad42e6a1ee9ff77b1989ae2a3d2e966a92ea5b6`（上傳 claude/ 資料夾後，main 會多出上傳的 commit，屬正常）
- 新分支：`fix/stage34-app-update`
- commit 訊息：`fix: V4.10.2 stage 34 the app can update again without a new human check`
- 完成後分支的 tree hash：`7556ef0a6e3d01d4d37fb6c8e4687092959f1cf3`
- 內容：14 個檔案（0 個新檔，其餘覆蓋），沒有要刪除的檔案，全部是文字檔。

## 做法 A（建議，不用複製檔案）
`claude/files/` 裡的檔案已經在 repo 裡，它們的 blob SHA 和下表相同，直接引用就好。
1. 用 Git Data API「Create a tree」，參數就是 `claude/tree.json` 的完整內容（`base_tree` 是上傳前的 tree，所以結果不會有 `claude/`）。
2. 回傳的 tree SHA 必須等於上面的 tree hash。不同就停止並回報。
3. 「Create a commit」：訊息用上面那一行，tree 用這個 SHA，parent 是目前 main 的最新 commit。
4. 建立新分支指向這個 commit，開 PR 到 main。

## 做法 B（不能用 Git Data API 時）
1. 從最新的 main 建立上面的新分支。
2. 把 `claude/files/` 底下 14 個檔案，依相同路徑放到 repo，並逐一比對下表的 blob SHA。
3. 刪除整個 `claude/` 資料夾。
4. commit（用上面的訊息），確認 tree hash 相同，開 PR 到 main。

兩種做法都等 CI 跑完再回報；超過 20 分鐘還沒結束就先回報。

## 限制
- 不要改 main、不要合併 PR、不要刪任何分支、不要自己修改檔案內容。
- SHA 或 tree hash 有任何不符，立刻停止並回報。

## 檔案與 blob SHA（在 `claude/files/` 底下，路徑相同）
| 檔案 | blob SHA |
|---|---|
| `doc/HANDOVER.md` | `e75b948ac90a6117692dec851046fa0aa3b58766` |
| `guide/index.html` | `37cbfafc075f2b1702dec035b76f936087b1c1d5` |
| `history.md` | `1c5c384d16ec05b03fa954b08cfae6eec07ef182` |
| `js/update.js` | `c9930e8648c4daa2dd340aff0794eb1801b30e06` |
| `package-lock.json` | `e9efdd26a5e939a0a7ef216cd34e7e053f67f5b3` |
| `package.json` | `93597d33da66179e97e3a41243096ae75be2264e` |
| `public/sw.js` | `45b679feb384eef2883182f61fea8e96bc4a74a2` |
| `scripts/check-bundle.mjs` | `34adfdb48c76bd7b442f28f0dbea7ca17ad1fcb4` |
| `scripts/site-files.mjs` | `583942c0bbb2cbad66c9de73132fa478cd2bb2e1` |
| `src/test-plan.js` | `618b3b290b3c769b4b44160316c2cf21b50308b8` |
| `tests/e2e/offline.spec.mjs` | `2df4b2f10a738214efb4c5f6528f71dc6fdc7202` |
| `tests/e2e/site.mjs` | `a62208949c5d6dae2c24eb131487feccf12b7314` |
| `tests/guide.test.mjs` | `928d6cb90ddf0398f8817ee3a1443122f7c7ec7a` |
| `tests/pwa-regression.test.mjs` | `2cb08bcce9e6b291d4641df2b02f486bed13ec7a` |

## 回報（只要這幾行）
```
第三十四階段 完成／停止｜PR #__｜做法 A／B
tree hash：相符／不符（不符時附上實際值與不符的檔案）
CI：成功／失敗／進行中（單元測試 91 項；E2E 4 組合計預期 373 passed、3 skipped）
問題或偏離：無／說明
```
CI 失敗時，另附失敗的測試名稱和 log 最後 30 行。
