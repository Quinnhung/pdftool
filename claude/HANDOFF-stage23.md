# 第二十三階段交接（V4.2.1：裝好的 App 不能開 PDF 的修正）

- 基準：main 的 commit `12291a5ecd97ae2f243f9b613383471451ba1d4a`（上傳 claude/ 資料夾後，main 會多出上傳的 commit，屬正常）
- 新分支：`fix/stage23-app-manifest`
- commit 訊息：`fix: V4.2.1 stage 23 load the app manifest with credentials`
- 完成後分支的 tree hash：`0bca8eb6b62ec9dbb5277cfe87e1402b6d8ba843`

## 步驟
1. 從最新的 main 建立新分支。
2. 把 `claude/files/` 底下 10 個檔案，依相同路徑覆蓋到 repo（沒有新檔）。
3. 用 `git hash-object` 逐一比對下表。有一個不符就停止並回報，不要自己修改內容。
4. 在新分支上刪除整個 `claude/` 資料夾。
5. commit，確認 tree hash 相同，開 PR 到 main。

## 檔案與 blob SHA
| 檔案 | blob SHA |
|---|---|
| `Roadmap.md` | `9d8e1b29ece7b05ee9b1c4af2ef561fb7568394b` |
| `history.md` | `90b4524c8607f6c7a07193e4679203d66bda9e5e` |
| `index.html` | `5a271832b49ca6caf4c3cac86983d7eb39a3df04` |
| `js/app.js` | `b23a418ff62226573de31531282614f11f9d0184` |
| `package-lock.json` | `10429769d24b74a8c5de3a8438d07202e93ff774` |
| `package.json` | `a668825245c27a29f702f02d6432e5c86caa02a4` |
| `public/sw.js` | `334f9366a309ba4f62e9b5ebaeea069735370af6` |
| `test-plan.html` | `c06c3816a3189b5bc41fd585f54f8667a779af68` |
| `tests/e2e/test-plan.spec.mjs` | `97ab31191e4f741abd4167658adaf819b9d3387b` |
| `tests/pwa-regression.test.mjs` | `5672c1de64024467760c25e7de1a48d4b6fdf2db` |

## 預期結果
- 單元測試 47 項通過，E2E 156 passed。
