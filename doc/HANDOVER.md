# 技術交接文件

給之後要修改這個網站的人看，包含幾個月後的自己。最後一節〈[給接手的 AI](#12-給接手的-ai)〉是寫給 AI 讀的，人可以跳過。

對應版本：V4.11.2。功能怎麼用見[詳細說明](https://pdfs.w.yuai.us/guide/)，每一版改了什麼見 [history.md](../history.md)。

**要找什麼**

| 想做的事 | 看哪裡 |
| --- | --- |
| 弄懂整個系統 | [1. 概觀](#1-概觀)、[3. 資料怎麼流動](#3-資料怎麼流動) |
| 找某個功能的程式在哪個檔案 | [4. 模組對照表](#4-模組對照表) |
| 動手改之前 | [5. 改之前要知道的規則](#5-改之前要知道的規則) |
| 常見的修改怎麼做 | [6. 常見修改](#6-常見修改) |
| 測試 | [7. 測試與 CI](#7-測試與-ci) |
| 發佈新版 | [8. 發佈新版的步驟](#8-發佈新版的步驟) |
| 改說明或手冊 | [9. 說明和使用手冊](#9-說明和使用手冊) |
| 網站、離線、App 出問題 | [10. 部署、離線與 App](#10-部署離線與-app) |

---

## 1. 概觀

純前端網站，沒有後端、資料庫或帳號。使用者的檔案只在他的瀏覽器裡處理。

| 項目 | 內容 |
| --- | --- |
| 正式站 | <https://pdfs.w.yuai.us>，Cloudflare Pages |
| 程式碼 | GitHub `Quinnhung/pdftool`（公開），`main` 就是正式站 |
| 語言 | 原生 JavaScript 模組，沒有使用 React 之類的框架，也沒有 TypeScript |
| 建置 | Vite 7 |
| 主要套件 | `pdfjs-dist` 6（讀取、顯示）、`pdf-lib` 1.17（產生、修改）、`jszip`（ZIP、Excel）、`sortablejs`（拖曳排序） |
| 測試 | `node --test` 單元測試、Playwright 瀏覽器測試、axe 無障礙檢查 |
| 頁面 | `/` 工作台、`/guide/` 詳細說明、`/test-plan` 人工驗收清單 |

產品定位是「用最少步驟完成 PDF 工作」：一份文件、四個步驟（放進來、整理頁面、加工、輸出），再加上檢視（含標註、遮蔽、表單）和比較。

## 2. 資料夾

```
index.html            工作台的入口（外框和標題列）
js/                   工作台的程式，每個檔案一種功能
src/                  入口 main.js、樣式 styles.css、顏色 tokens.css、套件的載入、start-over.js（載入失敗時重新下載）
guide/                詳細說明的網頁：index.html（內容）、guide.css、guide.js、img/（圖片）
doc/HANDOVER.md       這份文件
doc/manual/           簡報版手冊的原始檔（HTML、CSS）
public/               原樣複製到網站：Service Worker、安全標頭、App 設定、圖示、手冊 PDF
scripts/              site-files.mjs（離線要存的檔案清單）、check-bundle.mjs（建置後檢查）、manual/（拍圖片、做手冊 PDF）
tests/                單元測試；tests/e2e/ 瀏覽器測試
test-plan.html        人工驗收清單，內容在 src/test-plan.js
history.md            變更歷程
.github/workflows/    CI
wrangler.toml         Cloudflare Pages 的輸出資料夾
```

## 3. 資料怎麼流動

```mermaid
flowchart LR
  A[放進檔案<br>readFiles] --> B[state.docs<br>檔案與頁面]
  B --> C[buildPages<br>組成一份 PDF<br>旋轉、鏡像<br>遮蔽頁轉成影像]
  C --> D[加工<br>裁切→尺寸→浮水印→頁碼]
  D --> E[輸出<br>多頁一張、壓縮、拆分]
  E --> F[addNavigation<br>放回目錄、連結<br>標註、表單欄位]
  F --> G[清除文件資訊] --> H[saveFile<br>另存新檔或下載]
  D -.同一套計算.-> I[縮圖、預覽、檢視]
```

**預覽、縮圖、檢視和下載用同一套計算**（`js/pipeline.js` 的 `processPages`）。這是整個設計最重要的一點：畫面上看到什麼，下載就是什麼。

所有狀態放在 `js/core.js` 的 `state`：

```js
state.docs     = [{ file, name, count, pages: [page, …] }]   // 每個放進來的檔案
page           = { id, file, sourceIndex, rotation, mirror, keep,   // keep:false 是「排除」
                   notes?, fill?, mine? }                    // 標註、填寫的內容、欄位已改成自己的
state.ops      = { pagenum: { on, settings }, … }            // 加工；opsOrder 是清單上的順序
state.output   = OUTPUT_DEFAULTS 的內容                       // 輸出的所有選項
state.view     = 'edit' | 'view'                             // 編輯或檢視
state.undo/redo                                              // 整份 docs 的快照，最多 100 步
```

- `page` 記住來源檔和第幾頁，**不存 PDF 內容**。每次輸出都從原檔重做，所以原檔不會被改壞，畫質也不會越做越差。
- `places` 是貫穿後半段的資料：每一頁最後落在輸出的哪一張、用什麼矩陣換算座標。目錄、連結、標註和表單欄位都靠它放回正確的位置。格式見 `js/navigation.js` 開頭。
- 標註存在 `page.notes`，表單的填寫內容存在 `page.fill`，所以旋轉、排序、複製、復原都會自動跟著走。標註的格式見 `js/notes.js` 開頭。

## 4. 模組對照表

`js/` 底下的檔案開頭都有英文註解，說明它負責什麼。

**外框與共用**

| 檔案 | 負責 |
| --- | --- |
| `app.js` | 首頁、深色模式、「說明」、拖放檔案、切換檢視和編輯、從 Windows 開檔；其他畫面都由它按需載入 |
| `core.js` | `state`、復原、錯誤訊息的中文化（`humanError`）、提示訊息、開啟 PDF 和密碼 |
| `update.js` | 把網站存到使用者的裝置、「說明」裡的「檢查更新」、換成新版。搭配 `public/sw.js`，見[第 10 節](#10-部署離線與-app) |
| `doc-state.js` | 判斷有沒有未下載的修改、關掉視窗前的提醒、執行下載 |
| `protection.js` | 判斷原檔有沒有密碼或數位簽章，下載前後用來提醒 |
| `save-file.js` | 另存新檔、檔名加「_修改」 |
| `pdf-geometry.js` | 旋轉、鏡像、裁切框的座標換算，全站共用 |
| `icons.js` | 圖示 |

**整理頁面、加工、輸出**

| 檔案 | 負責 |
| --- | --- |
| `workspace.js` | 頁面縮圖、選取、排序、操作列、底部的下載列 |
| `panel-ops.js` | 加工的清單、編輯視窗和預覽 |
| `panel-output.js` | 輸出面板 |
| `pipeline.js` | **從頁面到下載檔的所有步驟** |
| `build-pages.js` | 把選好的頁面組成一份 PDF，也負責每張紙放 2 或 4 頁；有遮蔽的頁面在這裡就變成影像 |
| `redact.js` | 遮蔽的規則：哪些頁面有黑框、同名欄位、同一頁的複本、下載前的檢查。開頭有兩個開關，見[第 5 節](#5-改之前要知道的規則)的「遮蔽」 |
| `redact-pdf.js` | 讓其他頁面不會把遮蔽頁的字型、圖片等內容一起帶進下載檔 |
| `ops.js` | 五種加工的名稱、預設值、套用順序 |
| `pagenum.js`、`watermark.js`、`size.js`、`crop.js`、`metadata.js` | 五種加工各自的計算 |
| `compress.js`、`split.js`、`text-extract.js`、`extract-images.js` | 壓縮、拆分、抓文字、取出內嵌圖片 |
| `photo.js` | 照片轉正、縮小、移除隱藏資訊 |
| `navigation.js` | 把目錄、連結放回輸出檔，並清掉已刪除頁面的殘留內容 |

**檢視、標註、表單**

| 檔案 | 負責 |
| --- | --- |
| `viewer.js` | 連續捲動、縮放、側邊欄、搜尋、選取文字 |
| `viewer-text.js`、`viewer-print.js` | 搜尋的比對、列印 |
| `notes.js` | 標註的資料格式和畫法 |
| `notes-edit.js` | 標註工具列，在頁面上畫、選取、移動、修改 |
| `notes-pdf.js` | 標註寫進 PDF |
| `sign.js` | 簽名視窗 |
| `forms.js`、`forms-edit.js`、`forms-pdf.js` | 表單欄位的讀取、填寫、寫進 PDF |
| `fields-edit.js` | 製作表單欄位 |

**比較兩份 PDF**：`compare.js`（畫面）、`compare-core.js`（比對，在 `compare-worker.js` 裡執行）、`compare-xlsx.js`（Excel）。和工作台的文件完全分開。

## 5. 改之前要知道的規則

這些都踩過坑，改動時請保留。

**資料**

1. **標註清單和填寫內容不能就地修改**，每次都換一份新的（`page.notes = [...]`、`page.fill = {...}`）。復原和「有沒有未下載的修改」都靠判斷是不是同一份。
2. 會改變文件的動作，先呼叫 `checkpoint()` 再改，才能復原。加工和輸出的設定不列入復原，這是刻意的。
3. 加工的套用順序固定（`APPLY_ORDER`）：裁切、頁面尺寸、浮水印、頁碼。清除文件資訊最後才做。
4. 座標一律透過 `pdf-geometry.js` 換算。PDF 的頁面可能本身就帶旋轉（`/Rotate`）或裁切框，直接用寬高計算一定會錯。

**PDF 套件**

5. pdf.js 會把傳進去的 `ArrayBuffer` 拿走，同一份資料還要用的話，先 `.slice()` 再傳給 `openPdf()`。
6. pdf.js 的文件用完要呼叫 `closePdf()`，否則記憶體不會釋放。
7. pdf-lib 不能嵌入完全空白的頁面，要先補一段空內容（見 `notes-pdf.js` 的 `flattenAnnotations`）。
8. pdf-lib 複製頁面時，表單和目錄會掉，也可能把連結指到的「已刪除頁面」一起帶進來。所以最後才由 `addNavigation` 重建目錄、連結和欄位，再用 `removeLeftovers` 清掉殘留。
9. PDF 內建的字型沒有中文字。中文頁碼和標註文字是畫成圖片，標註另外加一層看不見的文字，才能搜尋和複製。
10. 有些 PDF 用外觀相同的「部首」字元代替一般中文字（⽉、月）。凡是比對文字，都要先經過 `foldRadicals()`。
11. 裁切和頁面尺寸的「填滿紙張」只是改變可見範圍，內容還在檔案裡，頁面轉成影像才會真的去掉。所以有裁掉內容時（`cutsOff()`），壓縮後就算變大，也不能改回原始品質的版本。不要把裁切說成刪除。
12. 下載的一定是新的檔案，原檔的密碼和數位簽章都留不住。這件事要讓使用者知道，提醒的文字在 `panel-output.js` 的 `outputNotes()` 和 `pipeline.js` 的 `runExport()`。

**遮蔽**

遮蔽的承諾是「下載的檔案裡找不到黑框下面的內容」。改到輸出的任何一段，都要想一下遮蔽頁的內容會不會從別的地方跑出來，並執行 `tests/redact.test.mjs`。

- 黑框是 `page.notes` 裡的 `redact`，但不會寫成標註。`buildPages` 把整頁畫成 200 DPI 的影像、把黑色填進像素，後面的加工和輸出拿到的都是這張影像。黑色比畫的框四邊各大 2 pt。照片頁也會重新編碼。
- 遮蔽頁的連結、便利貼和欄位都不放回去；同一個檔案裡同名的欄位會清空（`withoutHidden`）。只要有遮蔽，目錄整份不放，文件資訊一定清除。
- PDF 的頁面常共用同一份資源清單，複製第 3 頁可能把只在第 2 頁出現的圖片帶進來。所以複製之前先把清單減到每頁真的用到的（`redact-pdf.js`）；看不懂內容、減不了的頁面，也轉成影像。
- PDF 和拆分在交出去之前會重新打開檢查：遮蔽頁不能有文字、標註或欄位，不通過就不給下載（`checkResult`）。加工加上去的頁碼和浮水印文字不算。每張紙放 2 或 4 頁時，和其他頁拼在同一張的不檢查。
- `js/redact.js` 開頭的兩個開關：`REMOVE_OUTLINE`（有遮蔽就不放目錄）、`CHECK_RESULT`（交出去之前檢查）。改成 `false` 就會關掉。
- 縮圖、預覽和檢視用 `redact:false`，只把黑框畫在上面，不必每次轉影像。**要交給使用者的檔案不能用這個選項。**
- 已知的殘留：其他頁和遮蔽頁共用同一個內嵌字型時，從字型可以看出整份文件用過哪些字，但看不出順序和內容。

**網頁**

13. 安全標頭（CSP）不允許行內 `<script>`，也不允許從其他網站載入任何東西。新的程式一定要放成檔案。
14. 首頁只載入外框，PDF 套件和工作台按需載入。`scripts/check-bundle.mjs` 會擋下不小心變成一開始就載入的情況。
15. `localStorage` 有時不能用（無痕視窗、公司政策），讀寫都要包在 `try/catch` 裡。目前的項目：`qpdf-theme`、`qpdf-side`、`qpdf-signs`、`qus-pdf-watermark-presets-v1`、`pdfToolTestPlan`、`qpdf-redact-tip`（遮蔽的說明看過了）。改名稱會讓使用者存的東西不見。`sessionStorage` 有 `qpdf-updated` 和 `qpdf-again`。
16. 給使用者看的錯誤一律是中文，並說明可以怎麼做。套件丟出來的英文錯誤在 `humanError()` 統一轉換。
17. 寬度 1023px 以下算手機和平板：加工和輸出改成從下方打開的面板，標註工具移到底部。
18. 網站的每個檔案都會存到使用者的裝置（約 8 MB，上限設 10 MB，`check-bundle.mjs` 會檢查）。不存的只有手冊 PDF、授權文字和驗收清單，規則在 `scripts/site-files.mjs`。加入大檔案之前先想一下要不要存。

**比較**

19. 忽略空白時，切詞之前要把英文字之間的空白放回去（`spaced()`），否則整句英文會被當成一個字，改一個字就整句標成不同。

## 6. 常見修改

**改畫面上的文字**：在 `js/` 搜尋那句話，直接改。改完也要看說明和手冊有沒有寫到。

**改顏色**：`src/tokens.css`，淺色在 `:root`、深色在 `.dark`，工作台和詳細說明共用。改完執行瀏覽器測試，axe 會檢查對比夠不夠。

**改預設值**：輸出在 `js/core.js` 的 `OUTPUT_DEFAULTS`；加工在 `js/ops.js` 的 `OP_DEFAULTS`；浮水印在 `js/watermark.js` 的 `WATERMARK_DEFAULTS`。

**新增一種加工**
1. 新檔案寫計算：輸入 PDF 的 bytes，輸出處理後的 bytes。
2. `js/ops.js`：加進 `OP_TYPES`、`OP_LABELS`、`OP_HINTS`、`OP_DEFAULTS`、`APPLY_ORDER`、`opSummary()`、`applyOp()`；頁面大小或位置會變的話，`opPlaces()` 也要處理，否則連結和標註會跑掉。
3. `js/panel-ops.js`：加上編輯視窗的欄位。
4. 測試：`tests/e2e/ops.spec.mjs`。

**新增一種輸出**：`js/panel-output.js`（選項）、`js/pipeline.js` 的 `runExport()`、`downloadLabel()`、`opsApply()`。

**新增一種標註**：`js/notes.js`（格式、畫法、名稱）、`js/notes-edit.js`（工具列和操作）、`js/notes-pdf.js`（寫進 PDF）。

**升級套件**：一次升一個，每次都跑完整測試。`pdfjs-dist` 升級時特別注意 `vite.config.js` 複製的資源（`cmaps`、`standard_fonts`、`wasm`、`iccs`）和 `src/pdf-engine.js` 的載入路徑。

## 7. 測試與 CI

```bash
npm test                                    # 單元測試
npm run test:e2e                            # 瀏覽器測試，電腦版和手機版各跑一次
npx playwright test tests/e2e/ops.spec.mjs  # 只跑一個檔案
npx playwright test --project=chromium      # 只跑電腦版
npm run build && node scripts/check-bundle.mjs
```

- **離線和更新只能用建置後的網站測**，開發用的網站（`npm run dev`）不會存任何東西。`tests/e2e/offline.spec.mjs` 會自己建置兩個版本，用 `tests/e2e/site.mjs` 模擬 Cloudflare Pages，包含真人檢查的畫面。真人檢查有兩種模擬：全部擋，或只擋網頁。標頭和找不到檔案時的回應，照 `_headers` 和 `404.html` 模擬。

- 目前單元測試 111 項、瀏覽器測試 404 項。PDF 的輸出用 pdf.js 重新讀取，核對文字位置、頁面尺寸和欄位，不只檢查「有下載」。
- 遮蔽的單元測試（`tests/redact.test.mjs`）在 Node 裡用 `tests/canvas-page.mjs` 代替瀏覽器的畫布，真的產生下載檔，再把每一段資料解壓縮來找假的個資。
- 測試用的 PDF 由 `tests/e2e/helpers.mjs` 產生，repo 裡沒有真實文件。**這個 repo 是公開的，不要放進公司文件或個人資料。**
- CI（`.github/workflows/ci.yml`）分成 `checks`（單元測試、建置）、`e2e`（四組同時跑，最長一組約 6 分鐘）和 `build`（全部通過才會綠燈）。**看 `build` 就好。**
- 自動測試蓋不到的（印表機、Windows 開檔、手機觸控）列在正式站的 `/test-plan`，改到相關功能時照著勾一次。

## 8. 發佈新版的步驟

1. 從最新的 `main` 建立分支。
2. 改程式，補上或修改測試。
3. 更新版本，只有兩處：
   - `npm version 4.11.3 --no-git-tag-version`（會改 `package.json` 和 `package-lock.json`；畫面上的版本、離線存的版本都從這裡來）
   - `history.md` 最上面加一段
4. 畫面或功能有變：更新說明和手冊，見下一節。
5. 執行單元測試、建置和瀏覽器測試。
6. 開 PR，等 `build` 綠燈，合併到 `main`。Cloudflare Pages 會自動上線，通常幾分鐘。
7. 上線後打開網站，按「說明」→「檢查更新」，確認換成新的版本號。**版本號一定要改**，沒有改的話，「檢查更新」會說已經是最新版。

要退回上一版：在 GitHub 把那個 PR 按 Revert，再合併；或在 Cloudflare Pages 的部署清單選舊的部署，按 Rollback。使用者的裝置會像一般更新一樣換回舊版。

## 9. 說明和使用手冊

三個地方，內容要一致：

| 內容 | 檔案 |
| --- | --- |
| 「說明」視窗（重點） | `js/app.js` 的 `openHelp()` |
| 詳細說明 | `guide/index.html`。目錄、搜尋和圖片上的編號由 `guide.js` 產生，不用手動維護 |
| 簡報版手冊 | `doc/manual/manual.html`，產生 `public/guide/pdf-workspace-manual.pdf` |

```bash
npm run manual:images              # 打開工作台，重拍全部圖片（約 2 分鐘）
npm run manual:images -- notes     # 只重拍某一張所在的那一組
npm run manual:pdf                 # 產生手冊 PDF，並更新 guide/manual.json（章節→頁碼）
```

- 圖片都是程式操作工作台拍下來的（`scripts/manual/images.mjs`），範例文件在 `samples.mjs`，內容全部虛構。畫面改了就重拍，不要手動截圖。
- 圖片上的紅圈編號不在圖裡，位置記在 `guide/img/shots.json`，由網頁和手冊疊上去。編號的順序和說明文字的順序必須相同，`tests/guide.test.mjs` 會檢查數量。
- 做手冊需要電腦上有中文字型（Noto Sans TC 或微軟正黑體）。`manual:pdf` 會列出內容超出頁面的頁碼。目錄那一頁不在檢查範圍，增加頁數之後要自己看。
- 目前的圖片用 Ubuntu 24.04 拍，裝了 `fonts-noto-cjk` 和 `fonts-inter`，並設定 `FONTCONFIG_FILE=$PWD/scripts/manual/fonts.conf`。換了字型，按鈕寬度會不同，全部圖片都要重拍。手邊的電腦沒有瀏覽器時，可以在 GitHub Actions 上執行這兩個指令。
- `app-install.svg` 是手繪的，因為瀏覽器的安裝畫面和 Windows 的選單沒辦法用程式拍。

## 10. 部署、離線與 App

**Cloudflare Pages**：連結 GitHub repo，正式分支 `main`，建置指令 `npm run build`，輸出資料夾 `dist`。安全標頭在 `public/_headers`。

同一份部署有兩個網址：

| 網址 | 說明 |
| --- | --- |
| `pdfs.w.yuai.us` | 正式網址。經過 `yuai.us` 網域的設定，有真人檢查。用 curl 之類的工具去拿，每個檔案都會被擋（403） |
| Cloudflare 給的 `pages.dev` 網址 | 在 Cloudflare 的專案頁可以看到。沒有真人檢查，要確認部署的內容或標頭，用這個網址最方便 |

**兩件不能改回去的事**（V4.10.2 以前的「工作台載入失敗」就是這樣來的）：

- `404.html` 要留著。沒有它，Cloudflare Pages 對不存在的檔案會回「200 成功」和首頁內容，看起來像真的檔案。
- `_headers` 不要加 `Cache-Control`。它對錯的回應也有效：新版剛部署的短時間內，有的檔案還拿不到，錯的回應就會被瀏覽器留住同樣久。程式檔已經存在使用者的裝置，不需要再靠瀏覽器的快取。

**離線優先（`public/sw.js`）**

- 第一次打開網站時，把全部檔案存到使用者的裝置。之後打開首頁、詳細說明，或從 Windows 雙擊 PDF，都用存好的檔案，不連網站。開檔需要的部分會先載入，其他檔案之後才存，所以不會拖慢第一次開檔。
- 這樣做的原因：網站前面有 Cloudflare 的真人檢查。以前打開 App 會先連網站，跳出檢查畫面時，雙擊的 PDF 就不見了。
- 檔案清單在建置時產生（`scripts/site-files.mjs` 寫進 `dist/sw.js`），不用手動維護。每個檔案附一個內容代號，更新時只下載有變的檔案。改了 `public/_headers`，全部檔案都會重新下載，因為標頭會跟著檔案一起存。
- **首頁和詳細說明的內容也寫在 `dist/sw.js` 裡，更新時不另外下載網頁。** 真人檢查通過一次，預設只有效 30 分鐘；App 整天離線，確認早就過期，去拿網頁很可能被擋。字型、`wasm`、`manifest.webmanifest` 也可能被擋，不過很少改到。程式檔只用 `js`、`css`、`webp`、`svg`、`png` 這幾種常見的副檔名，所以 pdf.js 的 `.mjs` 在建置時改成 `.js`；`check-bundle.mjs` 會檢查。
- 新版要**全部下載好才會換**，少一個檔案就不換，下次再從中斷的地方繼續。下載時會檢查拿到的是不是真的檔案，因為網站還沒更新完，或跳出真人檢查時，會拿到別的網頁。拿錯時會換一個網址（加上 `?` 和建置代號）再試一次，避開半路上留著的錯誤回應。
- 不用的回應一定要 `cancel()`。Chrome 安裝新版時同時只允許 3 個請求，沒讀完的回應會一直佔著名額，佔滿就全部卡住，5 分鐘後才放棄。
- 已經打開的視窗繼續用原本的版本，所以上一版的檔案會留到再下一次更新。

**怎麼換成新版（`js/update.js`）**

| 情況 | 行為 |
| --- | --- |
| 瀏覽器分頁 | 每次打開都問網站。還沒開始使用的頁面會自己換成新版 |
| 裝好的 App | 按「檢查更新」才問。瀏覽器自己也會在每次打開時於背景問一次，這個關不掉；問到新版就先存好，下次打開時使用 |
| 網站要先確認是真人，或有檔案被擋 | 按「打開網站」開新視窗（網址帶 `?online`，直接連網站），完成後自動繼續 |
| 有文件開著 | 不會重新載入，提示關掉視窗再打開 |

**網址加上 `?online`** 會跳過存好的檔案，直接從網站載入。存好的版本有問題時，這是救急的方法。

**裝成 App（`public/manifest.webmanifest`）**：Windows 的 Edge、Chrome 可以安裝，並從 PDF 檔的右鍵選單開啟；每開一個檔案就是一個新視窗。

| 狀況 | 原因和處理 |
| --- | --- |
| 雙擊 PDF 卻出現真人檢查，檔案沒有打開 | 程式還沒存到這台電腦（第一次使用、清除過瀏覽器資料，或 V4.9.1 以前的版本）。通過檢查，等「說明」顯示「已經存到這台裝置」，再雙擊一次 |
| 裝好的 App 完全不能開 PDF | 多半是安裝時 manifest 沒有下載成功。Cloudflare 的真人檢查會擋掉沒有帶 cookie 的請求，所以 `index.html` 的 manifest 連結必須保留 `crossorigin="use-credentials"` |
| 更新後還是舊畫面 | 按「說明」→「檢查更新」。寫著「已經是最新版」的話，檢查 `package.json` 的版本號有沒有改 |
| 出現「新版沒有下載完成」 | 括號裡是拿不到的檔案。`200` 表示拿到的是網頁，通常是網站還沒更新完；`403` 表示被網站擋住。請使用者用安裝 App 的瀏覽器打開 `?online` 一次，等「說明」顯示「已經存到這台裝置」，再打開 App。V4.10.0 和 V4.10.1 沒有括號，處理方式相同 |
| 出現「工作台載入失敗」 | 有程式檔是壞的，或拿到別的內容。V4.10.3 起會自動重新下載一次（`src/start-over.js`）。還是失敗時，按 Ctrl＋Shift＋R；再不行，用 `pages.dev` 網址對照，那邊正常就是 `yuai.us` 網域的設定或快取 |
| `/guide/` 打開是 404 | 建置時少了 `vite.config.js` 的 `guide` 入口；`check-bundle.mjs` 會先擋下來 |

**使用者回報錯誤**：請他在錯誤訊息上按「複製」，內容包含版本和瀏覽器。

## 11. 已知限制與之後可以做的事

刻意不做，或目前做不到：

- 修改 PDF 原有的文字、轉成 Word 或 Excel。
- 自動找出個資、「搜尋並全部遮蔽」。遮蔽只能自己畫框，漏掉的程式不知道。
- 只遮掉一部分、其他文字還能搜尋的頁面。遮蔽頁一律整頁變成影像，才能保證內容真的不見；檔案也可能因此變大。
- 有法律效力的電子簽章。
- 自動儲存工作內容。檔案不離開使用者的電腦是這個網站的前提。
- 執行表單裡的計算和驗證程式（安全考量，`quickjs` 沒有打包進來）。
- Firefox 和 Safari 沒有完整測試。

候選功能，需要時再做：

| 功能 | 備註 |
| --- | --- |
| 比較：認出整段搬移、合併連續的重新編號 | 目前會列成很多處。改 `compare-core.js`，單元測試已經很完整 |
| 比較：差異報告 PDF、比較圖片和線條 | 圖片比較要先把頁面轉成影像，速度和誤判都要評估 |
| 輸出時設定開啟密碼 | pdf-lib 不支援加密，需要另外找套件 |
| 掃描檔文字辨識（OCR） | 維持在瀏覽器處理、按需載入。先做繁體中文和英文，輸出可以搜尋的 PDF（原影像加一層看不見的文字）。候選引擎 PaddleOCR.js、Tesseract.js；模型檔有好幾 MB，要考慮下載和離線 |

維護原則：先求穩定和一致，再加功能；常用、好維護的優先；不為了功能數量增加很少用、風險高的東西。

---

## 12. 給接手的 AI

> 以下給 AI 代理程式讀。內容是事實和限制，不是待辦事項；沒有使用者的要求就不要動手。

```yaml
project:
  name: Qu's PDF 工作台
  repo: Quinnhung/pdftool          # public: never commit company names, real people, real documents or secrets
  site: https://pdfs.w.yuai.us     # Cloudflare Pages, deploys main automatically (build: npm run build, output: dist)
  version_at_writing: 4.11.2       # source of truth: package.json
  status: feature-complete; the owner wants no new PDF features (OCR etc.) after V4.9.0, except 遮蔽 (V4.11.0), which the owner asked for. Better user experience is welcome; report risks you find and let the owner decide
  owner_language: zh-TW            # reply in Traditional Chinese (Taiwan wording), short, plain, no jargon
  ui_language: zh-TW               # every string shown to users; code comments are in plain English

stack:
  runtime: browser only, no backend, no accounts, no uploads
  code: vanilla ES modules, no framework, no TypeScript
  build: vite 7 (multi-page: index.html, guide/index.html, test-plan.html), base './'
  deps: {pdfjs-dist: 6.5.438 (legacy build), pdf-lib: 1.17.1, jszip: 3.10.1, sortablejs: 1.15.2}
  tests: {unit: "node --test tests/*.test.mjs", e2e: "playwright (projects: chromium, mobile-chromium)"}
  node: ">=22"

read_first:
  - doc/HANDOVER.md sections 3, 4, 5   # data flow, module map, rules
  - js/core.js                          # state, undo, openPdf/closePdf, humanError
  - js/pipeline.js                      # pages -> ops -> output; preview uses the same functions
  - public/sw.js and js/update.js       # stored copy, updates; read section 10 first
  - js/navigation.js (header comment)   # the `places` structure
  - js/notes.js (header comment)        # the note formats and coordinate systems
  - js/forms-pdf.js (header comment)    # why fields are rebuilt at the end

invariants:                             # breaking one of these has caused a real bug before
  - what a black box (遮蔽) hides is nowhere in a download; read 遮蔽 in section 5 before changing any output step, and run tests/redact.test.mjs
  - what thumbnails, preview and 檢視 show == what is downloaded (one pipeline, never a second implementation)
  - files never leave the device; no network requests except the site's own static files; CSP blocks the rest
  - page.notes and page.fill are replaced, never mutated (undo snapshots and change detection compare identity)
  - call checkpoint() before changing state.docs
  - APPLY_ORDER = crop, size, watermark, pagenum; metadata removal last
  - all page coordinates go through js/pdf-geometry.js (/Rotate, CropBox, mirror)
  - pass bytes.slice() to openPdf() when the buffer is used again; closePdf() every document
  - outline, links, notes and form fields are added at the end by addNavigation(); then removeLeftovers()
  - what 裁切 or 填滿紙張 cuts off (cutsOff() in js/ops.js) stays in a PDF until its pages are pictures; with a smaller file size never fall back to the original quality then
  - a download is a new file and cannot keep a password or a digital signature; tell the user (js/protection.js)
  - foldRadicals() before comparing or searching text
  - localStorage only inside try/catch; keys are listed in section 5 and must not be renamed
  - printing: nothing but #printBox may take room on paper, and html/body carry the page name of the first sheet; anything before it under another page name prints a blank sheet (browsers and extensions put elements into the page)
  - no inline scripts, no third-party hosts
  - opening a page answers from the stored files, never from the network first: the host's human check would replace the app and lose the PDF being opened
  - a new version is stored completely or not at all; every response is checked, and HTML is always a wrong answer
  - storing a version never downloads a page: the build writes the pages into sw.js (PAGES), because the host lets static files through but stops pages
  - keep public/404.html, and no Cache-Control in public/_headers: otherwise the start page is the answer (200) to a file that is not there yet, and browsers keep it
  - built files have usual extensions only (js, css, webp, svg, png): the host may hold back others, .mjs included; scripts/check-bundle.mjs checks it
  - built files are in assets/v2/ because wrong copies of older addresses may still be around; never go back to assets/
  - when the program does not load, src/start-over.js stores everything again through sw.js; a plain reload would bring the same wrong copy back
  - in the install event, cancel the body of every response that is not used (Chrome allows 3 requests at a time there; unread ones block the rest)
  - the messages between public/sw.js and js/update.js ('version', {stored}, {failed, check}) are read by windows of other versions; do not change them
  - a window never reloads by itself once something was started in it (markUsed)
  - the line `const VERSION = 'dev', BUILD = '', FILES = {}, PAGES = {}, HEADERS = {};` in public/sw.js is replaced by the build
  - index.html keeps crossorigin="use-credentials" on the manifest link
  - manifest.webmanifest keeps launch_handler navigate-new and file_handlers; no "id" (installed apps would split)
  - home screen loads only the shell (scripts/check-bundle.mjs enforces it)
  - user-visible errors are Chinese and say what to do (humanError)
  - mobile layout switches at max-width 1023px

versioning:                             # tests/guide.test.mjs fails if they disagree; 檢查更新 compares this number
  - package.json + package-lock.json    # npm version X.Y.Z --no-git-tag-version
  - history.md                          # new entry on top: "## YYYY-MM-DD — VX.Y.Z 第NN階段：title"; last stage used: 38

docs_to_keep_in_step:
  - js/app.js openHelp()                # short version, must not need scrolling
  - guide/index.html                    # long version; <article id data-keys="synonyms for the search">
  - doc/manual/manual.html              # one <section class="s"> per 1600x900 page
  - src/test-plan.js                    # manual acceptance list
  - commands: [npm run manual:images, npm run manual:pdf]   # CHROMIUM=/path/to/chrome when Playwright's own is not installed
  - rings: numbers on pictures come from shots.json; order must equal the order of the <li> texts

verify_before_handing_over:
  - npm test
  - npm run build && node scripts/check-bundle.mjs
  - npm run test:e2e                    # about 16 min on 2 cores; CI splits it in 4
  - for changes to public/sw.js, js/update.js or the build: tests/e2e/offline.spec.mjs (needs a build, not the dev server); also update from a build of the version that is live now, with a host that stops pages only (site.askForProof('pages'))
  - for output changes: open the produced PDF again with pdf.js and check positions, not only that a file came out
  - for UI changes: look at screenshots, desktop and phone, light and dark

ci:
  required_check: build                 # green only when checks and all four e2e parts pass
  workflow: .github/workflows/ci.yml

working_agreement:                      # how the owner works
  - branch from the latest main, open a PR; the owner merges it. Never push to main, never merge, never delete branches
  - an AI without write access prepares a package (files + SHA table + handoff note); another one with write access places the files unchanged, compares git blob SHAs, stops on any mismatch, and opens the PR
  - the package folder is called claude/ and is removed in the same PR
  - binary files (webp, pdf) are placed by blob, never re-encoded or passed through text
  - say plainly what was tested and what was not; give the owner at most three things to try after merging

known_limits: see section 11
candidate_work: see section 11          # only on request
```
