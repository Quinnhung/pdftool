# 第三十一階段交接（V4.9.1：詳細說明、使用手冊、技術交接文件、整理 repo）

- 基準：main 的 commit `f36beb8dad479c4119d961add3e05ca3fed0d546`，tree `16db518c012a9c608ee667ac2aca1ae05466b0d1`（上傳 claude/ 資料夾後，main 會多出上傳的 commit，屬正常）
- 新分支：`chore/stage31-docs-cleanup`
- commit 訊息：`chore: V4.9.1 stage 31 guide, manual, handover document and repo cleanup`
- 完成後分支的 tree hash：`11cef21e23ef728e7f8347d6eeae9a6d5c80a016`
- 內容：84 個檔案（63 個新檔，其餘覆蓋），刪除 9 個舊檔。其中有 WebP 圖片和一個 PDF，**不要讀出內容再寫回**，只用 blob SHA。

## 做法 A（建議，不用複製檔案）
`claude/files/` 裡的檔案已經在 repo 裡，它們的 blob SHA 和下表相同，直接引用就好。
1. 用 Git Data API「Create a tree」，參數就是 `claude/tree.json` 的完整內容（`base_tree` 是上傳前的 tree，所以結果不會有 `claude/`；`sha` 為 null 的是要刪除的檔案）。
2. 回傳的 tree SHA 必須等於上面的 tree hash。不同就停止並回報。
3. 「Create a commit」：訊息用上面那一行，tree 用這個 SHA，parent 是目前 main 的最新 commit。
4. 建立新分支指向這個 commit，開 PR 到 main。

## 做法 B（不能用 Git Data API 時）
1. 從最新的 main 建立上面的新分支。
2. 把 `claude/files/` 底下 84 個檔案，依相同路徑放到 repo，並逐一比對下表的 blob SHA。
3. 刪除「要刪除的檔案」，再刪除整個 `claude/` 資料夾。
4. commit（用上面的訊息），確認 tree hash 相同，開 PR 到 main。

兩種做法都等 CI 跑完再回報；超過 20 分鐘還沒結束就先回報。

## 限制
- 不要改 main、不要合併 PR、不要刪任何分支、不要自己修改檔案內容。
- SHA 或 tree hash 有任何不符，立刻停止並回報。

## 要刪除的檔案（9 個）
- `OLD/index.html`
- `PDFOCRRoadmap.md`
- `Roadmap.md`
- `TEST_PLAN.md`
- `UI_STATE_MATRIX.md`
- `docs/V3.0.1-performance-check.md`
- `docs/V3.0.1-validation.md`
- `js/organize-export-fix.js`
- `tests/e2e/organizer-export.spec.mjs`

最後兩個是改名：新檔案是 `js/build-pages.js` 和 `tests/e2e/build-pages.spec.mjs`，已經在下表。

## 檔案與 blob SHA（在 `claude/files/` 底下，路徑相同）
| 檔案 | blob SHA |
|---|---|
| `README.md` | `8280c4c7b4f5e2b159142a026ede7f704c551aeb` |
| `doc/HANDOVER.md` | `e850f2cc5d82f8f8bb30608be065d48d5ae50125` |
| `doc/manual/manual.css` | `515e19581ee363fcc4ee5cbce372aadb54108ff5` |
| `doc/manual/manual.html` | `7d68ab85db15aa8d0787f3685d4cba8e27d7b43e` |
| `guide/guide.css` | `efe9c3c6332f7df1d6f2b581fd6bff5f7e77ba37` |
| `guide/guide.js` | `988c8eae37fdad9fea639003294d313bc115aa90` |
| `guide/img/app-install.svg` | `b189d71e4058536b56294c76b7f3020a476f0cdd` |
| `guide/img/case-excel.webp` | `1f749b4ed728ec2d2c4a43debf122d19d3ae62f0` |
| `guide/img/case-form-after.webp` | `e347381503ca1cdc008efebfb441083777cc76ca` |
| `guide/img/case-form-before.webp` | `abd633cdb6f33d4410dd0c92224184ecb0113df5` |
| `guide/img/case-merge-1.webp` | `3855b85b37675e11f41bc48300ba2657faec31b5` |
| `guide/img/case-merge-4.webp` | `245831242d5d57d5062adf5575c39c8c0ece94e4` |
| `guide/img/case-photos.webp` | `a2e908aa24c48dd6c589736aa3f50ac962ddd4ce` |
| `guide/img/case-sign.webp` | `1c6987e51199333acf1734feacac3162fd893c3c` |
| `guide/img/cmp-excel.webp` | `284db4acfd49346f049d5cb4dce92dad3902765f` |
| `guide/img/cmp-pick.webp` | `83f6c1fecb4f8b5abf401f0f1be441f952ee6028` |
| `guide/img/cmp-result.webp` | `f01dd7e8a29f12ddb2e461ab6347b14a99e62b3e` |
| `guide/img/cover.webp` | `9881feb6ae974a676b8aeb3733827632f57a9388` |
| `guide/img/form-fill.webp` | `95f3020e9001802902961b57f373d78e0f8d74f6` |
| `guide/img/form-make.webp` | `b09684d1f63dedee8521b421f149b48bd85718a7` |
| `guide/img/form-set.webp` | `dabc92795869c2b8cb79cb7314ed27ca90f8c7db` |
| `guide/img/home.webp` | `0f3ded28bf4caf4ebc7f5641152fb99ee0e54f64` |
| `guide/img/notes-bar.webp` | `d998bf7a5677b59e23883562f6f648dc0e3dbf16` |
| `guide/img/notes-memo.webp` | `dfa70ca713c50de269f1f2b3e16af887cc1704bf` |
| `guide/img/notes-text.webp` | `b0d5d522d824ea3102e3306f63f9a8ffad27fc27` |
| `guide/img/notes.webp` | `c92a82deece31d1e448f464e039b54d57342fd21` |
| `guide/img/op-crop.webp` | `d4c2e9b6b79d4c674bbc6260f50945781dc1bfe3` |
| `guide/img/op-number.webp` | `3efe41b4cbf564b41a7c37686174df3601c05d78` |
| `guide/img/op-size.webp` | `a9b03de0cafacb8ffa3eb71c6b3b3d1d8eec1ede` |
| `guide/img/op-stamp.webp` | `7f56126ebab12dc2064be7cf39ffca432086c384` |
| `guide/img/op-text.webp` | `104245cddfc99cad3a0478af75bee561201d4677` |
| `guide/img/ops-list.webp` | `51ff1850c82a4aacda9dbb59ee5c1a70ea0b2740` |
| `guide/img/organize.webp` | `8f08797764f42b28f99af67893a18651d2d72fa8` |
| `guide/img/out-image.webp` | `bde5cef650911c68b602c46a644eba28829268bc` |
| `guide/img/out-pdf.webp` | `a4097c0b27dc099085248fedc98be4d31280e297` |
| `guide/img/out-photo.webp` | `d05d85c1e8af86aa4c499811d7bfca5b14c77802` |
| `guide/img/out-split.webp` | `af43cbd9321509d93202566c0d25bbde04d48922` |
| `guide/img/out-text.webp` | `0f3d9998fb6f22cbd0b214c5bb2c1cb018d18430` |
| `guide/img/pages-bar.webp` | `de3e9b6c251ff486083718531ff563ea33cd03b9` |
| `guide/img/phone-cmp-one.webp` | `ffa7762e9561f62cbd9285993f3d1fa61aa9d19f` |
| `guide/img/phone-notes.webp` | `7836975271246a950ad6554173eab9a92918c1dd` |
| `guide/img/phone-out.webp` | `c28829e801030d0e4e7ab3dc9bfa665b86ae2f96` |
| `guide/img/phone-pages.webp` | `d6f9559d9fdc626961d630830f2f19ac9ad2eccd` |
| `guide/img/shots.json` | `141315c5874922700c2f666b16261f0c3b0206c3` |
| `guide/img/side-notes.webp` | `ebc80d290641add33c277df015dbaeb1c11a5f59` |
| `guide/img/side-outline.webp` | `4478736ea12659a9cd4a8ce3ac7f4c809d18bf3d` |
| `guide/img/sign.webp` | `90f346042b204db04ae788f02fa0c7f333b8c3ff` |
| `guide/img/view-find.webp` | `8a1d7409af3fae1eba1372b39fb86c5a2af2a278` |
| `guide/img/view.webp` | `8412fd79c05b7b73be1563fac001911593356538` |
| `guide/index.html` | `eda13632847f2ea3959ed5b248e445d604984ec4` |
| `guide/manual.json` | `ec9585554d817738fea27e5740083a16210c9798` |
| `history.md` | `04fc72640fed151b3b814a725ea48805ae525ec3` |
| `js/app.js` | `d9e17e9382a9d269bd31a038b53a505f86592a53` |
| `js/build-pages.js` | `0c23fb338f48a1bfaba009f09f4972f6d0a36553` |
| `js/core.js` | `ce97921d7d7785a4b387cffde9d3b111cde8b935` |
| `js/pipeline.js` | `211e9eaf58335d022df3496a1ef0617c04c29f9a` |
| `package-lock.json` | `78a8bb1669437bc6a7f374aac4e8fd88019ae19f` |
| `package.json` | `3a28d61359eced7ee861c9a7ce8dd40c684f33ab` |
| `public/_headers` | `860f0c8719ba8e629c63e476293fe112c42b17ec` |
| `public/guide/pdf-workspace-manual.pdf` | `3135df78e57bdb7fa21b89cd4f3a1c77a91a2291` |
| `public/guide/theme.js` | `b3e3e59cf09e8a7329a811940de006258317ba66` |
| `public/sw.js` | `78a6eb36c24011eb88b89f87ea5f93e3413c87af` |
| `scripts/check-bundle.mjs` | `2f6555c248465a6ddcde0b98b8eac2dbe18ae2ab` |
| `scripts/manual/images.mjs` | `ca0dff0198f8a6b2828e822af6455c5a4d95569e` |
| `scripts/manual/pdf.mjs` | `09a931b3f97104f0706b97e8e9d851dad9160bb8` |
| `scripts/manual/plain-text.mjs` | `d1dbf4c8cf2ddc21efc2e3f6ffdc6e49ded223f5` |
| `scripts/manual/samples.mjs` | `c6692dcc51e210830fe7ec1f6280044a40970204` |
| `scripts/manual/studio.mjs` | `504ec8a9ec07c1093c820f7c3c501601d96ba2a7` |
| `src/pdf-engine.js` | `3460ba96b18cfdbd71bbf9bffa24698c11fb0eca` |
| `src/styles.css` | `46e560016d35ec67c1b6930801163cc6b3d8c871` |
| `src/test-plan.js` | `b3cf5ff9393a82db532eb4f9d0a52831a3ee1459` |
| `src/tokens.css` | `0d835b84431229d29d8c08d2b8945b793580a6b3` |
| `test-plan.html` | `6b5c65a3e583ff921026fc5c35987d7f3e9f9f8b` |
| `tests/core.test.mjs` | `f2f4ca215ac98558e97eb3b9b3838c485af1caef` |
| `tests/e2e/app.spec.mjs` | `21ae6b01c21db3987d0d64a929172504f3a83f93` |
| `tests/e2e/build-pages.spec.mjs` | `28f539fa19cc2d819fcd868ee4dc8d6a137f77d5` |
| `tests/e2e/guide.spec.mjs` | `b8ffddb5a1881c61bebaa13c6c40183aaba83010` |
| `tests/e2e/outputs.spec.mjs` | `2d06298fa33615b8669b873b834c4f67f312a06d` |
| `tests/e2e/test-plan.spec.mjs` | `a1b63e5f8e64cf031a10eaeaa5e391efa25326ef` |
| `tests/e2e/tools-geometry.spec.mjs` | `717275ece95dc8cc12b742a86a461c072f47ec23` |
| `tests/guide.test.mjs` | `6223b556f76fadcb445f338774d69d1368846b17` |
| `tests/pwa-regression.test.mjs` | `a77dd7e5c850c09c73882b4d0dd390f44b8bf46e` |
| `tests/tool-regression.test.mjs` | `e2e22a9162f3e52537d552a12594fce8b186de6f` |
| `vite.config.js` | `8e3ae2e023c6babf2a5e59f290407f88294c4c6b` |

## 回報（只要這幾行）
```
第三十一階段 完成／停止｜PR #__｜做法 A／B
tree hash：相符／不符（不符時附上實際值與不符的檔案）
CI：成功／失敗／進行中（單元測試 89 項；E2E 4 組合計預期 335 passed、3 skipped）
問題或偏離：無／說明
```
CI 失敗時，另附失敗的測試名稱和 log 最後 30 行。
