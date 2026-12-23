# 第二十階段交接（給小G / ChatGPT）：介面改版第 3 包

- 基準：main @ 6148600（PR #8 合併後；你上傳 `claude` 資料夾後 main 會多一個上傳 commit，屬正常）
- 新分支：`feat/redesign-3`
- 預期完成後分支 tree hash：`40b463ac1467f9b7a94e93e9050aa163cd53381b`
- 要複製的檔案 29 個（6 個新增、23 個修改），要刪除的原有檔案 0 個。
- 注意：GitHub 網頁上傳不收隱藏資料夾，所以 `.github/` 底下的檔案放在 `claude/files/_github/`，請複製到 `.github/` 的同一路徑。

## 步驟
1. 從最新的 main 建立分支 `feat/redesign-3`。
2. 把 `claude/files/` 底下每個檔案複製到 repo 的同一路徑覆蓋原檔（`_github/` 底下的檔案改放到 `.github/`）。
3. 逐一用 `git hash-object <目的地路徑>` 比對下表的 blob SHA。只要有一個不符就停止並回報，不要修改內容。
4. 刪除整個 `claude/` 資料夾。
5. 確認 tree hash（`git write-tree` 或 commit 後 `git rev-parse HEAD^{tree}`）等於上面的值。
6. commit 並開 PR 到 main，等 CI 跑完。**不要合併、不要改 main。**

## 要複製的檔案

| 在 claude/files/ 底下的位置 | 複製到 | 狀態 | git blob SHA |
|---|---|---|---|
| `_github/workflows/ci.yml` | `.github/workflows/ci.yml` | 修改 | `f92dfc4a12d0f70a3b9e4831de3facae8955da5c` |
| `Roadmap.md` | `Roadmap.md` | 修改 | `134d44a8758417ca4f9c42f44aeaa5ffda73db74` |
| `history.md` | `history.md` | 修改 | `2f230e067c9dfa256163ec22b43c624ecb2b19c7` |
| `index.html` | `index.html` | 修改 | `56cc306c5e177fc9256e4f083104dad55e7a2702` |
| `js/app.js` | `js/app.js` | 修改 | `631b5998e380d1f9276a7b1be4b16e80fe918856` |
| `js/core.js` | `js/core.js` | 修改 | `325500ea7d58da4cf1fbcf3ad1e2977dd1883fa2` |
| `js/organize-export-fix.js` | `js/organize-export-fix.js` | 修改 | `0efe40031fd8c922c541c31d33b47767a2ac3fa2` |
| `js/panel-ops.js` | `js/panel-ops.js` | 修改 | `b3a616234b73b75cb5c16c4079d3f1c53c321eab` |
| `js/panel-output.js` | `js/panel-output.js` | 修改 | `89091a3c1c2e6ccfca3d3df58905fb3d3e33312b` |
| `js/photo.js` | `js/photo.js` | 新增 | `b002ffff89e1296e01afd668efc15328bddabbb8` |
| `js/pipeline.js` | `js/pipeline.js` | 修改 | `5e0618a19b4ee3ec80fb9f69109953ddab7d6a51` |
| `js/workspace.js` | `js/workspace.js` | 修改 | `b375d10f54ee56797446b9b35c3652c8bd5a5981` |
| `package-lock.json` | `package-lock.json` | 修改 | `6b7a9ee51ac1209f9ee1be6185593bad521a0364` |
| `package.json` | `package.json` | 修改 | `73850afee5ea2c8d6bc218552a0e1a33eaeb2656` |
| `public/sw.js` | `public/sw.js` | 修改 | `c7de5c94a3ff6c249664d2e45e0601aa707c4f3a` |
| `src/styles.css` | `src/styles.css` | 修改 | `846eb8f60a13da0cf2335f2cb51766eb8dc47bdc` |
| `src/test-plan.js` | `src/test-plan.js` | 修改 | `1ef84ee192c1f572d2e2c9ce13e65180a8de17de` |
| `test-plan.html` | `test-plan.html` | 修改 | `742d0ce7658cd67a06a63cbe9a7840f5c2738a61` |
| `tests/e2e/a11y.spec.mjs` | `tests/e2e/a11y.spec.mjs` | 新增 | `ef5b372debda1bbdec140f157ae4d0988529f00b` |
| `tests/e2e/app.spec.mjs` | `tests/e2e/app.spec.mjs` | 修改 | `c692798a2ddcae214c879175b15c457ccfccd9e8` |
| `tests/e2e/helpers.mjs` | `tests/e2e/helpers.mjs` | 修改 | `79a0bbf650ddade5d97525a49ab826ff8f7a24d9` |
| `tests/e2e/ops.spec.mjs` | `tests/e2e/ops.spec.mjs` | 修改 | `1ba96ddd9487adbfbcc73626a17c1622a13a22f3` |
| `tests/e2e/outputs.spec.mjs` | `tests/e2e/outputs.spec.mjs` | 修改 | `048ba86c77d54bdbe5619304355ee198a48a811f` |
| `tests/e2e/photos.spec.mjs` | `tests/e2e/photos.spec.mjs` | 新增 | `de61bc2a12a46d32f7052c197d89f5521e253020` |
| `tests/e2e/sheets.spec.mjs` | `tests/e2e/sheets.spec.mjs` | 新增 | `da98692f2762f49d0bd758ece3a6f456f6804a62` |
| `tests/e2e/test-plan.spec.mjs` | `tests/e2e/test-plan.spec.mjs` | 修改 | `c3bae6ee89aa5367fb2e793a7820bebd2d5b85a9` |
| `tests/photo-fixtures.mjs` | `tests/photo-fixtures.mjs` | 新增 | `5c0eff0c2aa8e8f7e07934100f595f43cf58b5ed` |
| `tests/photo.test.mjs` | `tests/photo.test.mjs` | 新增 | `ccadcdf894b2396665b21af00317f9df7208da2e` |
| `tests/pwa-regression.test.mjs` | `tests/pwa-regression.test.mjs` | 修改 | `092262294b9f15ca727b26ba6b4b38ef3a3e038d` |
