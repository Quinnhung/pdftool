## 2026-09-06 — V3.1.3
- **PWA / Offline：** 新增 Web App Manifest，支援以獨立 Web App 形式啟動工作台。
- 新增 Service Worker，建立 App Shell 離線快取；首次線上使用後，可在無網路狀態重新開啟工作台。
- 已載入的 JS / CSS / dynamic chunks 採 runtime cache，支援工具按需載入後離線使用。
- 建立 cache version / invalidation 機制，新版啟用時清理舊版快取。
- **隱私原則：** Service Worker 不快取使用者的 PDF / 圖片檔案，仍維持「免上傳、本機處理」定位。
- 新增 Node regression 與 Playwright E2E 驗證 Manifest / Service Worker wiring。
- `package.json`、網站標題與頁首版本同步至 **V3.1.3**。

# Qu's PDF 工作台｜變更歷程

> V2.x 為已完成的產品功能建置與穩定化階段；自 V3.0 起進入架構、效能與安全性升級階段。

## 2026-09-05 — V3.1.2
- **Organizer 長文件 DOM / layout 效能：** 頁面卡片加入 CSS `content-visibility:auto`，讓視窗外頁面延後 layout / paint 工作，降低長文件初始渲染負擔。
- 加入 `contain-intrinsic-size:320px 420px` 作為離屏頁面保留的估算尺寸，避免因延後渲染造成版面高度劇烈變動。
- 保留既有 DOM 結構、SortableJS 跨檔拖曳、選取與 IntersectionObserver 預覽機制，不採用高風險的完整虛擬化。
- **統一 PDF 工具檔案加入 UX：** Split、Compress、Page Size、PDF → 圖片、文字提取、Page Number、PDF → Markdown、Metadata、圖片擷取、Crop、Watermark / Stamp 全部改用共用 `bindDrop()`，支援拖放與點擊選檔。
- `bindDrop()` 統一提供 drag-over 視覺回饋、工具指定檔案類型、單檔模式，以及拖放檔案格式驗證。
- Organizer 原有檔案拖放流程維持不變，與單檔 PDF 工具的加入體驗形成一致操作模式。
- 新增回歸測試，保護 shared file drop、各 PDF 工具綁定與檔案格式驗證。
- `package.json`、網站標題與頁首版本維持 **V3.1.2**。

## 2026-09-04 — V3.1.1
- **大型 PDF / Organizer 預覽效能：** 頁面縮圖改採 `IntersectionObserver`，只優先渲染視窗附近的頁面，避免長文件一次建立大量 PDF.js render task 與 Canvas。
- 預覽區使用 `500px` root margin，讓使用者接近頁面時提前準備縮圖，同時維持滾動體驗。
- PDF 頁面預覽完成後主動 `cleanup()`，降低長文件瀏覽的資源累積。
- Organizer 匯出時依各來源 PDF 的「最後使用頁」即時移除 `srcCache` 項目，降低多檔案合併時長時間持有來源 PDF document 的記憶體峰值。
- 新增回歸測試，保護 viewport rendering、PDF page cleanup 與 export source-cache release。
- `package.json`、網站標題與頁首版本同步至 **V3.1.1**。

## 2026-09-04 — V3.1.0
- **效能 / 記憶體生命週期：** Organizer 在「移除檔案」與「清空工作區」後主動呼叫 `prunePDFCache()`，即時釋放已不再使用的 PDF.js document / worker 資源。
- **大型 PDF / 圖片轉換：** PDF → JPG 逐頁完成後釋放 PDF Page 與 Canvas，降低長時間轉換的累積負載。
- 建立並強化工具回歸測試，保護上述資源生命週期行為。
- `package.json`、網站標題與頁首版本同步至 **V3.1.0**。
- V3.1 效能階段已完成第一輪資源釋放優化，進入整體 CI / E2E 驗收。

## 2026-09-04 — V3.0.9
- **Browser E2E 測試基礎建設：** 導入 Playwright，建立 Chromium 桌面與行動版 smoke tests。
- E2E 驗證首頁啟動、12 個工具切換、theme toggle、測試驗收頁入口，並監測 page error。
- GitHub Actions CI 新增 Chromium 安裝與 `npm run test:e2e`，讓瀏覽器層回歸測試進入正式 CI。
- `package.json`、網站標題與頁首版本同步至 **V3.0.9**。

## 2026-09-04 — V3.0.8
- **工具回歸測試擴充：** 新增 Crop、Watermark / Stamp、Page Number、Page Size 的回歸覆蓋。
- Crop 加入幾何邊界與固定比例 / 輸出格式驗證；其餘工具先以關鍵 UI / 行為 source invariant 建立保護網。
- 為後續 E2E 與實際 PDF 輸出驗收建立測試基礎。

## 2026-09-03 — V3.0.7
- **Automated Regression Test 基礎建設：** 新增 Node.js `node:test` 核心回歸測試，覆蓋 HTML escaping、頁面展平順序、Undo / Redo、PDF cache pruning，以及 PDF / JPG / PNG 檔案讀取與篩選。
- **PDF 功能回歸測試擴充：** 新增 Split 頁碼解析（單頁、逗號列表、範圍、去重、反向範圍、錯誤頁碼）及 Organizer Rotate 角度正規化 / 頁面尺寸配置測試。
- `package.json` 新增 `npm test` 指令。
- GitHub Actions CI 在 production build 前自動執行 regression tests；測試失敗時直接阻止後續 build 驗證。

## 2026-09-03 — V3.0.6
- **PDF.js 記憶體生命週期強化：** 新增 `prunePDFCache()`，依目前工作區仍使用的 PDF 檔案清理已不再需要的 PDF.js document cache。
- 清理時呼叫 PDF.js `document.destroy()`，避免移除檔案或 Undo / Redo 還原後長期保留不必要的 PDF document / worker 資源。
- **V3.0.5 CI 阻塞修正：** bundle checker 支援 Vite 7 manifest 的 HTML / hashed entry 形式，並在 entry 找不到時輸出可診斷的 manifest 清單。
