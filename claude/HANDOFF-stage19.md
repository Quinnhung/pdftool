# 第十九階段交接（給小G / ChatGPT）：介面改版第 2 包

- 基準：main @ 1735a4c（PR #7 合併後；你上傳 `claude` 資料夾後 main 會多一個上傳 commit，屬正常）
- 新分支：`feat/redesign-2`
- 預期完成後分支 tree hash：`cf025f41df1c766edff30ade0fdcfe18914b9a25`
- 要複製的檔案 21 個（0 個新增、21 個修改），要刪除的原有檔案 0 個。
- 注意：GitHub 網頁上傳不收隱藏資料夾，所以 `.github/` 底下的檔案放在 `claude/files/_github/`，請複製到 `.github/` 的同一路徑。

## 步驟
1. 從最新的 main 建立分支 `feat/redesign-2`。
2. 把 `claude/files/` 底下每個檔案複製到 repo 的同一路徑覆蓋原檔（`_github/` 底下的檔案改放到 `.github/`）。
3. 逐一用 `git hash-object <目的地路徑>` 比對下表的 blob SHA。只要有一個不符就停止並回報，不要修改內容。
4. 刪除整個 `claude/` 資料夾。
5. 確認 tree hash（`git write-tree` 或 commit 後 `git rev-parse HEAD^{tree}`）等於上面的值。
6. commit 並開 PR 到 main，等 CI 跑完。**不要合併、不要改 main。**

## 要複製的檔案

| 在 claude/files/ 底下的位置 | 複製到 | 狀態 | git blob SHA |
|---|---|---|---|
| `_github/workflows/ci.yml` | `.github/workflows/ci.yml` | 修改 | `0a96a34ac188a84f08403afc3c984347bb025c6d` |
| `Roadmap.md` | `Roadmap.md` | 修改 | `0374aae1d49c1ba0730e15fa5129ed36e36dadcc` |
| `history.md` | `history.md` | 修改 | `ed82cc81154373f455e49c26e3cbed7be8597057` |
| `js/app.js` | `js/app.js` | 修改 | `def18745f04414d2596dc523c25e29d422828fd3` |
| `js/crop.js` | `js/crop.js` | 修改 | `ba9fc1404cdc46c93f6338b0fa484eb884408af9` |
| `js/ops.js` | `js/ops.js` | 修改 | `d78573fa3ed9c36419881ded70b809ee46966f1e` |
| `js/pagenum.js` | `js/pagenum.js` | 修改 | `eeccbae28809619c25d69e5aefc9ec68ae3d0df7` |
| `js/panel-ops.js` | `js/panel-ops.js` | 修改 | `de5a925194cb5a59770f9d150925bd7ee7047191` |
| `js/watermark.js` | `js/watermark.js` | 修改 | `e57a5bf5f9341585389d798fd950f45245ac2433` |
| `js/workspace.js` | `js/workspace.js` | 修改 | `205fb92a00a69b91ed8120187fe998df250a6f75` |
| `package-lock.json` | `package-lock.json` | 修改 | `456e355d345b82e13e2e2e90b8dc9c265b0edf63` |
| `package.json` | `package.json` | 修改 | `61adc401348710407a85c65a2b72b205094a4db9` |
| `public/sw.js` | `public/sw.js` | 修改 | `3ffb2a5305e7a964afe88380c7cc21bef9c5fb24` |
| `src/styles.css` | `src/styles.css` | 修改 | `35a1ad1b42d8027097eed3a1b7aacfbab70a6514` |
| `src/test-plan.js` | `src/test-plan.js` | 修改 | `c01a869d011de04f71e4d6a2ae620e17328aa5cd` |
| `test-plan.html` | `test-plan.html` | 修改 | `774368d9a9e33bbeafea85abb21a2a8b5bee33db` |
| `tests/e2e/ops.spec.mjs` | `tests/e2e/ops.spec.mjs` | 修改 | `24cb39022a2311e4820f0c393e161fd6f5268cd8` |
| `tests/e2e/test-plan.spec.mjs` | `tests/e2e/test-plan.spec.mjs` | 修改 | `a3007da01863c612db74e31be96a92d596f53042` |
| `tests/pdf-functions.test.mjs` | `tests/pdf-functions.test.mjs` | 修改 | `2522de2e1ffc930eeb4807869de3ac1acfe4b760` |
| `tests/pwa-regression.test.mjs` | `tests/pwa-regression.test.mjs` | 修改 | `d069973fe663b027df5ee19c0eefad70b235f3a7` |
| `tests/tool-regression.test.mjs` | `tests/tool-regression.test.mjs` | 修改 | `c8a3765dfc4791790cc9ebec7e2b02d9f27f33a8` |
