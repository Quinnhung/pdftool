# PDF Tool 變更歷程

## 2026-08-24 — TEST PLAN Web Form
### 測試流程升級
- 將原本靜態 `TEST_PLAN.md` 改為 `test-plan.html` 互動式版本驗收表單。
- 每一項測試新增 **正常** / **修正** 二選一狀態。
- 選擇「修正」後顯示文字框，可填寫修改意見、錯誤訊息與重現步驟。
- 新增測試版本欄位與完成進度摘要。
- 新增「儲存到瀏覽器」：使用 localStorage 保留目前測試紀錄。
- 新增「載入上次紀錄」。
- 新增「匯出 Markdown」：將測試結果產生 `.md` 檔，方便後續上傳回 ChatGPT 進行分析與修正。
- 主工具首頁新增「✓ 測試驗收」入口。

### 設計原則
- 不將測試結果直接寫入 GitHub：避免在公開網站放置 GitHub Token / API 金鑰。
- 不需要後端，Cloudflare Pages 可直接提供此測試頁面。
- 測試資料預設只留在使用者瀏覽器，Markdown 匯出由使用者主動執行。
- 原 `TEST_PLAN.md` 的測試項目與已知限制已轉移至互動表單。

## 2026-08-23 — V2.7 文件處理強化
### 新增工具
- **PDF → Markdown**：將可選取文字輸出為 Markdown，保留基本頁面標題與分頁結構。
- **PDF 圖片擷取**：利用 PDF.js image objects 嘗試擷取內嵌影像並打包 ZIP；特殊影像無法擷取時明確提示改用「轉圖片」。
- **Metadata 清除**：清除常見 PDF Info Dictionary 欄位，包括 Title、Author、Subject、Keywords、Creator、Producer。

### 介面
- 工具列加入「PDF → Markdown」、「圖片擷取」、「Metadata 清除」。
- Hero 區與版本標示更新為 V2.7「文件處理強化」。
- Tool registry 延伸至新的獨立模組。

### 穩定性 / 維護
- 新增工具全部採獨立 `js/` module，不直接把大型程式碼塞回 `index.html`。
- `TEST_PLAN.md` 擴充 V2.7 回歸測試項目。
- 維持瀏覽器本機處理，不上傳 PDF。

### V2.7 明確限制
- PDF → Markdown 主要處理 PDF.js 可取得的可選取文字，不做 OCR 與複雜版面重建。
- 圖片擷取依 PDF.js 可取得的影像物件為準；掃描頁面等特殊情況不保證可直接取得原始圖片。
- PDF 密碼保護暫不實作：目前使用的 pdf-lib 1.17.1 沒有可靠的公開 PDF 加密 API；避免提供實際沒有加密效果的假功能。
- Bookmark 延續 V2.6 暫緩狀態。

## 2026-08-23 — V2.6 Architecture & Quality
### 架構
- 將原本單一 `index.html` 內的大型 JavaScript 拆成 `js/` 模組。
- 建立 `js/core.js` 作為 PDF.js、狀態、Undo / Redo、檔案讀取與共用 UI 基礎層。
- 建立各工具獨立模組，單一工具錯誤不應再直接中止整個前端初始化。
- `index.html` 降級為 App Shell，降低後續維護與版本修改風險。

### 新增功能
- **PDF 壓縮**：以重新渲染方式建立輕量圖片型 PDF，提供平衡 / 高壓縮兩種品質。
- **頁面尺寸統一**：A4 / A3 / A5 / Letter，支援保持比例與填滿頁面。
- 快速分割、轉圖片、文字提取、浮水印、頁碼全部改為獨立工具模組。

### Workspace / UX
- 恢復並強化視覺化拖曳排序。
- 支援同一 Workspace 內跨 PDF 群組移動頁面。
- 保留 Shift 連續選取、最前 / 最後、旋轉、複製、排除 / 恢復、刪除與 Undo / Redo。
- 頁面卡片加入拖曳游標與排序提示。

### 穩定性與測試
- 建立版本驗收測試清單，後續改為互動式 `test-plan.html`。
- 保留工具初始化錯誤畫面與重新整理入口。
- 保持 GitHub Pages / 純瀏覽器本機處理定位。

### V2.6 明確限制
- PDF 壓縮目前是重新渲染法，輸出為圖片型 PDF，因此不宣稱保留原始文字、向量與可選取性。
- PDF Bookmark 原訂為 V2.6 項目，但 `pdf-lib 1.17.1` 沒有公開 outline API；為避免使用未充分驗證的低階 PDF 寫入造成檔案損壞，本版暫不啟用 Bookmark，延後至後續版本驗證。

## 2026-08-23 — Repository Cleanup / Pre-V2.6
### Roadmap
- 新增 `Roadmap.md`，固定後續 V2.6～V3.x 開發優先順序、產品定位與不推薦功能。

### Repository Cleanup
- 移除誤放入 `main` 的 `JT-doc-tools` / `Jt-doc-tools` 參考資料。
- 移除不再作為正式入口的舊 `index.HTML`。
- 移除多餘的舊 `README.md`。
- 保留 `OLD/` 作為原始 V1 `index.html` 歷史封存。

## 2026-08-23 — V2.5.2 Stability Fix
- 找出 V2.5.1 按鈕全部無回應的真正原因：`renderText()` 的換行字串造成非法 JavaScript 跨行字串，使整支 `<script>` 無法解析。
- 文字提取改用明確的 `\n` 字串。
- 保留工具初始化錯誤畫面與重新整理入口。

## 2026-08-23 — V2.5.1 Stability Fix
- 修正 V2.5 再次出現的「工具列正常、工作區空白、所有功能無法使用」問題。
- 重建前端初始化流程，避免單一 JavaScript 語法 / 初始化錯誤造成整個工作區失效。

## 2026-08-23 — V2.5
- 將「分割」正式改名為「快速分割」。
- 定位為已知頁碼時的快速 PDF 分割工具。
- 整理 / 合併定位為可視化頁面整理與分割工作流。
- 快速分割支援多組頁碼規則。

## 2026-08-22 — V2.4.1
- 修正 V2.4 工具初始化錯誤造成工作區空白問題。
- 強化 PDF / JPG / PNG 預覽與 RWD。

## 2026-08-22 — V2.4
- 修正導覽列 JavaScript template literal 被當作文字顯示。
- 新增頁面最前 / 最後、旋轉、複製、排除 / 恢復、刪除。

## 2026-08-22 — V2.3
- 支援多 PDF / 圖片 Workspace 與跨檔案頁面整理。
- 新增複製頁面與自訂輸出檔名。

## 2026-08-22 — V2.2
- 強化頁面卡片、Shift 選取、批次操作與處理進度。

## 2026-08-22 — V2.1
- 建立 PDF 頁面工作區、縮圖、拖曳排序、批次操作、Undo / Redo 與 PDF.js Cache。

## 2026-08-22 — V2.0
- 建立新的 PDF 工作台首頁與本機處理產品定位。
- 原始 V1 封存至 `OLD/`。

## 2026-08-21 — V1 Archive
- 原始 `index.html` 封存至 `OLD/index.html`。

> 維護規則：後續每次正式修改 `main` 程式碼時，均同步在本檔追加日期、版本與變更摘要。
