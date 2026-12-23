# Qu's PDF 工作台｜V3.2.3 UI 五狀態驗收矩陣

> **2026-12-23 註：** V3.3.0 起介面改為「一份文件、四個步驟」，本文件中的 12 個工具與各自的拖放區已移除，內容僅供回顧。新介面的驗收清單在 `test-plan.html`（`src/test-plan.js`），自動化測試在 `tests/e2e/app.spec.mjs`、`outputs.spec.mjs`、`ops.spec.mjs`。

> 目的：讓任何接手人員可以快速確認各工具是否遵循同一套操作心智模型。
>
> 本文件是 **程式碼靜態盤點 + 驗收規格 + 自動化 Smoke Coverage**；「程式已具備」不等於「四種裝置皆已人工操作驗證」。完成 V3.2.3 前仍需進行瀏覽器實機回歸。

## 一、共用五狀態定義

| 狀態 | 使用者應看到 | 驗收重點 |
|---|---|---|
| 未加入 | 明確知道可拖放／點擊選檔，以及支援格式 | 不應讓使用者猜下一步 |
| 已加入 | 顯示檔名、檔案類型、可重新選擇 | 長檔名不可破壞版面 |
| 處理中 | 主要操作鎖定、明確顯示處理中 | 不可重複觸發 |
| 完成／無結果 | 清楚知道結果是否產生，以及下一步 | 成功與「沒有結果」不可混淆 |
| 失敗 | 能理解失敗，且可重新執行 | 不應要求重新整理頁面才能重試 |

## 二、工具靜態驗收矩陣

| 工具 | 未加入 | 已加入 | 處理中 | 完成／無結果 | 失敗／重試 | 目前狀態 |
|---|---|---|---|---|---|---|
| 整理 / 合併 Organizer | 多檔拖放／加入 | 工作區顯示檔案與頁面 | 匯出／長流程需實機驗證 | Export 結果需實機驗證 | Toast／流程需實機驗證 | 🟡 回歸驗證 |
| 快速分割 | ✅ Core `bindDrop()` | ✅ `setDropFileState()` | ✅ App Shell `bindActionState()` | ⚠️ 實機確認輸出回饋 | ⚠️ 實機確認重試 | 🟡 |
| PDF → 圖片 | ✅ | ✅ | ✅ | ⚠️ 實機確認下載／結果 | ⚠️ 實機確認 | 🟡 |
| 文字提取 | ✅ | ✅ | ✅ | ⚠️ 實機確認結果區 | ⚠️ 實機確認 | 🟡 |
| PDF → Markdown | ✅ | ✅ | ✅ | ⚠️ 實機確認下載／結果 | ⚠️ 實機確認 | 🟡 |
| PDF 壓縮 | ✅ | ✅ | ✅ | ⚠️ 實機確認輸出 | ⚠️ 實機確認 | 🟡 |
| 頁碼 | ✅ | ✅ | ✅ | ⚠️ 實機確認預覽／輸出 | ⚠️ 實機確認 | 🟡 |
| 頁面尺寸 | ✅ | ✅ | ✅ | ⚠️ 實機確認輸出 | ⚠️ 實機確認 | 🟡 |
| Metadata | ✅ | ✅ | ✅ | ⚠️ Metadata 專屬結果需實機確認 | ⚠️ 實機確認 | 🟡 |
| 擷取圖片 | ✅ | ✅ | ⚠️ 開始時的進度 toast 會提早解除鎖定 | ✅ 成功／無結果 Toast（2026-12-02 修正 JSZip 與影像讀取，E2E 覆蓋） | ✅ 失敗後可重試 | 🟡 |
| Crop | ✅ Core `bindDrop()` | ✅ 單檔自動同步 | ✅ Current / All 均綁定 | ⚠️ 實機確認 | ⚠️ 實機確認 | 🟡 |
| 浮水印 / 印章 | ✅ Core `bindDrop()` | ✅ 單檔自動同步 | ✅ App Shell 主要輸出按鈕 | ⚠️ 成功 Toast；需實機確認下載 | ⚠️ 失敗 Toast；需實機確認重試 | 🟡 特殊工具 |

## 三、共用機制對照

### 檔案加入

- `js/core.js`：`bindDrop()` 統一 Drop Zone 初始文案與檔案格式驗證。
- `bindDrop()` 在 `multiple=false` 時自動呼叫 `setDropFileState()`。
- 單檔工具因此不必各自維護「已選檔案」HTML。

### 處理中

- `js/core.js`：`setToolBusy()` 統一 disabled、`aria-busy`、按鈕文字恢復。
- `bindActionState()` 以捕獲階段攔截主要按鈕，先鎖定 UI，再等待 `#status` 更新恢復。
- App Shell 對一般工具主要輸出按鈕統一套用。
- Crop 的 Current / All 兩個輸出入口另外明確綁定。

### 完成／失敗

- 不強制所有工具使用相同結果版型。
- 保留各工具既有 Toast、結果區、下載行為。
- 驗收重點是：使用者是否能辨識「已完成／沒有結果／失敗」，以及失敗後是否能直接重試。

## 四、自動化 Responsive Smoke Coverage

`tests/e2e/app.spec.mjs` 已新增四種目標 viewport 的自動化 Smoke：

| Viewport | 尺寸 | 自動檢查 |
|---|---:|---|
| Desktop Wide | 1440×900 | Shell、Panel、水平溢位、Watermark、Crop |
| Laptop | 1280×800 | Shell、Panel、水平溢位、Watermark、Crop |
| Mobile Portrait | 390×844 | Shell、Panel、水平溢位、Watermark、Crop |
| Mobile Landscape | 844×390 | Shell、Panel、水平溢位、Watermark、Crop |

另外加入：
- Watermark `#wmGo` 已被 App Shell 綁定 `data-action-state-bound`。
- Crop `#cropGoCurrent` / `#cropGoAll` 已被 App Shell 綁定 `data-action-state-bound`。
- 自動化檢查只驗證「共用處理狀態綁定存在」，不假裝已完成實際 PDF 輸出驗證。

## Watermark / Stamp 已回報實機驗收（2026-10-04）

使用者確認以下 Watermark 圖片輸出項目均正常：
- PNG 圖片輸出：OK
- JPEG 圖片輸出：OK
- 多頁 PDF：OK
- Rotate PDF：OK

以上為人工實機驗收回報，不代表 Playwright E2E 或 GitHub Actions CI 已通過。其他工具及四種 viewport 仍依下方矩陣逐項驗收。

## 五、V3.2.3 實機驗收矩陣

每個工具至少在以下四種尺寸檢查：

| Viewport | 主要檢查 |
|---|---|
| Desktop Wide | 1440×900；工具雙欄、輸出按鈕、結果區 |
| Laptop | 1280×800；欄位不擁擠、長檔名、設定區 |
| Mobile Portrait | 390×844；觸控、按鈕、Drop Zone、水平溢位 |
| Mobile Landscape | 844×390；高度不足時主要操作仍可見 |

### 每個工具的最小操作流程

1. 開啟工具，確認「未加入」文案與支援格式。
2. 點擊選檔，確認檔名／類型與「點擊可重新選擇」。
3. 連續快速點擊主要輸出按鈕，確認只會產生一次處理。
4. 等待成功，確認輸出／結果可辨識。
5. 用會產生無結果的輸入，確認「無結果」與成功不同。
6. 用可預期失敗的情境，確認錯誤訊息可理解。
7. 失敗後直接再次執行，確認不必重新選檔或重新整理。

## 六、完成條件

V3.2.3 UI / UX 整併只有在以下條件都完成後才視為可結案：

- [ ] 所有單檔工具均使用共用 selected-file 模式，或有明確工具專屬理由。
- [ ] 所有主要輸出按鈕均有一致的處理中鎖定行為。
- [ ] Watermark / Stamp 特殊流程完成實機驗收。
- [ ] 四種 viewport 完成 Responsive 回歸。
- [ ] Organizer 完成完整流程回歸：加入 → 排序 → Rotate → Mirror → N-up → Undo / Redo → Export。
- [ ] 失敗後重試不需要重新整理頁面。
- [ ] 驗收結果同步記錄於 `history.md` 與 `Roadmap.md`。
