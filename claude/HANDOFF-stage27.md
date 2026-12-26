# 第二十七階段交接（V4.6.0：標註第 1 包）

- 基準：main 的 commit `b8064676be9fdc9d964edaabd7ef1308d98b21b8`（上傳 claude/ 資料夾後，main 會多出上傳的 commit，屬正常）
- 新分支：`feat/stage27-annotate`
- commit 訊息：`feat: V4.6.0 stage 27 text, highlight, lines and signatures on pages`
- 完成後分支的 tree hash：`dccbabcb5f2641259f983cacca251ac242a9febe`

## 步驟
1. 從最新的 main 建立上面的新分支。
2. 把 `claude/files/` 底下 29 個檔案，依相同路徑複製到 repo（6 個是新檔，其餘覆蓋）。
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
| `Roadmap.md` | `4f50fb1bb676be2c73d6d6e52f8cd471bb390c7e` |
| `history.md` | `ba00084f84704d1837b344252652bdef400629ff` |
| `js/app.js` | `29f0311cc0ec43ebe280db16e001ea5ee32cb02e` |
| `js/core.js` | `29f5a96286ba9b79d3b1a2a3c76f20dc2aa83960` |
| `js/crop.js` | `a3a2d4ccab01423b0766e904c9b918cdfcaece93` |
| `js/doc-state.js` | `edeee5614d362e948cee6c0832f1c384284a9cbc` |
| `js/icons.js` | `07d6ca16b54f121a8ddb286ebb7948b4781989e1` |
| `js/navigation.js` | `de558c44c98ecd367f2a95fa177ae758dd79c77f` |
| `js/notes-edit.js` | `502e40456f19109ab2d7ad4089e13242460c3bf9` |
| `js/notes-pdf.js` | `65bcbfdb5bf84f98e0e08bf5973d190e28ef8f02` |
| `js/notes.js` | `8ce77f53fe5c712d4833c4d6ebf227de2995daf8` |
| `js/organize-export-fix.js` | `2df23c738a8773c62c7258366c843ba1c83ba70b` |
| `js/pipeline.js` | `893c99bc5fc636279175560b68496072b379aa22` |
| `js/sign.js` | `01594b5ded2623ecb8afcc5d9b009b3f7fa6b21f` |
| `js/size.js` | `2a4a98ad8212bf743ec1e839e7a4af81eab5595a` |
| `js/viewer-print.js` | `d7eeeb50587ea966e54ae6a4feedbed1c7119269` |
| `js/viewer.js` | `b552b7f5021c8d8b78a29ba4f4c4d853632a5f85` |
| `js/workspace.js` | `aac14934b3a2991b21acff8c7afa924ca5c2ebb5` |
| `package-lock.json` | `97e2908d6ed2ed87a5bf87975cc69a178f075f73` |
| `package.json` | `fbcff71d670507a0fb49be67d0a56afd23c9ab05` |
| `public/sw.js` | `745a88d11bbd0e4b3db5ab8f3dfcfc6413af4e95` |
| `src/styles.css` | `1fac1e9dbae6e719964f92f2016cde33435f1d2f` |
| `src/test-plan.js` | `ed0039be725292648a429b5473afcfb4eb253b3c` |
| `test-plan.html` | `623bbe95cae340e720a8bae89bd62f3c52c5a4e6` |
| `tests/e2e/notes.spec.mjs` | `3eb5b4fae1c2a5ada5d6a47d708e72c7cbb7ef35` |
| `tests/e2e/test-plan.spec.mjs` | `9e1627916a745239ed5ec8ccbb9c3f5fe5907d09` |
| `tests/e2e/viewer.spec.mjs` | `58da2c76e64b9ee9a634f037be4f77564027d4b0` |
| `tests/notes.test.mjs` | `3ab11e9309a60c8a74bc09e56c7e6120e08c6e82` |
| `tests/pwa-regression.test.mjs` | `0137e9edd9593be6e2dbb6175e2b47c0ec27dc83` |

## 回報（只要這幾行）
```
第二十七階段 完成／停止｜PR #__
tree hash：相符／不符（不符時附上實際值與不符的檔案）
CI：成功／失敗／進行中（E2E __ passed，預期 272 passed、2 skipped）
問題或偏離：無／說明
```
CI 失敗時，另附失敗的測試名稱和 log 最後 30 行。
