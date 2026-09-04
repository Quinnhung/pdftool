# Qu's PDF 工作台｜變更歷程

> V2.x 為已完成的產品功能建置與穩定化階段；自 V3.0 起進入架構、效能與安全性升級階段。

## 2026-09-04 — V3.1.0
- **效能 / 記憶體生命週期第一階段：** Organizer 在「移除檔案」與「清空工作區」後主動呼叫 `prunePDFCache()`，即時釋放已不再使用的 PDF.js document / worker 資源。
- 新增工具回歸測試，保護上述 PDF cache cleanup 行為，避免後續重構回歸。
- `package.json`、網站標題與頁首版本同步至 **V3.1.0**。
- V3.1 將以「記憶體生命週期 → 大型 PDF 渲染 → 匯出峰值 → 行動裝置負載」順序進行效能優化；先保守改善資源釋放，不改變既有 PDF 輸出行為。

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
- 網站標題與頁首版本同步至 **V3.0.7**。

## 2026-09-03 — V3.0.6
- **PDF.js 記憶體生命週期強化：** 新增 `prunePDFCache()`，依目前工作區仍使用的 PDF 檔案清理已不再需要的 PDF.js document cache。
- 清理時呼叫 PDF.js `document.destroy()`，避免移除檔案或 Undo / Redo 還原後長期保留不必要的 PDF document / worker 資源。
- **V3.0.5 CI 阻塞修正：** bundle checker 支援 Vite 7 manifest 的 HTML / hashed entry 形式，並在 entry 找不到時輸出可診斷的 manifest 清單。
- `package.json`、網站標題與頁首版本同步至 **V3.0.6**。

## 2026-09-02 — V3.0.5
- **Bundle 效能回歸檢查：** production build 後由 `scripts/check-bundle.mjs` 解析 Vite manifest。
- 驗證初始 JS 不會靜態帶入 PDF engine / PDF.js / pdf-lib / JSZip / SortableJS 等重型 chunk。
- 驗證 12 個工具模組維持 lazy chunk，並新增 300 KB initial JS budget。
- `package.json`、網站標題與頁首版本同步至 V3.0.5。

## 2026-09-02 — V3.0.4
- **首次載入最佳化：** `app.js` 不再於初始載入時靜態引用 PDF engine / utility vendor。
- PDF.js、pdf-lib、SortableJS 及相關工具依實際操作以 dynamic import 載入，並保留載入後快取。
- **Cloudflare Pages 修正：** `_headers` 移至 Vite `public/`，確保 production build 會產生 `dist/_headers`。