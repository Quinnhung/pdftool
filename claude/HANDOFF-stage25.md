# 第二十五階段交接（V4.4.0：檢視第 2 包）

- 基準：main 的 commit `b3d833d15773e75d4ddc3189fce83e415f989abc`（上傳 claude/ 資料夾後，main 會多出上傳的 commit，屬正常）
- 新分支：`feat/stage25-viewer-text`
- commit 訊息：`feat: V4.4.0 stage 25 select, search, outline, links and print in the viewer`
- 完成後分支的 tree hash：`920bfe996e78dd21bac6a58add644a7b93900330`

## 步驟
1. 從最新的 main 建立上面的新分支。
2. 把 `claude/files/` 底下 18 個檔案，依相同路徑複製到 repo（4 個是新檔，其餘覆蓋）。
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
| `Roadmap.md` | `83d90d85a9a835a69a1c227f3a22e0916f1cef25` |
| `history.md` | `20610d0d626c3d577bd807cdf3cfb2de48a5bf28` |
| `js/app.js` | `b67d5b099b49d2427b13fd9bf537972608586978` |
| `js/icons.js` | `faeea9c307bd0027638f09a96e70e9b0a9477cba` |
| `js/viewer-print.js` | `f5482998c04b8c745e9a6ddf51d56a70fd09907e` |
| `js/viewer-text.js` | `07d3827f66bd1146f26a5283680fed9d2f71b072` |
| `js/viewer.js` | `460a9824f91d604c4e99b12925055f04d0aa4ede` |
| `package-lock.json` | `211c824125c20d83996852f7c38dad84985afe86` |
| `package.json` | `179c4eaabde965c700cd2e619c44f691141e4b37` |
| `public/sw.js` | `c07cc8a6a28d71794a4f36abc777a608ac8831e4` |
| `src/styles.css` | `ceba459496b9d1fbb251736407deca7f9a4ea24d` |
| `src/test-plan.js` | `e5f7015dcaf8082042108c1865034aba3980bf3f` |
| `test-plan.html` | `7274e8011357a9497c8fbdc89502ee5ac0587f84` |
| `tests/e2e/a11y.spec.mjs` | `fa16befcb76d85ecc16e5764f98b958e5e529216` |
| `tests/e2e/test-plan.spec.mjs` | `e6039253eb8f2cda3677d22ab121550cf4f51f63` |
| `tests/e2e/viewer-text.spec.mjs` | `64052cba5190d4a75de833eae97f38b2251b136e` |
| `tests/pwa-regression.test.mjs` | `d94180db645e5851f76a06df0f1da9e3a057be55` |
| `tests/viewer-text.test.mjs` | `70b7eb566c374ebad63dfb6c43ae89927f19841a` |

## 回報（只要這幾行）
```
第二十五階段 完成／停止｜PR #__
tree hash：相符／不符（不符時附上實際值與不符的檔案）
CI：成功／失敗／進行中（E2E __ passed，預期 212 passed、2 skipped）
問題或偏離：無／說明
```
CI 失敗時，另附失敗的測試名稱和 log 最後 30 行。
