# Qu's PDF 工作台｜開發 Roadmap

> 產品目標：打造「快速、免上傳、以頁面整理為核心」的 PDF 工作台，而不是功能數量最多的 PDF 工具箱。
>
> **V3.0 起進入架構升級階段。** 後續版本優先改善穩定性、效能、維護性與 UI/UX 一致性，再擴充中高複雜度功能。

## 🚦 接手摘要｜2026-12-26

**目前版本：V4.9.0｜介面改版（方案 B：一份文件、四個步驟）三包完成，正式站驗收中；可裝成 Windows App 並直接開啟 PDF；新增「檢視」、「標註」與「比較兩份 PDF」**

### 現在已完成
- V3.0 架構、Lazy Load、PDF Core、Render / Memory / Security 基礎與回歸測試基礎。
- V3.1 效能優化、統一檔案加入 UX、PWA / Offline。
- V3.2.0～V3.2.2：Mirror 整合 Organizer、N-up 1/2/4-up。
- V3.2.3 第一階段：Responsive Workspace 基礎調整、Mobile 工具列、Organizer 固定區域降低遮擋。
- V3.2.3 第二階段：建立 `setDropFileState()` 共用選檔後狀態，並套用至 Split / Compress / Image / Text / Markdown 等單檔工具。
- V3.2.3 第三階段：Page Number / Page Size / Metadata 也改用共用選檔後狀態。
- V3.2.3 第四階段：建立 `setToolBusy()` 共用處理狀態，並先套用至 PDF 圖片擷取工具，形成五狀態 UX 第一個完整案例。
- V3.2.3 第五階段：`bindDrop()` 在單檔模式自動同步 selected-file 狀態，並由 App Shell 統一主要輸出操作的 busy / aria-busy 行為。
- V3.2.3 第六階段：建立 `UI_STATE_MATRIX.md`，正式定義五狀態驗收規格與四種 viewport 回歸矩陣；完成 Watermark / Stamp 靜態盤點。
- V3.2.3 第七階段：Playwright 新增四種目標 viewport 的 Responsive Smoke Coverage，並驗證 Watermark / Crop 共用 busy 綁定存在。
- V3.2.3 第八階段：Playwright 新增 Organizer **加入 → 選取 → Rotate → Mirror → N-up → Undo / Redo → Export** 全流程 E2E 回歸案例。
- V3.2.3 第九階段：Playwright 新增 Watermark controlled-failure regression，確認失敗後 busy 狀態解除且原 PDF selected-file 狀態保留，可直接重試。
- V3.2.3 第十階段：新增獨立 `tests/e2e/watermark.spec.mjs`，以 Playwright `download` 事件驗證文字浮水印成功產生 `e2e_watermark.pdf`，並確認輸出後 busy 狀態解除、原 PDF 仍保留。
- V3.2.3 第十一階段：Watermark 圖片浮水印新增「處理中／已就緒／失敗重試」狀態；未選圖片時停用輸出，成功選圖後可直接輸出；新增 `tests/e2e/watermark-image.spec.mjs` 覆蓋圖片選擇與下載回歸。
- V3.2.3 第十二階段：使用者實機確認 PNG、JPEG、多頁 PDF 與 Rotate PDF 圖片浮水印輸出均正常；此為人工驗收回報，尚不代表 CI 通過。
- V3.2.3 第十三階段：CI 修復（npm 產生的 lockfile、E2E 穩定化）與 P0 修正（轉圖片／圖片擷取的 JSZip 載入、圖片擷取影像讀取、Undo 保留 N-up、匯出防連點）；本機 34 項 E2E 通過。
- V3.2.3 第十四階段：整理 / 合併改為向量匯出（文字保留、頁面尺寸正確、Rotate 歸 0 恢復作用、縮圖方向一致），新增共用座標模組 `js/pdf-geometry.js`。
- V3.2.3 第十五階段：頁面尺寸、裁切、浮水印、頁碼支援旋轉 / 裁切過的頁面；壓縮維持原始頁面尺寸並可選 DPI；Metadata 一併清除 XMP；文字擷取中文不插空格；處理中鎖定等工作完成才解鎖；PDF.js 關閉 eval；Service Worker 只快取成功的首頁。
- V3.2.3 第十六階段：PDF.js 3.11 → 6.5（解除安全弱點；掃描型 PDF 的 JPEG 2000 / JBIG2 與中文 CMap 資源）、Playwright 1.66、CI 改回 ubuntu-latest、測試驗收頁可在正式站使用。
- V3.2.3 第十七階段：第一輪驗收修正（浮水印旋轉頁位置與圖片大小、圖片擷取、加密 PDF 密碼、整理頁刪除、工具切換載入狀態、深色模式輸入框）。第二輪驗收待做：#1 離線、#6 Shift 連選、#22 掃描檔、#23 未內嵌字型中文、#29、#30 手機 / 平板。
- V3.3.0 第十八階段：介面改版第 1 包。首頁（拖放區、四步驟、六個捷徑）、整理頁面、加工（頁碼、浮水印／印章、頁面尺寸、裁切、清除文件資訊，可疊加、可暫停、有預覽）、輸出（PDF、拆成多個 PDF、圖片、文字、內嵌圖片）；舊的 12 個工具畫面移除，處理核心沿用。
- V4.0.0 第十九階段：介面改版第 2 包。縮圖直接顯示加工效果、在預覽上拖曳浮水印（含逐頁位置）、在預覽上調整裁切框與固定比例、中文頁碼樣式；CI 升到 Node.js 24 的 actions。
- V4.1.0 第二十階段：介面改版第 3 包。照片依拍攝方向轉正、頁面大小（同比例／A4）、畫質、移除拍攝地點等隱藏資訊；手機與平板的加工／輸出改為底部面板；錯誤訊息可複製、不會自動消失或蓋住按鈕；axe 無障礙檢查（淺色與深色）。
- V4.1.1 第二十一階段：驗收前自測（用驗收測試檔在正式建置上跑 21 項）找到的問題：密碼框按 Enter 變成取消、完全沒有文字的掃描檔仍下載空檔、部分「部首」字元沒換回一般中文字；補 CCITT / JBIG2 掃描檔測試；Vite 7.3.8、PostCSS 8.5.35（開發工具安全通報）。
- V4.2.0 第二十二階段：Windows App 第 1 包。裝成 App 後可從 Windows 直接開啟 PDF，每次開啟都是新視窗。
- V4.2.1 第二十三階段：修正 App 設定檔可能被 Cloudflare 的真人檢查擋下，導致裝好的 App 不能開檔。
- V4.3.0 第二十四階段：檢視第 1 包。連續捲動、縮圖、縮放、跳頁、全螢幕、與編輯互相切換；桌面 App 開啟 PDF 先進檢視。
- V4.4.0 第二十五階段：檢視第 2 包。選取複製文字、搜尋、目錄、連結、列印。
- V4.5.0 第二十六階段：下載保留目錄與連結、另存新檔、清除已刪除頁面的殘留內容。
- V4.6.0 第二十七階段：標註第 1 包。打字、螢光筆／底線／刪除線、線條／箭頭／方框、簽名／蓋章。
- V4.7.0 第二十八階段：標註第 2 包。填寫 PDF 表單欄位、便利貼、側邊欄的標註清單、打字時可以拖曳位置。
- V4.8.0 第二十九階段：製作表單。在一般 PDF 或照片上新增文字欄、勾選框、單選和下拉選單，也可以修改檔案原有的欄位。
- V4.9.0 第三十階段：比較兩份 PDF（文字差異、兩邊並排、Excel 差異清單）；CI 的瀏覽器測試改為 4 組同時執行。

### 現在優先做什麼
1. **正式站實機驗收**：用 `test-plan.html` 的 80 項逐項確認（最後 43 項是儲存、檢視、標註、填寫與製作表單、比較、Windows App），搭配驗收測試檔（手機直拍照片、掃描檔、未內嵌字型中文、密碼 PDF 等，檔案說明在壓縮檔的 README.txt）。手機與平板的底部面板、鍵盤與螢幕閱讀器（iOS VoiceOver、Android TalkBack）需要實機試；axe 只找得到一部分無障礙問題。
2. **依驗收結果修正**：驗收發現的問題排在新功能之前。
3. **文件比較的後續**：第一版已完成（V4.9.0），先用實際的 ISO 新舊版文件試用，依結果調整頁首頁尾判斷與差異的合併方式。
4. 之後每次修改都以 CI 結果為準；預覽、縮圖與輸出維持同一套計算（`js/pipeline.js`）。

### 未來方向
- **標註與填寫**：簡易的加字、簽名、畫重點，範圍待定。App 與網站是同一份程式，功能同步。
- **文件比較的候選功能**：比較畫面（圖片、線條）、差異報告 PDF、認出整段搬移。其他候選：輸出時設定開啟密碼、合併時保留書籤（目錄）。
- 長期原則：先穩定、效能、維護性與一致性，再增加功能數量。

---

# 一、產品定位與長期原則

**Qu's PDF 工作台：最少步驟完成 PDF 工作。**

核心原則：
- PDF 以瀏覽器本機處理為核心，不需上傳伺服器。
- 「整理 / 合併」是主要 Workspace；「快速分割」專門處理已知頁碼與奇偶頁等快速需求。
- 高頻、實用、低維護成本優先。
- 預覽與實際輸出必須一致；PDF Rotate / 座標問題集中由共用核心處理。
- 新工具採模組化、隔離與按需載入，避免單一工具錯誤拖垮整站。
- **全站操作介面必須有一致的資訊層級、按鈕語意、間距、群組方式與回饋。**
- **手機版不是桌面版的縮小版；需要針對觸控、可視範圍與固定區域重新設計。**
- 每次正式更新都要同步更新 `history.md` 與 `Roadmap.md`，並通過既有回歸驗收。
- 不為了「功能數量」而增加低頻、高風險功能。

---

# 二、V3.0 架構升級（已完成）

## V3.0.0 — Build System & Dependency Foundation ★★★★★
- 導入 Vite + npm。
- 建立 `package.json`，固定核心第三方套件版本。
- PDF.js、pdf-lib、JSZip、SortableJS 改由專案依賴管理。
- Tailwind 改由建置流程產生。
- 建立本地 PDF.js worker bridge。
- 建立基礎 CSP。
- 保留現有 `js/` 模組與功能，採漸進式遷移。
- 建立 CI build workflow。

## V3.0.1 — Dependency Lock & Lazy Load 全面化 ★★★★★
- `package-lock.json` 固定依賴樹。
- CI 改用 `npm ci`。
- 所有非核心工具改為按需載入。
- 首頁只載入 Core 與目前選擇的工具。
- 大型工具模組不在首次開啟時全部下載。
- 保留浮水印 lazy-load 隔離策略。

## V3.0.2 — PDF Core Service ★★★★★
建立共用 PDF 核心層，集中 PDF 載入、快取、PDF.js / pdf-lib、Rotate、座標、尺寸方向、Blob URL 與錯誤處理。

## V3.0.3 — Render Manager ★★★★★
建立共用 render queue、cancellation / sequence protection、預覽快取與高頻事件保護。

## V3.0.4 — Memory & Large PDF ★★★★★
完成 PDF.js cache eviction、Canvas / ImageBitmap / Blob URL 釋放、大檔案與高頁數處理及 Undo / Redo 記憶體盤點。

## V3.0.5 — Security Hardening ★★★★☆
完成 CSP、版本固定、本地依賴、輸入 / localStorage / innerHTML 安全檢查、檔案驗證與錯誤訊息分離。

## V3.0.6 — Automated Regression Test ★★★★★
逐步將既有 `TEST_PLAN.md` 轉為可執行測試，並納入 CI。

---

# 三、V3.1 效能與離線體驗（已完成）

## V3.1.0 — Performance Pass ★★★★☆
- PDF cache pruning。
- PDF → JPG 轉換資源釋放。
- 大型 PDF / Organizer 預覽最佳化。
- `IntersectionObserver` + PDF page cleanup。
- Organizer export source-cache release。
- 長文件 page card 使用 `content-visibility:auto`。

## V3.1.1 — Large PDF / Organizer Optimization ★★★★☆
- 視窗附近頁面優先 render。
- 500px root margin。
- 長文件預覽資源生命週期管理。
- 避免完整虛擬化帶來的互動與拖曳風險。

## V3.1.2 — Unified File Input UX ★★★★☆
- PDF 工具統一支援拖放與點擊選檔。
- 共用 `bindDrop()`。
- 工具指定檔案格式與單檔模式。
- drag-over 視覺回饋。
- 檔案格式驗證。
- Organizer 維持多檔案 Workspace 拖放流程。

## V3.1.3 — PWA / Offline ★★★★☆
- Web App Manifest。
- Service Worker。
- App Shell 離線快取。
- 已載入的 JS / CSS / dynamic chunks runtime cache。
- Cache version / invalidation。
- 不快取使用者 PDF / 圖片檔案。
- Manifest / Service Worker regression + E2E。

> PWA 只負責「工作台程式本身」的離線能力；PDF 檔案仍維持瀏覽器本機處理，不上傳、不自動持久化。

---

# 四、V3.2 頁面工具與 Workspace（進行中）

## V3.2.0 — 頁面鏡像 ★★★☆☆
**已完成**
- 水平、垂直、雙向鏡像能力已建立。
- 初版曾以獨立工具呈現，後續整合至 Organizer。

## V3.2.1 — Organizer Page Mirror Integration ★★★★☆
**已完成並實測驗收**
- 「頁面鏡像」不再佔用主工具列獨立入口。
- 直接整合於「整理 / 合併」Workspace。
- 可選取一頁或多頁後執行：水平鏡像、垂直鏡像、雙向鏡像、鏡像歸 0。
- 鏡像狀態跟隨頁面一起排序、複製、Undo / Redo。
- 預覽直接反映鏡像狀態。
- Rotate 0°／90°／180°／270° 與水平／垂直／雙向鏡像的匯出已實際驗證正常。
- 匯出採目前已驗證穩定的 PDF.js raster → PNG → PDF 流程。
- 移除獨立 `mirror.js` 工具與 lazy-load 入口。

## V3.2.2 — N-up / 2-up / 4-up 排版 ★★★★☆
**已完成並實測驗收**
- 整合於 Organizer，不新增獨立工具入口。
- 支援單頁（1-up）、2-up、4-up。
- 2-up 可選直向、橫向或自動方向。
- 4-up 採 2×2 排列。
- 2-up / 4-up 使用 A4 輸出頁。
- 支援可調整頁面間距與外框邊界。
- 原頁維持等比例縮放並置中，不裁切。
- N-up 僅影響最後輸出版面，不改變 Workspace 原頁的 Rotate / Mirror / 排序狀態。

## V3.2.3 — 全站 UI / UX 一致性整併 ★★★★★
**已由 V3.3.0 起的介面改版（一份文件、四個步驟）取代；以下保留當時的紀錄。**

### 已完成的子階段
- Responsive Workspace 第一階段。
- 共用 Drop Zone 初始文字與格式提示。
- 共用 selected-file 狀態 `setDropFileState()`。
- Split / Compress / Image / Text / Markdown 已採用共用 selected-file 狀態。
- Page Number / Page Size / Metadata 已採用共用選檔後狀態。
- Core 新增 `setToolBusy()`，先於 PDF 圖片擷取工具落地「處理中」鎖定與狀態回饋。
- `bindDrop()` 單檔模式自動同步 selected-file 狀態。
- App Shell 新增 `bindActionState()`，統一主要輸出操作的 busy / `aria-busy` 與自動恢復。
- Crop 的目前頁／全部頁輸出操作納入共用處理鎖定。
- Watermark / Stamp 完成靜態盤點，確認其 PDF Drop Zone 可直接繼承共用 selected-file 狀態，既有預覽與輸出邏輯不需重寫。
- 建立 `UI_STATE_MATRIX.md`，將五狀態、工具盤點、四種 viewport 與完成條件正式文件化。
- Playwright 建立四種 viewport Responsive Smoke。
- Playwright 建立 Organizer 全流程 E2E 回歸案例。
- Playwright 建立 Watermark controlled-failure regression，驗證失敗後 busy 狀態解除且原 PDF selected-file 保留。
- Playwright 建立 Watermark successful-download regression，驗證文字浮水印可產生 `e2e_watermark.pdf` 並解除 busy 狀態。
- Watermark 圖片浮水印新增「處理中／已就緒／失敗重試」狀態；未選圖片時停用輸出，成功選圖後重新啟用輸出。
- 新增 `tests/e2e/watermark-image.spec.mjs`，覆蓋圖片模式的選圖狀態、輸出啟用與 PDF download 路徑。

### 尚待完成
- Organizer / Watermark E2E 實際 CI 結果確認。
- Watermark 圖片輸出人工驗收已確認：PNG、JPEG、多頁 PDF、Rotate PDF 均 OK；文字浮水印與 Stamp 先前基本流程已驗收。仍需補齊失敗重試及必要的視覺定位紀錄。
- 工具 UI 五狀態「實機」驗收矩陣。
- 完整輸出／結果區一致性檢查。
- 桌面寬螢幕、筆電、手機直向、手機橫向實機回歸。
- Organizer Rotate / Mirror / N-up 實際輸出內容驗證。

### 設計原則
- 編輯區優先。
- 編輯操作與輸出版面分離。
- 低頻設定不長時間佔據 Workspace。
- Mobile-first，而非 desktop 縮小版。
- 共用 Core 元件優先於各工具自行實作。
- 處理中必須防止重複執行；失敗後保留可重試狀態。
- 完成回饋要能明確告知輸出是否已產生，以及下一步如何取得結果。
- 靜態盤點、自動化驗證與實機驗收分開記錄。

## V3.2.4 — Organizer Mobile / Workspace 深度優化 ★★★★★
**已在介面改版中完成（手機的浮動操作列、底部加工／輸出面板、輸出與編輯區分開）；以下保留當時的規劃。**
- Mobile Organizer 專用操作模式。
- Compact selection toolbar。
- Bottom sheet / drawer 型低頻設定。
- N-up 設定收合。
- 匯出區域與編輯區完全解耦。
- 大量頁面時的觸控操作與效能再優化。

---

# 五、V3.3+ 中長期功能（暫緩）

## 文件比較 / 差異檢視
**V4.9.0 完成第一版（只比較文字）。**

- 已完成：並排比較、差異快速定位、Excel 差異清單。
- 尚未做：畫面差異、差異報告 PDF、掃描檔（需要文字辨識）。

---

# 六、開發順序與維護規則

1. **先修穩定性，再修 UX，再加功能。**
2. 優先建立 Core 共用能力，避免各工具複製相同邏輯。
3. 不改動已驗證的 PDF 核心輸出流程，除非有明確 bug 或驗收需求。
4. 每個工具至少考慮：未加入、已加入、處理中、完成、失敗五種狀態。
5. 任何 UI 改動都必須檢查桌面與手機，不把 desktop layout 直接縮小當成 Responsive。
6. Organizer 是全站 UX 的主要驗證場域。
7. **每次正式實作都必須同步更新 `history.md` 與 `Roadmap.md`**，讓後續接手者能立即知道「已完成什麼、現在做什麼、下一步做什麼」。
8. 介面改版的正式站驗收（`test-plan.html`）完成前，不啟動新的大型功能支線（文件比較經使用者同意先做）。
