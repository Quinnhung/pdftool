# 第十八階段交接（給小G / ChatGPT）：介面改版第 1 包

- 基準：main @ 098640a（你上傳 `claude` 資料夾後 main 會多一個上傳 commit，屬正常）
- 新分支：`feat/redesign-1`
- 預期完成後分支 tree hash：`1dc674204cb2484917a7137d2a53872ea7b6bf34`
- 要複製的檔案 39 個（8 個新增、31 個修改），要刪除的原有檔案 9 個。

## 步驟
1. 從最新的 main 建立分支 `feat/redesign-1`。
2. 把 `claude/files/` 底下每個檔案複製到 repo 同一個路徑（覆蓋原檔；新檔案直接建立）。
3. 刪除下方「要刪除的檔案」表列的 9 個檔案。
4. 逐一比對下表的 git blob SHA（`git hash-object <路徑>`）。只要有一個不符就停止並回報，不要修改內容。
5. 刪除整個 `claude/` 資料夾。
6. 確認 tree hash（`git write-tree` 或 commit 後 `git rev-parse HEAD^{tree}`）等於上面的值。
7. commit 並開 PR 到 main，等 CI 跑完。**不要合併、不要改 main。**

## 要複製的檔案

| 路徑 | 狀態 | git blob SHA |
|---|---|---|
| `Roadmap.md` | 修改 | `51e97630dfddf18c27da86942402c0a9539e4814` |
| `UI_STATE_MATRIX.md` | 修改 | `1febd5d9936d9011d7b9eae54a5949fe8ced8988` |
| `history.md` | 修改 | `3eb47112be9a4c1ecfb33ce5575fd55b7b0ae2e9` |
| `index.html` | 修改 | `5248d629f672178f9f752509b1c7a5955a250a97` |
| `js/app.js` | 修改 | `ffdaf42be1c57f566f68657a3603a2a4fc00ac3a` |
| `js/compress.js` | 修改 | `5dec3bef60cf7a5dd3b15f2d83badbb03fab33bd` |
| `js/core.js` | 修改 | `bb5cd987b8cc20bf943f308c1d3408f6596f0f7a` |
| `js/crop.js` | 修改 | `3420b44260c9d96e2e0e8eeabbd1854a9887e010` |
| `js/extract-images.js` | 修改 | `7edfeca223d28efae53dc180848fc308d73ed597` |
| `js/icons.js` | 新增 | `5132fba54c9c80c22c81e3f892dbe00c7306be61` |
| `js/metadata.js` | 修改 | `8179c0067dc22d94516674c561bb9080e8706e63` |
| `js/ops.js` | 新增 | `6a5084f6fe2d12fc22b461dedc7c330fd3a072af` |
| `js/organize-export-fix.js` | 修改 | `bac2d35f03286bc1d1eb7a3a3e5f0fcad5346dd8` |
| `js/pagenum.js` | 修改 | `597da6ee9f354db373332db9630c3e2076965e3f` |
| `js/panel-ops.js` | 新增 | `57ee4d4f8484171906bfd802206014301e6dd3ed` |
| `js/panel-output.js` | 新增 | `03f057d18c5406906a97593819a0d59476e76c66` |
| `js/pipeline.js` | 新增 | `8c1a09245583daf781dec2386f0156e58c7e2616` |
| `js/size.js` | 修改 | `143ff0a89ebda3837ffd2d29368bdaccc828ff65` |
| `js/split.js` | 修改 | `6c2808b7ca13567946090362881a2108d103f5f1` |
| `js/watermark.js` | 修改 | `5e6b75bd3d925c4ec842fb68ddf20a3e9f908328` |
| `js/workspace.js` | 新增 | `9e66eba6a43b8f69fc09dd0896c794c81d2e01c6` |
| `package-lock.json` | 修改 | `8f6053c6860a9befd44260304b1e6c9e3b13ae05` |
| `package.json` | 修改 | `a49abd9ce45963e9c6fd91e23a84b95adbf04764` |
| `public/sw.js` | 修改 | `6930ec9ef5366dd60bbdd46333ff0474818504da` |
| `scripts/check-bundle.mjs` | 修改 | `68b4719259cce8f76ade72bf01c01cae6f7dde80` |
| `src/main.js` | 修改 | `70929ddd7192d8b1fae471d810f3c992544c4b01` |
| `src/pdf-engine.js` | 修改 | `e8d98c818294256375dc6e3bb3c5604266c55f11` |
| `src/styles.css` | 修改 | `c55d75639f9004f3d55e607511f0759cdb535bfd` |
| `src/test-plan.js` | 修改 | `ab5efae693a6016ed20d4570ddc1d8faf3e28385` |
| `test-plan.html` | 修改 | `50fc1087b05b2ae64a7280dcb0e422e90f9c4fba` |
| `tests/e2e/app.spec.mjs` | 修改 | `12318a5321c1724ac4abf1f52063d9d946b712f1` |
| `tests/e2e/encrypted.spec.mjs` | 修改 | `6e52b087b93b61820d6a9b61502f351cf9037481` |
| `tests/e2e/helpers.mjs` | 修改 | `d4307169614cab86795b3b1cb237679805f8d757` |
| `tests/e2e/ops.spec.mjs` | 新增 | `85e22ad182b0efeab71858f208d62f9a4b0f9f4a` |
| `tests/e2e/outputs.spec.mjs` | 新增 | `47c4d4ececa8537f7d53221c73c59c7f1d940d6a` |
| `tests/e2e/test-plan.spec.mjs` | 修改 | `3f0a28f859a739bd7487bffb0d88b10a941b6d3b` |
| `tests/pdf-functions.test.mjs` | 修改 | `1c3da859f37c9d29889424acd7805d9c74ee9f97` |
| `tests/pwa-regression.test.mjs` | 修改 | `090f9e23497356b8c26123703458fb4d82cde4d7` |
| `tests/tool-regression.test.mjs` | 修改 | `a485c6f5b78594c2b369c0f8b46f4346dad67ff6` |

## 要刪除的檔案

- `js/image.js`
- `js/markdown.js`
- `js/organize-ux.js`
- `js/organize.js`
- `js/text.js`
- `js/watermark-v285.js`
- `tests/e2e/watermark-image.spec.mjs`
- `tests/e2e/watermark-rotated-ui.spec.mjs`
- `tests/e2e/watermark.spec.mjs`
