# Qu's PDF 工作台｜變更歷程

> V2.x 為已完成的產品功能建置與穩定化階段；自 V3.0 起進入架構、效能與安全性升級階段。

## 2026-08-30 — V3.0.1（進行中）
- `package.json` 版本更新至 V3.0.1，維持目前已驗收的第三方依賴版本，避免無關升級造成回歸。
- 建立 PDF 核心與 utility 的 lazy-loader 基礎，準備將大型 PDF 引擎與輔助套件由首次載入改為按需載入。
- `src/pdf-engine.js`：提供 PDF.js / pdf-lib 單例載入介面。
- `src/utility-vendor.js`：提供 JSZip / SortableJS 單例載入介面。
- 本階段尚未宣稱全面 Lazy Load 或 `package-lock.json` / `npm ci` 已完成；待正式 npm 依賴解析與既有工具逐步接入後再驗收。

## 2026-08-30 — V3.0.0 建置與部署架構修正
- 修正 Vite production build 因 `src/main.js` 使用 top-level `await import()` 而無法以 ES2020 完成建置的問題。
- 改為一般 dynamic import，保留既有模組化與按需載入方向。
- 確認 Vite production build 可成功產生 `dist/`。
- **正式部署環境確認為 Cloudflare Pages，而非 GitHub Pages。**
- 新增 `wrangler.toml`，指定 Cloudflare Pages 建置輸出目錄為 `./dist`。
- 移除不適用的 GitHub Pages deployment workflow，GitHub Actions 僅保留 CI Build 驗證用途。
- Cloudflare Pages 正式建置設定：Build command `npm run build`、Build output directory `dist`。
- 移除 HTML meta CSP 中無法有效透過 meta 設定的 `frame-ancestors`，避免瀏覽器 Console 警告。
- Cloudflare Production 實際部署後，既有 1～5 項核心功能驗收正常。

## 2026-08-29 — V3.0.0 架構升級啟動
- Roadmap 主線由 V2.x 轉為 V3.x，優先處理建置、依賴管理、模組化、效能、記憶體、安全與自動化測試。
- V2.x 歷程整合為下方關鍵里程碑摘要，刪除過度細碎、重複及已失去時效的過渡修正。
- 建立 Vite + npm 建置基礎、固定第三方版本、Tailwind 本地建置流程與瀏覽器相容橋接。
- PDF.js worker 改由本地建置資源提供，避免正式 V3 runtime 依賴 CDN。
- 首頁加入基礎 CSP，限制腳本、Worker、資源與連線來源。
- 新增 CI build workflow。

## V2.x 關鍵里程碑摘要

### V2.8 — 頁面工具與浮水印 / 印章
- **V2.8.1：頁面裁切** — 可視化框選、固定比例、逐頁裁切、目前頁單獨輸出與全部頁面套用；修正預覽 render 與座標問題。
- **V2.8.2～V2.8.5：浮水印 / 印章** — 建立文字、圖片、日期章；加入實用外框、日期後文字、間距、顏色、尺寸、透明度、Rotate 座標、滑鼠拖曳定位與 X/Y 微調；加入樣式儲存 / 載入 / 刪除。
- 浮水印預覽採 Canvas 隔離與 render 保護，解決拖曳時 PDF.js 重複 render 問題。
- 日期章外框依實際需求修正，移除不需要的菱形 / 圓形，保留兩種對角圓角形式。

### V2.7 — 文件處理強化 / Workspace 穩定化
- **V2.7.1～V2.7.5 整合完成：** 多 PDF Workspace、跨檔案頁面整理、檔案上下移 / 移除、頁面移到最前 / 最後、複製、旋轉、排除 / 恢復、Undo / Redo、快速分割、奇偶頁規則、Rotate 座標初始化、頁碼與頁面尺寸。
- 既有核心功能均以實際操作與輸出 PDF 驗收。

### V2.6 — 模組化與品質基礎
- JavaScript 工具模組化、工具隔離與測試 / 驗收流程建立。
- 清理 main 中不需要的 JT-doc-tools 參考資料與舊檔，保留 `OLD/` 作為原始版本封存。

### V2.0～V2.5 — Workspace 基礎建立與穩定化
- 建立「本機處理、不需上傳」的 PDF 工作台定位。
- 建立多 PDF / 圖片 Workspace、縮圖、拖曳排序、Shift 選取、批次操作、Undo / Redo。
- 補足檔案層級與頁面層級操作，以及跨檔案頁面整理。
- 「分割」重新定位為 **快速分割**，專注於已知頁碼、頁碼範圍與奇偶頁等快速處理。
- 多次修正初始化、模組失效、頁面預覽與操作按鈕無回應等穩定性問題，逐步導入工具隔離。

---

## 維護規則
- 後續每次正式修改 `main` 程式碼時，均同步在本檔追加日期、版本與精簡變更摘要。
- Bug Fix 若屬同一版本，合併記錄於該版本，不保留過度細碎的中間過渡紀錄。
- 已完成且不再需要追蹤的歷史細節，以版本里程碑摘要保存即可。