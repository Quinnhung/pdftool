# 第二十六階段交接（V4.5.0：保留目錄與連結、另存新檔）

- 基準：main 的 commit `b9011c9c20a93ae83ef5d09da31c26caacabc8bd`（上傳 claude/ 資料夾後，main 會多出上傳的 commit，屬正常）
- 新分支：`feat/stage26-outline-save-as`
- commit 訊息：`feat: V4.5.0 stage 26 keep outline and links, choose where to save`
- 完成後分支的 tree hash：`a45ca23b8926d577c7ab31e390682d8baec8257c`

## 步驟
1. 從最新的 main 建立上面的新分支。
2. 把 `claude/files/` 底下 24 個檔案，依相同路徑複製到 repo（5 個是新檔，其餘覆蓋）。
3. 用 `git hash-object` 逐一比對下表。
4. 在新分支上刪除整個 `claude/` 資料夾。
5. commit（用上面的訊息），確認 tree hash 相同。
6. 開 PR 到 main，等 CI 跑完再回報；超過 35 分鐘還沒結束就先回報。

## 限制
- 不要改 main、不要合併 PR、不要刪任何分支、不要自己修改檔案內容。
- SHA 或 tree hash 有任何不符，立刻停止並回報。

## 檔案與 blob SHA
| 檔案 | blob SHA |
|---|---|
| `Roadmap.md` | `983173f9fe6366dc799a5ee3a44c1775c81824ca` |
| `history.md` | `8c0fb6c8b9d9ec78067518a468fe532cc50a19bc` |
| `js/app.js` | `912d46cfbb01414bb6166aa731bf16896ea6862b` |
| `js/core.js` | `2da41c7b9e87cfc36429d10c7e02fcb3a1d6c357` |
| `js/doc-state.js` | `7a434ceae5cb6d18d7b015f7390eb2ebd39abf49` |
| `js/navigation.js` | `0e31096b75a6922051f3cc893635ce93383ad360` |
| `js/ops.js` | `95b1f68326d248ae3d2786ae69efd7e389fee952` |
| `js/organize-export-fix.js` | `d268012caeb39615a59e6054f4a799af830c3495` |
| `js/pipeline.js` | `054f0425901594778f9a934c37df5ecd218654e5` |
| `js/save-file.js` | `77b2e467b31f478766ab6a72166509d6639df139` |
| `js/size.js` | `74e30106ef5cadb7a08dda403c2e26eef8dce77e` |
| `js/viewer.js` | `47cf54c2af45c56b0afc14af33c732be7268410f` |
| `package-lock.json` | `be7fa91aa92d48e68da47e61018e7363ad1ae853` |
| `package.json` | `a54c50aff581cf1c2ffecbcb1d57640ac49c3dd4` |
| `public/sw.js` | `09713f7367ea6251122f88b729b0c13070d600c8` |
| `src/test-plan.js` | `98b924a5ae62acb9430251fab65a5a60b18a152b` |
| `test-plan.html` | `44bf18ee4f6a30c5e0a6539edf8a6dd237e8bb82` |
| `tests/e2e/encrypted.spec.mjs` | `8b026b3d08888a9d4b447189864ac70d819513f7` |
| `tests/e2e/helpers.mjs` | `302433ac83a2d550d54ae368b8e74d1d67624dc3` |
| `tests/e2e/navigation.spec.mjs` | `be8da3b37381c8c4f0f1af0a9f2f055555c9ab3c` |
| `tests/e2e/save-as.spec.mjs` | `1ce5f3cc80fb4281628031ffafddcad5d5a66683` |
| `tests/e2e/test-plan.spec.mjs` | `7efdee14bf66f8851ea7f9fbaf5a3dadd857ffac` |
| `tests/pwa-regression.test.mjs` | `ac932f27de32bf790354dedc58c8f144881efe23` |
| `tests/save-file.test.mjs` | `47c97de5338716d485be3ec97a3307034d32a65d` |

## 回報（只要這幾行）
```
第二十六階段 完成／停止｜PR #__
tree hash：相符／不符（不符時附上實際值與不符的檔案）
CI：成功／失敗／進行中（E2E __ passed，預期 246 passed、2 skipped）
問題或偏離：無／說明
```
CI 失敗時，另附失敗的測試名稱和 log 最後 30 行。
