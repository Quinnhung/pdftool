# 第三十階段交接（V4.9.0：比較兩份 PDF、CI 分組執行）

- 基準：main 的 commit `ffa802f7c0b725d57b4024fe15d8f9d34eab5396`（上傳 claude/ 資料夾後，main 會多出上傳的 commit，屬正常）
- 新分支：`feat/stage30-compare`
- commit 訊息：`feat: V4.9.0 stage 30 compare two PDFs, run E2E in four parts`
- 完成後分支的 tree hash：`16db518c012a9c608ee667ac2aca1ae05466b0d1`

## 步驟
1. 從最新的 main 建立上面的新分支。
2. 把 `claude/files/` 底下 20 個檔案，依相同路徑複製到 repo（6 個是新檔，其餘覆蓋）。**例外**：`claude/files/ci.yml.txt` 要複製成 `.github/workflows/ci.yml`。
3. 用 `git hash-object` 逐一比對下表。
4. 在新分支上刪除整個 `claude/` 資料夾。
5. commit（用上面的訊息），確認 tree hash 相同。
6. 開 PR 到 main，等 CI 跑完再回報；超過 20 分鐘還沒結束就先回報。

### 如果沒有權限修改 `.github/workflows/ci.yml`
略過這一個檔案，其他照做，並在回報的「問題或偏離」寫「CI 檔未更新」。這時的 tree hash 應為 `0821bfcf124ee5d624b8e1019439b013133df9b5`。

## 限制
- 不要改 main、不要合併 PR、不要刪任何分支、不要自己修改檔案內容。
- SHA 或 tree hash 有任何不符，立刻停止並回報。

## 檔案與 blob SHA
| 檔案（在 `claude/files/` 底下） | blob SHA |
|---|---|
| `ci.yml.txt` → `.github/workflows/ci.yml` | `eadbadeb81fedc03f904a4f07d95c1c24311cb5b` |
| `Roadmap.md` | `f3d20101accffebcb820408e100903ec712163fb` |
| `history.md` | `3a68eeb6574822aedf32e73207cd3d99d8d48732` |
| `js/app.js` | `d75815da2c3aafd119d5cbf48594a62ab75ba173` |
| `js/compare-core.js` | `ff44cdaf9e6d5b2bde0ccf5730e162bf85b4d9a2` |
| `js/compare-worker.js` | `cc08e3959055d25a29598d6132e8b55867db0db2` |
| `js/compare-xlsx.js` | `1d8416ee92254e5d29c1d43825aed4a326bff201` |
| `js/compare.js` | `ed4fcd6acf5528ae8c321bf66d56110f9741e8e5` |
| `js/icons.js` | `d0a0067e058b6ddfaf74209396ac2783dde9bcab` |
| `js/save-file.js` | `ff938e0fbfcdab4ba6ddfef058b2fde6c67ff262` |
| `package-lock.json` | `4fe46814a25e817ea449fabf6d7a2273bcd7fb03` |
| `package.json` | `8cd8b14c701727b1c914eae7d8608076788f14fb` |
| `public/sw.js` | `7e0e052eb3f4ffb28a2cc4e56a2ca8539e9a20be` |
| `src/styles.css` | `1318340e2b6fe656e52e5f4af65dfd26cc314c5a` |
| `src/test-plan.js` | `8b5879beb9e83a6b3d9fd1f1254abf480fb293fd` |
| `test-plan.html` | `3d26aa13b2e8e429c368e6b6c694cfe41070385d` |
| `tests/compare.test.mjs` | `6c5a94b35b252506da4d7bc7d13ffe5841d0c102` |
| `tests/e2e/compare.spec.mjs` | `3b7503699bc2719d2789575716901d5fba834d29` |
| `tests/e2e/test-plan.spec.mjs` | `35e1e6588fc1a7ccb4e9087a636524fbdec3617c` |
| `tests/pwa-regression.test.mjs` | `fee7e70ebcf57151921d074f8de1b21cfcebeda4` |

## 回報（只要這幾行）
```
第三十階段 完成／停止｜PR #__
tree hash：相符／不符（不符時附上實際值與不符的檔案）
CI：成功／失敗／進行中（E2E 4 組合計預期 327 passed、3 skipped）
問題或偏離：無／說明
```
CI 失敗時，另附失敗的測試名稱和 log 最後 30 行。
