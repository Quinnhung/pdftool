# Qu's PDF 工作台｜變更歷程

> V2.x 為已完成的產品功能建置與穩定化階段；自 V3.0 起進入架構、效能與安全性升級階段。

## 2026-09-02 — V3.0.4
- **首次載入最佳化：** `app.js` 不再於初始載入時靜態引用 PDF engine / utility vendor。
- PDF.js、pdf-lib、SortableJS 及相關工具依實際操作以 dynamic import 載入，並保留載入後快取。
- **Cloudflare Pages 修正：** `_headers` 移至 Vite `public/`，確保 production build 會產生 `dist/_headers`。
- CI 同時驗證 `public/_headers` 與 `dist/_headers` 內容一致，避免安全標頭只存在於原始碼而未部署。
- 保留既有工具隔離與錯誤處理，不因單一工具載入失敗而影響整個工作台。

## 2026-09-02 — V3.0.3
- PDF.js / pdf-lib 改為真正的「使用時才載入」，PDF.js Worker 也跟隨延遲載入。
- CI 加入 security headers 與 lazy-loading 回歸驗證。

## 2026-09-02 — V3.0.2
- **安全性強化：** Cloudflare Pages CSP 正式移至 HTTP Response Header。
- CSP 加入 `frame-ancestors 'none'`、`form-action 'self'`，並補上 `X-Content-Type-Options`、`Referrer-Policy`、`Permissions-Policy`。
- 靜態 `/assets/*` 啟用長效 immutable cache，降低重複下載。
- 移除 `index.html` 的 meta CSP，避免與 HTTP CSP 重複。

## 2026-09-02 — V3.0.1
- `package.json` 維持 V3.0.1 與目前已驗收的第三方依賴版本。
- PDF 工具改為依使用者選擇 dynamic import；工具載入失敗時只影響該工具，不讓整個工作台失效。
- **頁面裁切座標修正：** 預覽與實際 PDF 輸出座標統一，已由使用者驗收正常。
- Vite production build 開啟 manifest，GitHub Actions 改以 manifest 實際驗證 dynamic import 與 PDF engine chunk。
- CI 暫採 `npm install`，尚未宣稱 `package-lock.json` / `npm ci` 完成。

## 2026-08-30 — V3.0.0 建置與部署架構修正
- 修正 Vite production build 與 Cloudflare Pages 部署問題。
- 正式部署環境為 **Cloudflare Pages**，Build command `npm run build`、output `dist`。
- GitHub Actions 僅保留 CI Build 驗證用途。
- PDF.js worker 改由本地建置資源提供。
- 移除 HTML meta CSP 中無法有效設定的 `frame-ancestors`，消除 Console 警告。
- Cloudflare Production 部署後，既有核心功能 1～5 驗收正常。

## V2.x 關鍵里程碑摘要

### V2.8 — 頁面工具與浮水印 / 印章
- **V2.8.1：頁面裁切** — 可視化框選、固定比例、逐頁裁切、目前頁單獨輸出與全部頁面套用。
- **V2.8.2～V2.8.5：浮水印 / 印章** — 文字、圖片、日期章、外框、日期後文字、間距、顏色、尺寸、透明度、Rotate 座標、滑鼠拖曳定位、X/Y 微調與樣式儲存。
- 修正浮水印 Canvas 預覽、拖曳、Rotate、日期章外框及輸出問題。

### V2.7 — 文件處理強化
- **V2.7.1～V2.7.5 整合：** 多 PDF Workspace、跨檔案頁面整理、檔案上下移 / 移除、頁面移到最前 / 最後、複製、旋轉、排除 / 恢復、Undo / Redo、快速分割、奇偶頁規則、Rotate 座標初始化、頁碼與頁面尺寸。
- 核心功能經實際操作與輸出 PDF 驗收。

### V2.6 — 模組化與品質基礎
- JavaScript 工具模組化、工具隔離與驗收流程建立。
- 清理不需要的參考資料與舊檔，保留 `OLD/` 原始版本封存。

### V2.0～V2.5 — Workspace 基礎
- 建立本機處理、多 PDF / 圖片 Workspace、縮圖、拖曳排序、批次操作、Undo / Redo。
- 補足檔案層級、頁面層級與跨檔案頁面整理。
- 「分割」定位為 **快速分割**，支援已知頁碼、頁碼範圍及奇偶頁等快速處理。

---

## 維護規則
- 正式版本修改同步追加精簡摘要。
- 同一版本的 Bug Fix 合併記錄，不保留過度細碎的過渡紀錄。
- 已完成且不需追蹤的歷史細節以版本里程碑保存。