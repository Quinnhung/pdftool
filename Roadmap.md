# Qu's PDF 工作台｜開發 Roadmap

> 產品目標：打造「快速、免上傳、以頁面整理為核心」的 PDF 工作台，而不是功能數量最多的 PDF 工具箱。
>
> **V3.0 起進入架構升級階段。** 後續版本優先改善穩定性、效能、維護性與 UI/UX 一致性，再擴充中高複雜度功能。

## 一、產品定位與長期原則

**Qu's PDF 工作台：最少步驟完成 PDF 工作。**

核心原則：
- PDF 以瀏覽器本機處理為核心，不需上傳伺服器。
- 「整理 / 合併」是主要 Workspace；「快速分割」專門處理已知頁碼與奇偶頁等快速需求。
- 高頻、實用、低維護成本優先。
- 預覽與實際輸出必須一致；PDF Rotate / 座標問題集中由共用核心處理。
- 新工具採模組化、隔離與按需載入，避免單一工具錯誤拖垮整站。
- **全站操作介面必須有一致的資訊層級、按鈕語意、間距、群組方式與回饋。**
- **手機版不是桌面版的縮小版；需要針對觸控、可視範圍與固定區域重新設計。**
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
**下一優先級；V3.3 暫緩，先完成 UI 基礎整併。**

這一版不以增加功能為目標，而是把目前「大致相同、但細節不一致」的操作介面重新整理成同一套設計語言。

### 4.1 全站一致性
- 統一工具頁的標題、說明、檔案加入區、設定區、操作區與輸出區層級。
- 統一按鈕尺寸、主要／次要／危險操作語意。
- 統一群組標題、間距、卡片、提示、Toast 與空狀態。
- 統一「拖放檔案」區的文字與視覺規則，並確保顯示文字符合實際 accept 行為。
- 統一工具在「尚未加入檔案／已加入檔案／處理中／完成」四種狀態下的操作邏輯。
- 避免每個工具各自發展一套 UI。

### 4.2 Organizer Workspace 重整
**Organizer 是本次 UI 整併的主要驗證場域。**

目前問題：
- 頁面編輯區與輸出版面設定的視覺層級不夠清楚。
- 下方大型浮動工具列同時承擔「輸出版面、Undo / Redo、輸出」等功能，會遮擋頁面編輯區。
- 桌面與手機共用相同的固定操作方式，不適合觸控裝置。

調整原則：
- **編輯區優先。** 任何固定工具列都不能遮住主要頁面內容。
- 「頁面編輯操作」與「輸出版面設定」分離。
- Undo / Redo 不再與大量輸出版面設定混在同一塊大型浮動區。
- 匯出操作保持明確，但不應佔用大面積編輯空間。
- 需要時採 sticky / compact action bar，而不是大型固定面板。
- Organizer 桌面版與手機版可以採不同排列方式，但功能語意保持一致。

### 4.3 Mobile-first Responsive
- 以手機寬度重新檢查所有工具頁，而不是單純縮小桌面版。
- 觸控按鈕維持足夠操作尺寸。
- 避免固定底部面板遮住頁面卡片與拖曳區。
- Organizer 在手機上優先顯示「頁面內容」，工具操作改採精簡、可收合或分層呈現。
- N-up、輸出設定等低頻設定避免長時間佔據螢幕。
- 檔案加入、頁面選取、拖曳排序、旋轉／鏡像、Undo / Redo、匯出等核心流程必須可單手或觸控完成。

### 4.4 操作流程整併
統一所有工具的 UX 心智模型：

**加入檔案 → 設定／編輯 → 執行 → 預覽／結果 → 輸出**

Organizer 則進一步固定為：

**加入 PDF → 頁面編輯 → 輸出版面 → 匯出**

並避免同一功能在不同工具出現不同名稱或不同位置。

### 4.5 驗收方式
- 桌面寬螢幕。
- 一般筆電寬度。
- 手機直向。
- 手機橫向。
- Organizer 大量頁面編輯。
- Organizer N-up / Rotate / Mirror / Undo / Redo / Export 回歸。
- 所有原有 PDF 工具基本操作回歸。
- Playwright 增加 responsive smoke coverage。

> **完成標準不是「看起來比較漂亮」，而是使用者不需要重新學每個工具的操作方式。**

## V3.2.4 — Organizer Mobile / Workspace 深度優化 ★★★★★
**依 V3.2.3 實際驗收結果決定是否拆出。**

若 V3.2.3 的全站整併後 Organizer 仍存在手機操作空間不足、頁面選取／排序或工具列操作效率問題，再進一步處理：
- Mobile Organizer 專用操作模式。
- Compact selection toolbar。
- Bottom sheet / drawer 型低頻設定。
- N-up 設定收合。
- 匯出區域與編輯區完全解耦。
- 大量頁面時的觸控排序與選取最佳化。

> 這一版不是現在立即開工；先避免過度設計，讓 V3.2.3 的實際使用結果決定需要多少複雜度。

---

# 五、V3.3 文件比較與品質工具（UI 整併完成後）

## V3.3.0 — PDF Compare
- PDF Compare：文字差異。
- PDF Compare：頁面視覺差異。
- 變更頁面快速定位。

## V3.3.1 — PDF Quality / Structure Check
- PDF 基本結構檢查。
- Metadata 檢查。
- Rotate / page size / embedded resource 等基本品質提示。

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
- **UI / UX 調整不得以新增功能為前提；先統一，再擴充。**
- 程式碼完成 ≠ 驗收完成；必須實際操作與實際輸出。
- Responsive 調整必須至少檢查桌面與手機兩種主要場景。
- 發版前至少執行核心回歸測試。
- 每次正式修改 `main` 均在 `history.md` 留下精簡摘要。
