# Qu's PDF 工作台｜變更歷程

> V2.x 為已完成的產品功能建置與穩定化階段；自 V3.0 起進入架構、效能、安全性與 UI/UX 升級階段。

## 2026-09-07 — Roadmap 調整：UI / UX 整併優先
- 根據實際使用回饋，暫緩直接進入 V3.3 文件比較功能。
- 新增 **V3.2.3「全站 UI / UX 一致性整併」**，將目前各工具「大致相同但細節不一致」的介面重新統一。
- 將 **Organizer** 定為 UI 整併的主要驗證場域。
- 明確記錄目前問題：Organizer 下方大型浮動工具區同時放置「輸出版面、Undo / Redo、輸出」等功能，會遮擋主要編輯區，尤其不適合手機操作。
- Roadmap 新增「編輯區優先」、「編輯操作與輸出版面分離」、「compact / sticky action bar」、「Mobile-first Responsive」等設計原則。
- 全站統一加入檔案、設定、操作、狀態回饋與輸出的 UX 心智模型：**加入檔案 → 設定／編輯 → 執行 → 預覽／結果 → 輸出**。
- Organizer 固定為：**加入 PDF → 頁面編輯 → 輸出版面 → 匯出**。
- 新增 V3.2.4 作為「Organizer Mobile / Workspace 深度優化」候補版本，只有在 V3.2.3 實際驗收後仍有必要時才拆出。
- 原本的 V3.2.3 頁面操作分組內容併入新的全站 UI / UX 整併主題，不再把「分組」視為已完成的獨立成果。

## 2026-09-07 — V3.2.2
- **Organizer 新增 N-up 輸出版面**，不新增獨立工具入口。
- 支援 **單頁（1-up）、2-up、4-up**。
- 2-up 支援 **自動、直向、橫向**；4-up 採 2×2 排列。
- 2-up / 4-up 使用 **A4 輸出頁**，頁面維持等比例縮放並置中，不裁切。
- 新增可調整的 **頁面間距與外框邊界**，預設為 8 pt / 12 pt。
- N-up 僅作用於最後輸出版面，不改變 Workspace 中原頁的排序、Rotate、Mirror 或排除狀態。
- 延續已驗證的 Rotate / Mirror 輸出流程。
- 新增 regression / E2E coverage，並同步 PWA cache version 至 V3.2.2。
- `package.json`、網站標題與頁首版本同步至 **V3.2.2**。

## 2026-09-06 — V3.2.1
- **頁面鏡像改為整合進「整理 / 合併」**，不再佔用主工具列獨立入口。
- 在 Organizer 選取頁面後，可直接執行 **水平鏡像、垂直鏡像、雙向鏡像、鏡像歸 0**。
- 鏡像狀態跟隨頁面一起排序、複製、Undo / Redo，並在頁面縮圖與頁面資訊中反映目前狀態。
- 匯出時採目前已驗證穩定的 PDF.js raster → PNG → PDF 流程，實際驗證 Rotate 0°／90°／180°／270° 與水平／垂直／雙向鏡像均可正常顯示。
- 與 Organizer 原有 Rotate 歸 0 / 保留 Rotate 選項共用。
- 移除獨立 `mirror.js`、lazy-load 入口與主工具列項目，降低工具數量與維護成本。
- 更新 regression / E2E coverage、bundle lazy-tool 清單與 PWA cache version。
- `package.json`、網站標題與頁首版本同步至 **V3.2.1**。

## 2026-09-06 — V3.2.0
- **頁面工具擴充：頁面鏡像**正式加入主工具列。
- 支援 **水平鏡像（左右翻轉）**、**垂直鏡像（上下翻轉）**、**雙向鏡像**。
- 初版使用 pdf-lib page content transform；後續在 V3.2.1 整合 Organizer 時改採已驗證穩定的輸出策略。
- 支援拖放 / 點擊選擇單一 PDF，輸出獨立鏡像 PDF。
- 新增 page mirror lazy-load 與 regression coverage。

## 2026-09-06 — V3.1.3
- **PWA / Offline：** 新增 Web App Manifest，支援以獨立 Web App 形式啟動工作台。
- 新增 Service Worker，建立 App Shell 離線快取；首次線上使用後，可在無網路狀態重新開啟工作台。
- 已載入的 JS / CSS / dynamic chunks 採 runtime cache，支援工具按需載入後離線使用。
- 建立 cache version / invalidation 機制，新版啟用時清理舊版快取。
- **隱私原則：** Service Worker 不快取使用者的 PDF / 圖片檔案，仍維持「免上傳、本機處理」定位。
- 新增 Node regression 與 Playwright E2E 驗證 Manifest / Service Worker wiring。

## 2026-09-05 — V3.1.2
- **Organizer 長文件 DOM / layout 效能：** 頁面卡片加入 CSS `content-visibility:auto`，讓視窗外頁面延後 layout / paint 工作，降低長文件初始渲染負擔。
- 加入 `contain-intrinsic-size:320px 420px` 作為離屏頁面保留的估算尺寸，避免因延後渲染造成版面高度劇烈變動。
- 保留既有 DOM 結構、SortableJS 跨檔拖曳、選取與 IntersectionObserver 預覽機制，不採用高風險的完整虛擬化。
- **統一 PDF 工具檔案加入 UX：** Split、Compress、Page Size、PDF → 圖片、文字提取、Page Number、PDF → Markdown、Metadata、圖片擷取、Crop、Watermark / Stamp 全部改用共用 `bindDrop()`，支援拖放與點擊選檔。
- `bindDrop()` 統一提供 drag-over 視覺回饋、工具指定檔案類型、單檔模式，以及拖放檔案格式驗證。
- Organizer 原有檔案拖放流程維持不變，與單檔 PDF 工具的加入體驗形成一致操作模式。
