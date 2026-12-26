# 第二十九階段交接（V4.8.0：製作表單）

- 基準：main 的 commit `11649a46e2d324b31418738f9b84e3f4a65e4580`（上傳 claude/ 資料夾後，main 會多出上傳的 commit，屬正常）
- 新分支：`feat/stage29-form-design`
- commit 訊息：`feat: V4.8.0 stage 29 add form fields to any PDF`
- 完成後分支的 tree hash：`ffd7754db75e8796af77d9e8188454fb9aeca041`

## 步驟
1. 從最新的 main 建立上面的新分支。
2. 把 `claude/files/` 底下 24 個檔案，依相同路徑複製到 repo（2 個是新檔，其餘覆蓋）。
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
| `Roadmap.md` | `81bb5318b98ba7be1cf936143203dd545dbfeec5` |
| `history.md` | `bfedc240f7fbe3979d521c6283a155a106203602` |
| `js/app.js` | `ef5e4fce22920b2044a6f1113c625d168c91c4ca` |
| `js/doc-state.js` | `bb0a9f1f5fda499ee21687991a89b5c63f41cf1d` |
| `js/fields-edit.js` | `d1c4e35cf280d23cfd7e1957fd5bffe68bb8141c` |
| `js/forms-edit.js` | `6fffe11de72f9fca637d919309597e7316af2060` |
| `js/forms-pdf.js` | `1ddc08d63eee69220a4554e244f2e2759d98967f` |
| `js/forms.js` | `7b86445ad4cfc29b0ace64310f713a3f232a389f` |
| `js/icons.js` | `a0f35ed28136fc3d52d5cfe0071eefc11a6ac8c2` |
| `js/notes-edit.js` | `b3d149ac0f3e1fd029c6e9ee1b09befb91d9d8ba` |
| `js/notes-pdf.js` | `f3abd46dbc6c1e69dad085bf984d579c0bec76d6` |
| `js/notes.js` | `94675519d76019b1fcb4b7020d1df65abb1e5dd9` |
| `js/organize-export-fix.js` | `8a93d380e2e0b7509862035db48de2051536315a` |
| `js/viewer.js` | `373537a2e54628610a701ef9dab459ffe42893c4` |
| `package-lock.json` | `41f764980e365fb682dd957ca4bf8b1430585e1d` |
| `package.json` | `7109abd56a5681fd446152eafbc7d8904fae6029` |
| `public/sw.js` | `a4fd65734fdda38fb6155c98f458a6f7c6cbb9db` |
| `src/styles.css` | `95a225df851f02c331c1e6801865b0960edddd70` |
| `src/test-plan.js` | `a9834ef0c4172dce6975605a474004daa2c8bc86` |
| `test-plan.html` | `43fb3b58b4f3df60254fcacacba64428da8825cf` |
| `tests/e2e/form-design.spec.mjs` | `74e52a3aa9c8d636911329b384f94165a9cdb935` |
| `tests/e2e/test-plan.spec.mjs` | `739ab283bc80dfed3c48497fef1e55aead5bc50c` |
| `tests/forms.test.mjs` | `47a2281362ae73b85e606a60c7061a2a486ebe31` |
| `tests/pwa-regression.test.mjs` | `416a31c6fd1f2c72e9cd23363ab5f4fdcd206741` |

## 回報（只要這幾行）
```
第二十九階段 完成／停止｜PR #__
tree hash：相符／不符（不符時附上實際值與不符的檔案）
CI：成功／失敗／進行中（E2E __ passed，預期 312 passed、2 skipped）
問題或偏離：無／說明
```
CI 失敗時，另附失敗的測試名稱和 log 最後 30 行。
