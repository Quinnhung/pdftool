# Qu's PDF 工作台｜開發 Roadmap

> 產品目標：打造「快速、免上傳、以頁面整理為核心」的 PDF 工作台，而不是功能數量最多的 PDF 工具箱。
>
> **V3.0 起進入架構升級階段。** 後續版本號以 V3.x 為主，優先改善穩定性、效能、維護性與資訊安全，再擴充中高複雜度功能。

## 一、產品定位與長期原則

**Qu's PDF 工作台：最少步驟完成 PDF 工作。**

核心原則：
- PDF 以瀏覽器本機處理為核心，不需上傳伺服器。
- 「整理 / 合併」是主要 Workspace；「快速分割」專門處理已知頁碼與奇偶頁等快速需求。
- 高頻、實用、低維護成本優先。
- 預覽與實際輸出必須一致；PDF Rotate / 座標問題集中由共用核心處理。
- 新工具採模組化、隔離與按需載入，避免單一工具錯誤拖垮整站。
- 每次正式更新都要同步更新 `history.md`，並通過既有回歸驗收。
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
- 保留 V2.8.5 已驗證的浮水印 lazy-load 隔離策略。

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
**已完成第一輪效能優化**
- PDF cache pruning。
- PDF → JPG 轉換資源釋放。
- 大型 PDF / Organizer 預覽最佳化。
- `IntersectionObserver` + PDF page cleanup。
- Organizer export source-cache release。
- 長文件 page card 使用 `content-visibility:auto`。

## V3.1.1 — Large PDF / Organizer Optimization ★★★★☆
**已完成**
- 視窗附近頁面優先 render。
- 500px root margin。
- 長文件預覽資源生命週期管理。
- 避免完整虛擬化帶來的互動與拖曳風險。

## V3.1.2 — Unified File Input UX ★★★★☆
**已完成**
- PDF 工具統一支援拖放與點擊選檔。
- 共用 `bindDrop()`。
- 工具指定檔案格式與單檔模式。
- drag-over 視覺回饋。
- 檔案格式驗證。
- Organizer 維持多檔案 Workspace 拖放流程。

## V3.1.3 — PWA / Offline ★★★★☆
**已完成**
- Web App Manifest。
- Service Worker。
- App Shell 離線快取。
- 已載入的 JS / CSS / dynamic chunks runtime cache。
- Cache version / invalidation。
- 不快取使用者 PDF / 圖片檔案。
- Manifest / Service Worker regression + E2E。

> PWA 只負責「工作台程式本身」的離線能力；PDF 檔案仍維持瀏覽器本機處理，不上傳、不自動持久化。

---

# 四、V3.2 頁面工具擴充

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
- 匯出採目前已驗證穩定的 PDF.js raster → PNG → PDF 流程，避免不同 PDF Rotate / transform 組合產生空白頁。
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
- 延續目前已驗證的 Rotate / Mirror 匯出流程。

## V3.2.3 — Page Tools UX Integration ★★★★★
**已實作，待實際介面驗收**
- Organizer 頁面操作重新分組為：**選取、排序、頁面變形、頁面管理**。
- 「旋轉／鏡像」明確歸入頁面變形，降低操作認知成本。
- 無選取頁面時，旋轉、鏡像、複製、排除與排序相關操作自動停用，避免誤操作。
- 顯示「請先點選頁面」／「已選取，可直接套用頁面操作」的即時提示。
- 保留 N-up 輸出版面設定，形成「頁面操作 → 輸出版面 → 匯出」的清楚流程。
- 不新增零散頁面工具入口；持續以 Organizer 作為頁面處理中心。

> V3.2.3 驗收重點：實際檢查桌面與窄螢幕下工具列換行、選取後按鈕狀態、既有 Rotate / Mirror / N-up 功能，以及 Undo / Redo 是否維持正常。

---

# 五、V3.3 文件比較與品質工具

- PDF Compare：文字差異。
- PDF Compare：頁面視覺差異。
- 變更頁面快速定位。
- PDF 基本結構 / Metadata 檢查。

---

# 六、後續可評估但不急於建置

## OCR
需求高，但瀏覽器端中文 OCR 涉及 WASM、模型下載、記憶體與效能。若需求確定，再另行規劃模型與離線架構。

## Server API
只有在大型檔案、批次處理、OCR 或 Office 轉換成為明確需求時才考慮。

---

# 七、明確不推薦

### Acrobat 等級 PDF Editor
文字物件、字型、圖片、向量、Annotation、Redact、Form、座標與 Undo / Redo 的複雜度過高，不符合目前產品的投入效益。

### PDF → Word
高品質轉換需要 layout reconstruction、文字位置、字型、表格、圖片與中文排版處理；單純 PDF.js / pdf-lib 不適合承擔這個目標。

### Office → PDF
需要 LibreOffice / OnlyOffice / Microsoft Office 等轉換引擎，與目前純瀏覽器本機處理定位不符。

### AI 摘要 / 翻譯 / AI OCR 校正
會引入 API、成本、隱私與第三方服務依賴，與「免上傳、本機處理」核心定位衝突。

### 追求大量零散 PDF 工具
功能數量會增加測試、UI 與維護成本。優先把「加入 → 預覽 → 整理 → 處理 → 輸出」工作流做深。

---

# 八、版本與驗收規則

- **V3.0 起為架構升級主線。** V2.x 視為已完成的歷史版本，不再繼續沿用舊 Roadmap 編號。
- 每個小版本只處理一個主要主題，避免同時改動過多底層系統。
- 新版必須保留既有已通過功能。
- 程式碼完成 ≠ 驗收完成；必須實際操作與實際輸出。
- 發版前至少執行核心回歸測試。
- 每次正式修改 `main` 均在 `history.md` 留下精簡摘要。
