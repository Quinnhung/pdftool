# PDF OCR Roadmap

> `Quinnhung/pdftool` 後續 OCR 擴充規劃
>
> 本文件作為後續開發計畫之一，先定義 OCR 的技術方向、V1 範圍與後續 Roadmap；實際實作時可依專案現況調整。

## 1. OCR 發展定位

`pdftool` 目前以瀏覽器本地 PDF 處理為核心。OCR 延伸應維持相同方向，優先採 **Browser-local、Lazy Loading、Engine-independent** 的架構。

OCR 第一階段不以 AI 文件理解為目標，而是先完成：

```text
PDF / Image
    ↓
OCR
    ↓
文字 + 座標 + 信心度
    ↓
TXT / JSON / Searchable PDF
```

最終 V1 的核心價值是：

> **掃描 PDF → OCR → 產生可搜尋、可選取、可複製文字的 Searchable PDF。**

---

## 2. OCR V1 目標

### P0：核心功能

- 圖片 OCR
  - PNG
  - JPG / JPEG
  - WebP
- PDF 多頁 OCR
- 繁體中文 OCR
- 英文 OCR
- OCR 進度顯示
- OCR 結果顯示
- TXT 匯出
- JSON 匯出
- OCR 工作取消（Cancel）
- 單頁失敗不影響其他頁面處理
- Searchable PDF
  - 保留原始頁面影像
  - 建立透明文字層
  - 支援 Ctrl+F 搜尋
  - 支援文字選取與複製

### V1 暫不納入

- AI 摘要
- AI 文件問答
- 表格辨識
- 完整版面重建
- 手寫辨識
- OCR → Word 的完整版面還原
- 伺服器端文件上傳 OCR

這些功能保留給後續版本。

---

## 3. OCR Engine 策略

### V1 首選：PaddleOCR.js

優先採用瀏覽器端 OCR，使文件可以在使用者裝置本地處理，不需要先上傳至伺服器。

概念架構：

```text
Browser
 ├─ PDF.js
 ├─ pdf-lib
 └─ PaddleOCR.js
       ↓
   Local OCR inference
```

### 未來：Umi-OCR Adapter

後續可加入 Umi-OCR 作為本機外部 OCR Engine，適合大量文件或需要不同 OCR 執行環境的情境。

OCR UI 不應直接依賴特定引擎，而應透過統一 Engine API：

```text
                ┌─ PaddleOCR.js
OCR UI → Engine ┤
                └─ Umi-OCR
```

這樣未來可以替換或增加 OCR 引擎，而不必重寫 UI 與 PDF 工作流程。

---

## 4. 建議檔案架構

```text
pdftool/
│
├─ js/
│  ├─ app.js
│  ├─ core.js
│  ├─ ocr.js
│  │
│  └─ ocr/
│     ├─ engine.js
│     ├─ paddle.js
│     ├─ pdf-render.js
│     ├─ normalize.js
│     └─ export.js
│
├─ src/
│  └─ pdf-engine.js
│
└─ PDFOCRRoadmap.md
```

### 模組職責

#### `js/ocr.js`

OCR 工具 UI 與工作流程：

- 檔案選擇
- OCR 設定
- 開始 / 取消 OCR
- 進度顯示
- 結果顯示
- 匯出操作

#### `js/ocr/engine.js`

定義 OCR Engine 的抽象介面。

概念 API：

```js
createOCREngine(options)
recognize(input, options)
dispose()
```

#### `js/ocr/paddle.js`

PaddleOCR.js Adapter，只負責與 PaddleOCR.js 溝通。

#### `js/ocr/pdf-render.js`

利用既有 PDF.js 將 PDF 逐頁渲染為 OCR 可使用的影像資料。

#### `js/ocr/normalize.js`

將不同 OCR Engine 的結果轉換成 `pdftool` 統一格式。

#### `js/ocr/export.js`

處理：

- TXT
- JSON
- Searchable PDF

---

## 5. 統一 OCR Result Format

OCR Engine 不應直接把原始結果交給 UI。

建議建立 `pdftool` 自有格式：

```js
{
  pages: [
    {
      page: 1,
      width: 2480,
      height: 3508,
      items: [
        {
          text: "環境部",
          score: 0.98,
          poly: [
            [100, 120],
            [350, 120],
            [350, 180],
            [100, 180]
          ]
        }
      ]
    }
  ]
}
```

其中：

- `page`：PDF 頁碼
- `width` / `height`：OCR 影像座標尺寸
- `text`：辨識文字
- `score`：辨識信心度
- `poly`：文字區塊座標

這個格式是後續 Searchable PDF、Highlight、OCR 搜尋、版面分析與 AI 文件理解的共同基礎。

---

## 6. PDF OCR 處理流程

V1 採逐頁處理，避免一次將整份 PDF 轉成大量影像造成記憶體壓力。

```text
PDF
 ↓
PDF.js
 ↓
Page 1 → Canvas → OCR → release
Page 2 → Canvas → OCR → release
Page 3 → Canvas → OCR → release
...
 ↓
Normalized OCR Result
```

每頁完成後即可釋放暫存影像資源。

### 重要原則

- Page-by-page
- 可顯示即時進度
- 可取消
- 單頁失敗不應讓整份工作失敗
- 大型 PDF 不應一次建立所有頁面的高解析影像

---

## 7. Searchable PDF

Searchable PDF 是 OCR V1 的主要完成指標。

處理流程：

```text
原始掃描 PDF
      ↓
PDF.js
      ↓
逐頁取得影像
      ↓
PaddleOCR
      ↓
文字 + 座標
      ↓
pdf-lib
      ↓
透明文字 Layer
      ↓
原始影像 + OCR 文字層
      ↓
Searchable PDF
```

輸出的 PDF 應具備：

- 原始視覺內容維持不變
- OCR 文字位於透明文字層
- Ctrl+F 可以搜尋
- 可以選取文字
- 可以複製文字

---

## 8. `app.js` 整合策略

目前 `pdftool` 已採用功能模組 dynamic import 與重型 Vendor Engine lazy loading。

OCR 應延續相同設計。

概念上加入：

```js
const toolLoaders = {
  // existing tools...
  ocr: () => import('./ocr.js').then(m => m.renderOCR)
};
```

不要在應用程式啟動時直接載入 PaddleOCR。

建議：

```text
開啟 pdftool
  ↓
不載入 OCR
  ↓
使用者點選 OCR
  ↓
載入 ocr.js
  ↓
第一次 OCR 時才載入 PaddleOCR Engine
```

目的：避免 OCR 模型與相關 runtime 影響一般 PDF 工具的初始載入速度。

---

## 9. OCR UI V1

建議保持簡單，先完成核心工作流：

```text
┌────────────────────────────────────┐
│ OCR 文字辨識                       │
│ 將 PDF 或圖片轉換為可搜尋文字       │
├────────────────────────────────────┤
│ [ 拖曳 PDF / 圖片到這裡 ]            │
├────────────────────────────────────┤
│ OCR 語言： [繁體中文 ▼]             │
│ 品質：     ○ 快速 ● 標準 ○ 高品質   │
│                                    │
│             [ 開始 OCR ]            │
├────────────────────────────────────┤
│ OCR 進度                           │
│ ████████████░░░░ 68%               │
│ 第 17 / 25 頁                       │
├────────────────────────────────────┤
│ OCR 結果                           │
│ ...                                │
├────────────────────────────────────┤
│ [複製文字] [TXT] [JSON] [搜尋型PDF] │
└────────────────────────────────────┘
```

V1 不需要先加入複雜的版面編輯器。

---

# 10. Development Roadmap

## Phase 0 — OCR Architecture

目標：建立 OCR 基礎架構。

- [ ] 建立 `js/ocr.js`
- [ ] 建立 `js/ocr/` 模組
- [ ] 建立 OCR Engine interface
- [ ] 建立 normalized OCR result
- [ ] `app.js` 加入 OCR tool loader
- [ ] 建立 OCR 工具 UI 骨架

完成標準：

> OCR 工具可以被載入，且 UI / Engine 架構已經獨立，但尚未完成實際辨識。

---

## Phase 1 — Image OCR

目標：先打通 OCR Engine → Normalize → UI。

- [ ] 整合 PaddleOCR.js
- [ ] JPG / JPEG
- [ ] PNG
- [ ] WebP
- [ ] 繁體中文
- [ ] 英文
- [ ] OCR 進度
- [ ] 文字結果顯示
- [ ] 複製文字
- [ ] TXT 匯出

完成標準：

> 使用者可以在瀏覽器本地將圖片轉換成 OCR 文字。

---

## Phase 2 — PDF OCR

目標：建立多頁 PDF OCR 工作流程。

- [ ] PDF.js 逐頁渲染
- [ ] 多頁 OCR
- [ ] 頁面進度
- [ ] Cancel
- [ ] 單頁錯誤隔離
- [ ] 大型 PDF 記憶體控制
- [ ] OCR 結果依頁保存

完成標準：

> 使用者可以將多頁掃描 PDF 在瀏覽器本地逐頁 OCR。

---

## Phase 3 — Searchable PDF / OCR V1 Release

這是第一個正式 OCR 版本。

- [ ] OCR Result → pdf-lib
- [ ] 建立透明文字層
- [ ] 保留原始影像
- [ ] Ctrl+F 搜尋
- [ ] 文字選取
- [ ] 文字複製
- [ ] Searchable PDF 匯出
- [ ] TXT 匯出
- [ ] JSON 匯出
- [ ] 大型 PDF 測試
- [ ] 錯誤處理與使用者提示

### OCR V1 完成定義

> **Image OCR + PDF OCR + TXT/JSON Export + Searchable PDF**

---

# 11. V1.1 Roadmap

OCR V1 穩定後，再增加使用者可視化能力。

- [ ] OCR bounding box 視覺化
- [ ] 點擊文字區塊查看辨識結果
- [ ] 顯示 confidence score
- [ ] OCR 文字搜尋
- [ ] OCR Highlight
- [ ] OCR 結果編輯
- [ ] 單頁重新 OCR

概念：

```text
原始文件
   ↓
OCR bounding boxes
   ↓
點擊文字
   ↓
顯示 text / confidence / page
```

---

# 12. V2 Roadmap — Multiple OCR Engines

加入第二套 OCR Engine，建立真正的多引擎架構。

```text
              ┌─ PaddleOCR.js
OCR Engine ────┤
              └─ Umi-OCR
```

- [ ] Umi-OCR Adapter
- [ ] Engine 選擇 UI
- [ ] Engine capability detection
- [ ] Engine fallback strategy
- [ ] OCR Engine 設定保存
- [ ] 大量文件處理策略

UI 不應綁定任何特定 OCR Engine。

---

# 13. V2.x Roadmap — Document OCR

在基本 OCR 穩定後，逐步增加文件結構能力：

- [ ] OCR → Markdown
- [ ] OCR → 結構化 JSON
- [ ] OCR 搜尋
- [ ] 文件文字區塊排序
- [ ] Layout analysis
- [ ] 表格辨識研究
- [ ] 文件欄位抽取
- [ ] OCR 結果與原 PDF 頁面互相定位

此階段的目標是從：

> OCR 文字

進一步提升到：

> 文件結構。

---

# 14. V3 Roadmap — OCR + AI

AI 功能延後到 OCR 與文件結構穩定後再加入。

```text
PDF
 ↓
OCR
 ↓
Document Model
 ↓
AI
 ├─ 摘要
 ├─ 文件問答
 ├─ 關鍵字
 ├─ 分類
 ├─ 資訊抽取
 ├─ 文件比較
 └─ 表格理解
```

可能的產品方向：

- [ ] OCR → AI 摘要
- [ ] OCR → 文件問答
- [ ] OCR → 關鍵資訊抽取
- [ ] OCR 文件比較
- [ ] OCR + AI 搜尋

AI 不應成為 OCR V1 的必要依賴。

---

# 15. 技術設計原則

## 15.1 Browser-first

優先在瀏覽器本地執行 OCR，降低文件上傳與隱私風險。

## 15.2 Engine-independent

UI、PDF 流程與 OCR Engine 分離。

## 15.3 Lazy loading

OCR 與模型只有在使用者啟動 OCR 功能後才載入。

## 15.4 Page-by-page

PDF 採逐頁 OCR，避免大量影像同時佔用記憶體。

## 15.5 Normalized result

所有 OCR Engine 都必須轉換成 `pdftool` 統一格式。

## 15.6 Searchable PDF first

V1 的主要價值不是單純顯示 OCR 文字，而是讓掃描 PDF 重新具備搜尋、選取與複製能力。

## 15.7 AI later

先建立穩定 OCR 與 Document Layer，再延伸 AI。

---

# 16. 最終產品藍圖

```text
                         Qu's PDF Tool
                              │
        ┌─────────────────────┼─────────────────────┐
        │                     │                     │
     PDF Tools             OCR Engine          Document AI
        │                     │                     │
 ┌──────┼──────┐        ┌─────┴─────┐        ┌─────┴─────┐
 │      │      │        │           │        │           │
Merge  Split  Edit   PaddleOCR   Umi-OCR   Summary     Q&A
 │      │      │        │           │        │           │
Compress Crop ...      Browser     Local    Extract   Compare
                         │           │
                         └─────┬─────┘
                               │
                        Normalized OCR
                               │
                ┌──────────────┼──────────────┐
                │              │              │
               TXT           JSON      Searchable PDF
                │              │              │
                └──────────────┼──────────────┘
                               │
                         Document Layer
```

---

# 17. 第一個 OCR 開發里程碑

若開始實作，本 Roadmap 的第一個具體里程碑為：

> **OCR V1：Browser-local PaddleOCR.js → PDF.js 分頁渲染 → 統一 OCR Result → pdf-lib 建立透明文字層 → 產出可搜尋 PDF。**

這個里程碑完成後，`pdftool` 將由單純的 PDF 編輯 / 處理工具，進一步具備文件 OCR 基礎能力，並為後續 OCR 搜尋、文件結構化與 AI 文件理解預留架構。
