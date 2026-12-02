# pdftool 接手審閱（2026-12-02）

> 審閱基準：`main` @ `aa6883f`（2026-10-04），V3.2.3。
> 做法：讀完全部原始碼與文件；本機 `npm install`、單元測試、build、bundle check；用 Playwright 跑 repo 內 E2E；再用自製測試 PDF（A4 文字 3 頁、內嵌 PNG、帶 `/Rotate 90`、含 XMP 作者）在正式 build 上實測各工具輸出，輸出檔用 pypdf 檢查尺寸／文字、pypdfium2 轉圖目視比對。

## 〇、最新進度（2026-12-02 晚）

- 第 1、2 步（CI 修復＋P0 修正）已在 `main`（使用者網頁上傳 `74b5f9f`）。
- CI 卡關原因：GitHub 已把 `ubuntu-latest` 換成 Ubuntu 26.04（2026-10-19～11-19 分批），Playwright 1.50～1.60 在 26.04 沒有瀏覽器可裝（1.61 起支援）。PR #2（`ci.yml` 固定 `ubuntu-24.04`、刪 `build.yml`）已合併（merge commit `838ce11`）；PR 上 CI #241、合併後 main 上 CI #242 皆全綠，是 9 月加入 E2E 後第一次整條通過。
- 整理完成：誤建分支 `pr1`／`weird`／`fix/ci-and-p0/Quinnhung-patch-1` 已刪、PR #1（0 檔案變更）已關閉；`main` 歷史沒有改寫。
- **第十四階段（整理 / 合併改為向量匯出）修改包已準備，待交給 ChatGPT**：分支 `feat/organizer-vector-export`、基準 `838ce11`；改 8 個檔案（新增 `js/pdf-geometry.js`、`tests/pdf-geometry.test.mjs`、`tests/e2e/organizer-export.spec.mjs`；整檔換 `js/organize-export-fix.js`；行內改 `js/organize.js` 2 處；改 `tests/tool-regression.test.mjs`、`history.md`、`Roadmap.md`）。正確結果的 tree hash 為 `68af9605fa151d6a29dd172f74c75aa9119674f1`，PR 建好後可用它比對 ChatGPT 是否照抄無誤。本機：單元測試 32、E2E 42 全過；匯出測試以 PDF.js 為基準比對 160 種 /Rotate × 旋轉 × 鏡像 × Rotate 模式（含 CropBox）。實測：A4 合併尺寸不變、文字全保留、檔案比原檔小；40 頁約 0.3 秒；加密 PDF 自動改影像輸出並提示。
- 協作方式：使用者用 ChatGPT（可讀寫 repo、可建分支與 PR，但不能刪分支、看不到 PR 來源分支）執行修改；給 ChatGPT 的指令要逐字「找到／換成」或整檔內容，並由 Claude 事先在本機驗證，PR 建好後再用 tree hash 核對；分支／PR 清理由使用者在網頁上手動處理。
- 下一步（第十四階段合併後）：讓頁面尺寸、裁切、浮水印、頁碼改用 `js/pdf-geometry.js` 修正 /Rotate 問題；之後升級 `@playwright/test` 到 1.61 以上（需重新產生 lockfile）再改回 `ubuntu-latest`。

## 一、CI 與測試現況（審閱當時）

- GitHub Actions：CI #211～#235（9/8～10/4）全部失敗；同批 commit 的「Build PDF Tool」大多成功。
- 9/9（`c221cd5`）起 `ci.yml` 改用 `npm ci` + `setup-node cache: npm`，但 repo 沒有 `package-lock.json`（9/1～9/2 不完整的 lockfile 已撤回）→ 安裝步驟必失敗。本機 `npm install` 可正常產生完整 lockfile。
- 本機 E2E（chromium + mobile-chromium 共 28 個）：22 過、6 失敗。
  1. 測試在工具 lazy load 完成前就找 `#drop`／`#wmDrop`（race）。
  2. 測試用的 synthetic PDF 沒有 xref，pdf.js 回「Invalid PDF structure」→ Organizer 加不進頁面；浮水印測試能過只是因為 pdf-lib 容錯。
  3. 「controlled failure」案例已過時：9/14 起圖片模式未選圖時 `#wmGo` 直接 disabled。
  4. 手機版 N-up 設定收合在「輸出版面設定」後面，測試找不到。
  5. 修掉 1、2 後，Organizer 流程測試會撞到真 bug：Undo 後 N-up 被重設成 1-up。
- 單元測試 27/27 過，但多數是對原始碼做 regex 比對；部分在鎖已經不會執行的舊程式（`organize.js` 的 `exportAll`）。
- Roadmap「確認 E2E 在 GitHub Actions 的實際結果」→ 審閱時從未通過（12/2 CI #241 首次通過）。

## 二、實測確認的問題

### P0：工具不能用或輸出錯誤

- **「轉圖片」「圖片擷取」都失敗：`JSZip is not defined`。** `febc16f`（2026-09-01）移除 `src/main.js` 的 `window.JSZip = JSZip` 後，沒有任何地方呼叫 `loadJSZip()`。（✅ 2026-12-02 已修）
- **圖片擷取補上 JSZip 後仍抓不到圖**：用了 `pdf.objs.get()`，但 PDFDocumentProxy 沒有 `objs`，應改用 `page.objs`／`page.commonObjs`。（✅ 2026-12-02 已修）
- **整理／合併匯出**（舊版 `organize-export-fix.js` 每頁轉 PNG 再塞回 PDF）（🟡 第十四階段修改包已備妥，待合併）：
  - 純合併 A4 文字檔，輸出抽不出任何文字（0 字），無法搜尋／選取。
  - 頁面放大 1.75 倍：596×843 pt → 1043×1476 pt。
  - 所有頁的 canvas（每頁約 6 MB）存在陣列裡到最後才寫出，長文件可能讓分頁崩潰；export 自建的 pdf.js 文件也沒有 destroy。
  - 「轉向後 Rotate 歸 0」勾選框無作用（取消勾選仍輸出 rotation 0）。
  - Undo／Redo 會把 N-up 設定重設成 1-up（✅ 2026-12-02 已修）。
  - 匯出按鈕沒有防連點（✅ 2026-12-02 已修）。
  - 縮圖 `getViewport({rotation: pg.rotation})` 會覆蓋 PDF 本身的 `/Rotate`（顯示直向 0°），匯出卻套用 → 預覽≠輸出；圖片頁縮圖也沒顯示使用者旋轉。
  - 2-up「自動方向」對直向頁面選直向紙張（上下排），頁面只剩約 0.48 倍；改為選能放最大的方向。
- **帶 `/Rotate` 的頁面，預覽與輸出不一致**：
  - 頁面尺寸統一：輸出上下顛倒且變形（rotate 方向與 width/height 都錯）。
  - 頁面裁切：預覽用旋轉後座標、輸出用未旋轉座標 → 裁到另一塊區域；也沒處理 CropBox 偏移。「全部頁面」只套用目前頁的框。
  - 浮水印：旋轉 0° 的橫字輸出變直向、超出頁緣（位置有轉換，圖像方向沒補償頁面旋轉）。10/4 實機回報 Rotate PDF OK，可能是預設 45° 不易察覺。
  - 頁碼：已有警告，輸出使用未旋轉座標。
  - 根因：Roadmap V3.0.2「PDF Core 集中處理 Rotate／座標」、V3.0.3「Render Manager」標為完成，但程式裡沒有共用的座標層與渲染佇列，各工具各寫一套。第十四階段新增的 `js/pdf-geometry.js` 是共用座標層的起點。
- **PDF 壓縮**：預設「解析度 120%」把頁面放大成 1.2 倍（596×843 → 715×1011）；100% 也只有 72 DPI。
- **Metadata 清除**：只清 Info 字典，XMP（catalog `/Metadata`）裡的作者原封不動。

### P1

- **共用 busy 鎖（`bindActionState`）靠 `#status` 變化解鎖**：工具自己先跳進度 toast 就立刻解鎖（圖片擷取實測按下約 1 ms 就解鎖）；前一個 toast 2.4 秒後隱藏也會觸發；超過 45 秒自動解鎖。
- **安全**：`pdfjs-dist@3.11.174` 有 high（GHSA-wgrm-67xf-hhpq，開惡意 PDF 可執行 JS，4.2.67 修正）。正式站 CSP 未開 `unsafe-eval` 可擋，但 dev 與其他主機沒有保護。先在所有 `getDocument` 加 `isEvalSupported:false`，再升級（最新 6.5.x，breaking）。`vite@7.1.3`（需 ≥7.3.8）、postcss、`@playwright/test@1.55` 也有 advisory；tar／canvas 只在 Node 端 optional 依賴。
- **「✓ 測試驗收」連結**：`test-plan.html` 沒被 build 進 `dist`，正式站打不開；就算放進去，CSP 也會擋它用的 Tailwind CDN 與 inline script。
- **文字提取／Markdown**：文字片段用空白串接，中文字之間多出空白；沒用 `hasEOL`，一整頁接成一行。

### P2

- 日期章預設日期用 `toISOString()`（UTC），台灣早上 8 點前會是前一天。
- Service Worker 把任何導覽頁都 `cache.put('./', …)` 存成首頁快取；日後若部署 test-plan.html 會蓋掉首頁快取。
- Crop 選檔後用 `textContent` 蓋掉共用的已選檔 UI。
- Drop zone 是 div + click，沒有 tabindex／鍵盤操作。
- 錯誤只在 2.4 秒的 toast 出現，無法複製（TEST_PLAN「頁面尺寸錯誤訊息可選取／複製」仍未達成）。
- 快速分割多組時連續觸發多個下載，瀏覽器可能擋；可提供 ZIP。
- Organizer 加入 JPG／PNG 時頁面尺寸＝像素數（手機照片會變超大頁）。
- 首次開啟就載入 pdf.js + pdf-lib + JSZip/Sortable chunk（約 870 KB raw），因為預設工具是 Organizer；`docs/V3.0.1-performance-check.md` 的「首頁不下載 PDF.js」不成立。
- 浮水印樣式名稱未 escape 就放進 innerHTML（CSP 會擋 inline handler，風險低）。
- 死碼：`js/watermark.js`（15 KB）、`organize.js` 的 `exportAll`／`appendNormalizedPdfPage`／`appendPreservedPdfPage`（`tool-regression.test.mjs` 仍有 regex 測試指向它們）。
- 版本字串散在 index.html（4 處）、package.json、sw.js、測試 regex。
- 文件不一致：Roadmap 說 V3.0.1 已有 lockfile＋`npm ci`，`docs/V3.0.1-validation.md` 說尚未完成。

## 三、Roadmap 上原本就未完成

- V3.2.3 結案條件（UI_STATE_MATRIX 第六節 7 項）全部未勾：Organizer 實機完整回歸、四種 viewport 實機回歸、五狀態實機矩陣、輸出／結果區一致性、失敗重試、Watermark/Stamp 剩餘驗收、同步紀錄。
- V3.2.4（候補）、V3.3 文件比較（暫緩）、OCR Phase 0～3：都未開始。

## 四、建議接續順序

1. ✅ **讓 CI 變綠**：lockfile、E2E 穩定化、runner 固定 `ubuntu-24.04`、刪 `build.yml`（PR #2 已合併，CI #242 全綠）。
2. ✅ **P0 小修**：JSZip 載入、`page.objs`、Undo 保留 N-up、Organizer 匯出防連點。
3. **共用座標核心**：🟡 第十四階段（`js/pdf-geometry.js`＋Organizer 向量匯出＋縮圖方向）修改包已備妥；接著讓尺寸／裁切／浮水印／頁碼改用它，各附以 PDF.js 為基準的行為測試。
4. **五狀態收尾**：busy 改成 Promise 式（`runAction(button, async () => …)`）；錯誤訊息可停留、可複製；長流程顯示頁數進度。
5. **相依升級**：先加 `isEvalSupported:false`，行為測試到位後升 pdfjs-dist、vite、Playwright（Playwright ≥1.61 後 CI 可改回 `ubuntu-latest`）。
6. 修好 test-plan（放進 `public/` 或 Vite 多入口、移除 CDN）＋ SW 只快取首頁 → 完成 V3.2.3 實機驗收 → 再決定 V3.2.4／OCR。

## 五、OCR 規劃補充

- PaddleOCR 官方已有瀏覽器 SDK `@paddleocr/paddleocr-js`（PaddleOCR.js），可用 PP-OCRv5（單一模型涵蓋簡中、繁中、英、日），支援 Worker 模式；舊的 `@paddlejs-models/ocr` 不要用。
- 現有 CSP 要加 `'wasm-unsafe-eval'` 才能跑 WASM（ONNX Runtime）；模型與 wasm 檔需自架（`connect-src 'self'`），也要決定 PWA 是否快取模型。
- Searchable PDF 需嵌入 CJK 字型（pdf-lib + fontkit）並用隱形文字模式，建議先做 PoC。
