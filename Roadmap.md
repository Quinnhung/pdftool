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

# 二、V3.0 架構升級（目前階段）

## V3.0.0 — Build System & Dependency Foundation ★★★★★

目標：由目前可直接執行的瀏覽器模組架構，升級為可維護、可重現建置的前端專案。

### 本版已完成
- 導入 **Vite + npm**。
- 建立 `package.json`，固定核心第三方套件版本。
- PDF.js、pdf-lib、JSZip、SortableJS 改由專案依賴管理，不再以 runtime CDN 作為 V3 正式入口的核心依賴。
- Tailwind 改由建置流程產生，移除 runtime Tailwind CDN 依賴。
- 建立本地 PDF.js worker bridge。
- 建立基礎 CSP。
- 保留現有 `js/` 模組與功能，採漸進式遷移，不一次重寫全部工具。
- 新增 CI build workflow，後續用於自動驗證正式建置。

### V3.0.1 必須補齊
- 提交 `package-lock.json`，讓正式建置完全可重現。
- CI 改用 `npm ci`。
- 完成一次正式 `npm run build` 的 CI 驗證後，才視為 Build Foundation 完整通過。

### 目前先不做
- 不一次改寫所有工具。
- 不改變已驗收的 PDF 操作邏輯。
- 不引入 React / Vue 等大型 UI framework。

---

## V3.0.1 — Dependency Lock & Lazy Load 全面化 ★★★★★

- `package-lock.json` 固定依賴樹。
- CI 改用 `npm ci`。
- 所有非核心工具改為按需載入。
- 首頁只載入 Core 與目前選擇的工具。
- 大型工具模組不在首次開啟時全部下載。
- 保留 V2.8.5 已驗證的浮水印 lazy-load 隔離策略。

## V3.0.2 — PDF Core Service ★★★★★

建立共用 PDF 核心層，集中：
- PDF 載入與文件快取。
- PDF.js 文件 / 頁面存取。
- pdf-lib 匯出。
- 頁面 Rotate 與視覺座標轉換。
- 頁面尺寸與方向。
- Blob / Object URL 生命週期。
- 統一錯誤處理。

目的：避免 Crop、Watermark、Page Number、Organize 等工具各自重複處理 Rotate / 座標。

## V3.0.3 — Render Manager ★★★★★

建立共用 Render Manager：
- PDF.js render queue。
- render cancellation / sequence protection。
- 預覽 Canvas 與 Overlay Canvas 分離。
- 避免同一 Canvas 重複 render。
- 預覽快取與換頁最佳化。
- 拖曳 / 滑鼠移動等高頻事件不得重複啟動 PDF render。

## V3.0.4 — Memory & Large PDF ★★★★★

- PDF.js document cache eviction。
- Canvas / ImageBitmap / Blob URL 釋放。
- 大檔案 / 高頁數提示。
- 限制不必要的同時 render 數量。
- Undo / Redo 記憶體使用量盤點。
- 避免長時間使用後記憶體持續成長。

## V3.0.5 — Security Hardening ★★★★☆

- 建立 Content Security Policy（CSP）。
- 第三方套件版本固定。
- 優先使用本地依賴，降低 CDN / supply-chain 風險。
- 檢查 `innerHTML`、使用者輸入、localStorage 樣式資料的 XSS 風險。
- 檔案類型與大小驗證。
- 不建立不必要的網路 API / 上傳端點。
- 安全錯誤訊息與使用者可見錯誤分離。

## V3.0.6 — Automated Regression Test ★★★★★

逐步將既有 `TEST_PLAN.md` 轉為可執行測試：
- Core load / export。
- 多 PDF / 跨檔案整理。
- 快速分割：頁碼、範圍、奇數、偶數。
- Crop：自由比例、固定比例、逐頁與全部套用。
- Watermark / Stamp：文字、圖片、日期章、Rotate、45°、位置。
- Page Number。
- Undo / Redo。
- Metadata / Size / Image 等既有工具回歸。

目標：重要變更先跑自動化測試，再進人工驗收。

---

# 三、V3.1 效能與離線體驗

## V3.1.0 — Performance Pass ★★★★☆
- 首次載入速度。
- Chunk / bundle 大小。
- Thumbnail render 最佳化。
- 大量頁面 Workspace 處理最佳化。
- Render 與 export 的 progress UX。

## V3.1.1 — PWA / Offline ★★★★☆
- Service Worker。
- 核心程式離線快取。
- 可在無網路狀態使用已安裝版本。
- 版本更新與 cache invalidation 策略。

> PWA 在 V3.0 架構穩定後才做，避免 Service Worker 增加除錯複雜度。

---

# 四、V3.2 頁面工具擴充

依效益與難度排序：

1. **頁面鏡像** ★★★☆☆
2. **N-up / 2-up / 4-up 排版** ★★★★☆
3. **頁面工具整合 UX** ★★★★★
4. 視需要加入更多高頻頁面操作，但須維持低維護成本。

這些功能必須共用 V3.0 PDF Core / Coordinate / Render 架構，不各自建立新的座標邏輯。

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
