# Qu's PDF 工作台｜變更歷程

> V2.x 為已完成的產品功能建置與穩定化階段；自 V3.0 起進入架構、效能與安全性升級階段。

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

## 2026-09-02 — V3.0.3
- PDF.js / pdf-lib 改為真正的「使用時才載入」，PDF.js Worker 也跟隨延遲載入。
- CI 加入 security headers 與 lazy-loading 回歸驗證。

## 2026-09-02 — V3.0.2
- **安全性強化：** Cloudflare Pages CSP 正式移至 HTTP Response Header。
- CSP 加入 `frame-ancestors 'none'`、`form-action 'self'`，並補上 `X-Content-Type-Options`、`Referrer-Policy`、`Permissions-Policy`。

