# 第二十四階段交接（V4.3.0：檢視第 1 包）

- 基準：main 的 commit `a36e03c21901391909e5a902591db41a24e0a758`（上傳 claude/ 資料夾後，main 會多出上傳的 commit，屬正常）
- 新分支：`feat/stage24-viewer`
- commit 訊息：`feat: V4.3.0 stage 24 read the document in a viewer first`
- 完成後分支的 tree hash：`fe71f94b1a681c10734e218af406c9116c4645a6`

## 步驟
1. 從最新的 main 建立新分支。
2. 把 `claude/files/` 底下 20 個檔案，依相同路徑複製到 repo（3 個是新檔，其餘覆蓋）。
3. 用 `git hash-object` 逐一比對下表。有一個不符就停止並回報，不要自己修改內容。
4. 在新分支上刪除整個 `claude/` 資料夾。
5. commit，確認 tree hash 相同，開 PR 到 main。

## 檔案與 blob SHA
| 檔案 | blob SHA |
|---|---|
| `Roadmap.md` | `f84a0c5baa81890e155f30c80ad07ac6874b9863` |
| `history.md` | `99539c21e6df8528b98b5ec690eed872372e8f7c` |
| `index.html` | `0f330c3ce26da6508ae7d4594b5035d73ca24ddd` |
| `js/app.js` | `d71e0a496ffe65466f43499a7f7257175a0fe548` |
| `js/core.js` | `a1190ce9c7f85527e7b48d9910e7ec23bf000608` |
| `js/doc-state.js` | `798601d9da51f1f18f553c0d8185708525b3acbc` |
| `js/icons.js` | `5875075f29f92653a28d25696c78305654af5548` |
| `js/viewer.js` | `b63b4277c93f63499619af22021e28d67891ddcf` |
| `js/workspace.js` | `281f6db78523fce106a0763281878aee1330e338` |
| `package-lock.json` | `f024de38dbedb6b02bed703ada8aaad5626cd512` |
| `package.json` | `6eaaecaeb7e63c5537dbf634b0c87eb68ead1348` |
| `public/sw.js` | `737022247049b21b90b398834836dab78aac76a6` |
| `src/styles.css` | `d27ed23631f55e498a2b04138e9853bb63b392e4` |
| `src/test-plan.js` | `d8b0b89f821b9d0e83208e4fd6e1fa22489f18ef` |
| `test-plan.html` | `63015e8760eba390c558ebcb846a91476577c5f0` |
| `tests/e2e/a11y.spec.mjs` | `88ed451c5beccecf31e22cec070f70bc229c376d` |
| `tests/e2e/file-launch.spec.mjs` | `07b38dc414166bb2cc38369907bb19c729dcbc57` |
| `tests/e2e/test-plan.spec.mjs` | `1d7944f7814353dfc772389ec41ba76e12643dfd` |
| `tests/e2e/viewer.spec.mjs` | `73d7a8d7d6f0917b62168c11507dda8a8584cb63` |
| `tests/pwa-regression.test.mjs` | `e6d076aabdd18011b49d82f6cdede6971df48b13` |

## 預期結果
- 單元測試 47 項通過，E2E 186 passed。
