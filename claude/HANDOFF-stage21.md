# 第二十一階段交接（第 2 版，給小G / ChatGPT）：驗收前自測的修正

- 基準：main @ 25dd509（裡面還有第 1 版上傳的 `claude` 資料夾，因為 PR #10 沒有合併）。你上傳新的 `claude` 資料夾後，同名檔案會被覆蓋、main 會多一個上傳 commit，屬正常
- 這一版取代 PR #10：多修了 CI 無障礙檢查失敗的原因，檔案從 19 個變成 22 個
- 新分支：`fix/stage21-v2`
- 預期完成後分支 tree hash：`1fa5cc76d0961032723dcb72da49fe0900f67fa4`
- 要複製的檔案 22 個（0 個新增、22 個修改），要刪除的原有檔案 0 個。
- 注意：GitHub 網頁上傳不收隱藏資料夾，所以 `.github/` 底下的檔案放在 `claude/files/_github/`，請複製到 `.github/` 的同一路徑。

## 步驟
0. 關閉 PR #10，**不要合併**（它由這次的新 PR 取代）；分支 `fix/stage21` 不用刪。
1. 從最新的 main 建立分支 `fix/stage21-v2`。
2. 把 `claude/files/` 底下每個檔案複製到 repo 的同一路徑覆蓋原檔（`_github/` 底下的檔案改放到 `.github/`）。
3. 逐一用 `git hash-object <目的地路徑>` 比對下表的 blob SHA。只要有一個不符就停止並回報，不要修改內容。
4. 刪除整個 `claude/` 資料夾。
5. 確認 tree hash（`git write-tree` 或 commit 後 `git rev-parse HEAD^{tree}`）等於上面的值。
6. commit 並開 PR 到 main，等 CI 跑完。**不要合併、不要改 main。**

## 要複製的檔案

| 在 claude/files/ 底下的位置 | 複製到 | 狀態 | git blob SHA |
|---|---|---|---|
| `Roadmap.md` | `Roadmap.md` | 修改 | `5691cc97a3d15391a5fd775ea126a505093441ce` |
| `TEST_PLAN.md` | `TEST_PLAN.md` | 修改 | `5a00f0c58b3432578ca0f16571f1c91c056ae25b` |
| `history.md` | `history.md` | 修改 | `76db5200b82432e3811cb7a7fb1e1572c153eb22` |
| `js/app.js` | `js/app.js` | 修改 | `a12dadd2476853c20d30b3860d75d6b74a1c2ebc` |
| `js/core.js` | `js/core.js` | 修改 | `6451b89e6047daea2a9aa9a1acea951d6c3fbb61` |
| `js/panel-ops.js` | `js/panel-ops.js` | 修改 | `0ed171591c3039a7185eb926de46a9e9b96c9fb5` |
| `js/pipeline.js` | `js/pipeline.js` | 修改 | `291042c7d56621f81d2e36c5ce145cf5febf9057` |
| `js/text-extract.js` | `js/text-extract.js` | 修改 | `5df27a159429887e268eb182e49b639fc55508f0` |
| `package-lock.json` | `package-lock.json` | 修改 | `d32d09fd99ce1cb5ac36ff790148c03bc139746f` |
| `package.json` | `package.json` | 修改 | `ec6e010aa868fedd5f34b38790603f7c0d1079e3` |
| `public/sw.js` | `public/sw.js` | 修改 | `2ea88e01bfd3ee93e5cf4d024dcf4a5d14fdea3e` |
| `src/styles.css` | `src/styles.css` | 修改 | `43fcfbf4ed2af0df2118f07859e9f924bdd78493` |
| `src/test-plan.js` | `src/test-plan.js` | 修改 | `6650cff960d47ea0cf6a4470d4b2654dba02a916` |
| `test-plan.html` | `test-plan.html` | 修改 | `9a0570234748c198c312c3e8d4082be65fb6d7c5` |
| `tests/e2e/a11y.spec.mjs` | `tests/e2e/a11y.spec.mjs` | 修改 | `8a6ddbde7c10265df71905af0476fed69e873d22` |
| `tests/e2e/encrypted.spec.mjs` | `tests/e2e/encrypted.spec.mjs` | 修改 | `2a4b1be17b107a1f73ef1db9b06ed35231fe17e4` |
| `tests/e2e/ops.spec.mjs` | `tests/e2e/ops.spec.mjs` | 修改 | `2c650f3dd9928d271c2a6ee1cc5c8aea94b74642` |
| `tests/e2e/outputs.spec.mjs` | `tests/e2e/outputs.spec.mjs` | 修改 | `bc0a63cf4e22f7af96a2eb01059e452e1e3a1e44` |
| `tests/e2e/pdfjs-assets.spec.mjs` | `tests/e2e/pdfjs-assets.spec.mjs` | 修改 | `bb312dd96b91f51395d06458c0d125f95f537585` |
| `tests/e2e/test-plan.spec.mjs` | `tests/e2e/test-plan.spec.mjs` | 修改 | `c92299f37c0c8fe194997c6882b5036c649ab405` |
| `tests/pwa-regression.test.mjs` | `tests/pwa-regression.test.mjs` | 修改 | `0e32c9ebd36215788bbb00bc9077e86bda78654d` |
| `tests/tool-regression.test.mjs` | `tests/tool-regression.test.mjs` | 修改 | `db4e970db65b8b78fd77dd1e52c355c8af733929` |
