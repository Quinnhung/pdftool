# 第三十五階段交接（V4.10.3：修正「工作台載入失敗」）

- 基準：main 的 commit `4976c71872491d098448c9d0360069d91b70a264`，tree `7556ef0a6e3d01d4d37fb6c8e4687092959f1cf3`（上傳 claude/ 資料夾後，main 會多出上傳的 commit，屬正常）
- 新分支：`fix/stage35-wrong-copies`
- commit 訊息：`fix: V4.10.3 stage 35 a wrong copy of a file no longer stops the program`
- 完成後分支的 tree hash：`9907c7c34627fe117c8e395c86a534cd8e1ece3e`
- 內容：16 個檔案（1 個新檔，其餘覆蓋），沒有要刪除的檔案，全部是文字檔。

## 做法 A（建議，不用複製檔案）
`claude/files/` 裡的檔案已經在 repo 裡，它們的 blob SHA 和下表相同，直接引用就好。
1. 用 Git Data API「Create a tree」，參數就是 `claude/tree.json` 的完整內容（`base_tree` 是上傳前的 tree，所以結果不會有 `claude/`）。
2. 回傳的 tree SHA 必須等於上面的 tree hash。不同就停止並回報。
3. 「Create a commit」：訊息用上面那一行，tree 用這個 SHA，parent 是目前 main 的最新 commit。
4. 建立新分支指向這個 commit，開 PR 到 main。

## 做法 B（不能用 Git Data API 時）
1. 從最新的 main 建立上面的新分支。
2. 把 `claude/files/` 底下 16 個檔案，依相同路徑放到 repo，並逐一比對下表的 blob SHA。
3. 刪除整個 `claude/` 資料夾。
4. commit（用上面的訊息），確認 tree hash 相同，開 PR 到 main。

兩種做法都等 CI 跑完再回報；超過 20 分鐘還沒結束就先回報。

## 限制
- 不要改 main、不要合併 PR、不要刪任何分支、不要自己修改檔案內容。
- SHA 或 tree hash 有任何不符，立刻停止並回報。

## 檔案與 blob SHA（在 `claude/files/` 底下，路徑相同）
| 檔案 | blob SHA |
|---|---|
| `doc/HANDOVER.md` | `16e5af67c913b0d209c6cbd71dbcf39a7a616030` |
| `guide/index.html` | `26334fea2bd8ba325c4aed1d5e9e0c6e8dffb000` |
| `history.md` | `0dbe919bdc968d0abff8b17283a073dec741bf0a` |
| `js/app.js` | `d6f6d18f6c509623101a6a58801b24788e0df139` |
| `package-lock.json` | `f67717783366b79258365641cecf64224b48be64` |
| `package.json` | `41e9675e8828b6d7395ab8853b21721f1069a13a` |
| `public/404.html` | `7b57c6e263c4fa465645a58d6588a8174cdbec7f` |
| `public/_headers` | `6e45377c4a761e84c314fffa0505628e472384b5` |
| `scripts/check-bundle.mjs` | `3e37b3bd7e530eed6d919bfad80334092ff43ba4` |
| `scripts/site-files.mjs` | `56f9a2c559747a8b2dd5511926091cde961da26f` |
| `src/main.js` | `854cad5f0b600dc0c11e155b31ef040cf6eab915` |
| `src/start-over.js` | `6d2579fc8cf890ab764083a2fb580f9aa8acce68` |
| `src/styles.css` | `a17ce7d9e29173ee1e086be6cbc9449c2e38877a` |
| `tests/e2e/offline.spec.mjs` | `12902dcfc233df38be7e9ffb0f7a1e77ce136a17` |
| `tests/e2e/site.mjs` | `b802eb37969baefcee253fe845784d2577e8ec3e` |
| `vite.config.js` | `a4a5b1b6cd64315207b50755d2d88f326cacef0c` |

## 回報（只要這幾行）
```
第三十五階段 完成／停止｜PR #__｜做法 A／B
tree hash：相符／不符（不符時附上實際值與不符的檔案）
CI：成功／失敗／進行中（單元測試 91 項；E2E 4 組合計預期 379 passed、3 skipped）
問題或偏離：無／說明
```
CI 失敗時，另附失敗的測試名稱和 log 最後 30 行。
