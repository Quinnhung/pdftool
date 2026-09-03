# Qu's PDF 工作台｜變更歷程

> V2.x 為已完成的產品功能建置與穩定化階段；自 V3.0 起進入架構、效能與安全性升級階段。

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
- 驗證 12 個工具模組維持 lazy chunk，並統計 initial / lazy JS 大小。
- 新增 **300 KB initial JS budget**，避免後續功能開發讓首次載入體積無聲膨脹。
- `package.json`、網站標題與頁首版本同步至 V3.0.5。

## 2026-09-02 — V3.0.4
- **首次載入最佳化：** `app.js` 不再於初始載入時靜態引用 PDF engine / utility vendor。
- PDF.js、pdf-lib、SortableJS 及相關工具依實際操作以 dynamic import 載入，並保留載入後快取。
- **Cloudflare Pages 修正：** `_headers` 移至 Vite `public/`，確保 production build 會產生 `dist/_headers`。
- CI 同時驗證 `public/_headers` 與 `dist/_headers` 內容一致，避免安全標頭只存在於原始碼而未部署。
- 保留既有工具隔離與錯誤處理，不因單一工具載入失敗而影響整個工作台。
