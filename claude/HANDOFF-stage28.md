# 第二十八階段交接（V4.7.0：標註第 2 包）

- 基準：main 的 commit `9966930d9b9377321b10e1fe69f4894d5ec849b7`（上傳 claude/ 資料夾後，main 會多出上傳的 commit，屬正常）
- 新分支：`feat/stage28-forms-notes`
- commit 訊息：`feat: V4.7.0 stage 28 fill in forms, sticky notes and a list of notes`
- 完成後分支的 tree hash：`67eb3a173e946d31737a4deb9285c57e30029a8e`

## 步驟
1. 從最新的 main 建立上面的新分支。
2. 把 `claude/files/` 底下 29 個檔案，依相同路徑複製到 repo（5 個是新檔，其餘覆蓋）。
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
| `Roadmap.md` | `8ae72d77fdd6b950e511793a04632d4c5f92042e` |
| `history.md` | `4923cad707e11e898d001716016e7cc9a91a1151` |
| `js/app.js` | `7e4c3748d9a1505bd46f22615babfa2f0188acb7` |
| `js/doc-state.js` | `74cc14c4e4217e39768defbb4d729af97fc7a74a` |
| `js/forms-edit.js` | `a0c3bde8839eb4372b6506dc8865c288ed17266a` |
| `js/forms-pdf.js` | `5fda66c67a1cfb63776d0b596cde41db48d47398` |
| `js/forms.js` | `d937ea0b87ea4456bda1b6ebb6f5bc1d18ace04e` |
| `js/icons.js` | `d7f05de1400be078ee7ccba63806f7f7ca6baa64` |
| `js/navigation.js` | `346bb967f33fb713e3f90dbeaa87815775f1f6dc` |
| `js/notes-edit.js` | `f6113936ab6e68d7a7263c6e343938b12a156061` |
| `js/notes-pdf.js` | `2bd2861e9a02d9c4a67a7ed49f06dd2b274b7bec` |
| `js/notes.js` | `594d519de602c93acb378c9f8c801199a1f3991e` |
| `js/organize-export-fix.js` | `b5a3a4c7ba728b56598a254bd9cfdfac3e165463` |
| `js/pipeline.js` | `d7591fc82499367a995fa21654fb31b9b6b7c762` |
| `js/viewer-print.js` | `c3537d5c3255c269748ef56b4ffb219e64aa15c7` |
| `js/viewer.js` | `45ac5d21f059db2b6c66647f3654c979c6cc7fb4` |
| `js/workspace.js` | `623bc8bd10535c1a9d8e104db78176dff246d717` |
| `package-lock.json` | `08d3ddfd63fd8c24f892b6e4e5ed649f2dbe4264` |
| `package.json` | `4be9d37d53ac7ff06c98030490053612915619c8` |
| `public/sw.js` | `a2f25d6cd74ea8ff719c257da94a7665be509615` |
| `src/styles.css` | `683817b1e863e777234378e093a2cd49c86c663b` |
| `src/test-plan.js` | `c04c41e79b0b73ce54f434574aeec1a20418b4e8` |
| `test-plan.html` | `e530c62cbc38252c2c2c5c73da89e8d8a3c94c2c` |
| `tests/e2e/forms.spec.mjs` | `be19019051f99fd469cba0f8f2bb879ad7a782a9` |
| `tests/e2e/notes.spec.mjs` | `5e092f901318a1c18837d904589033e3eda33a12` |
| `tests/e2e/test-plan.spec.mjs` | `4f761514ad33adeaecd6e7c1c4d5a317e167c563` |
| `tests/forms.test.mjs` | `8de09ea9e07decc856f1d20acb26f664f1eb96b4` |
| `tests/notes.test.mjs` | `f96205f481b44463194e99df1bb796759c2468fb` |
| `tests/pwa-regression.test.mjs` | `6e70c1dd5e8b00841513427f75d34576c19bb55f` |

## 回報（只要這幾行）
```
第二十八階段 完成／停止｜PR #__
tree hash：相符／不符（不符時附上實際值與不符的檔案）
CI：成功／失敗／進行中（E2E __ passed，預期 296 passed、2 skipped）
問題或偏離：無／說明
```
CI 失敗時，另附失敗的測試名稱和 log 最後 30 行。
