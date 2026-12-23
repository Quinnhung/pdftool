# Qu's PDF 工作台｜變更歷程

## 2026-12-23 — V4.0.0 第十九階段：介面改版第 2 包（加工進階）
- 版本改為 V4.0.0，Service Worker 快取 `v4.0.0-s19`。
- 縮圖直接顯示加工效果：開啟加工後，頁面縮圖用和下載相同的步驟產生，調整後約半秒更新，標題旁會顯示「縮圖已套用加工」。關掉加工，或改成文字、內嵌圖片輸出時，縮圖恢復原頁面。超過 200 頁時為了速度不套用。
- 浮水印：在預覽上拖曳，或點一下要放的地方，就能放到任何位置（自訂位置），也可以用方向鍵微調。勾選「只調整預覽中的這一頁」可以逐頁設定位置（舊工具有的功能回來了）；逐頁位置跟著頁面走，調整頁面順序後不會錯位。已存的樣式會記住自訂位置，逐頁位置不存。
- 裁切：預覽上顯示裁切框，可以拖曳四邊、四角或整個框，在框外拖曳可以重畫；固定比例有 A4、正方形、16:9、4:3，會跟著框的方向；可切換「預覽裁切後的樣子」。四邊的 mm 數字會跟著框即時更新。
- 頁碼：新增「第 1 頁」「第 1 頁，共 12 頁」兩種中文樣式。標準 PDF 字型沒有中文字，這兩種以 288 DPI 的圖片繪製，列印清晰，但無法搜尋或複製。修正「從 0 開始」會被當成從 1 開始。
- 編輯畫面：桌機只捲動右側設定，預覽一直看得到；平板與手機直立時，預覽固定在上方，設定在下方捲動。
- CI：`actions/checkout`、`actions/setup-node` 升到 v7（Node.js 24），消除 Node.js 20 停用提醒。
- 測試：單元測試 38 項；E2E 60 項 × chromium／mobile-chromium = 120 項，全數通過。正式建置 + CSP 下實測拖曳、裁切框、中文頁碼與縮圖，沒有 CSP 違規或頁面錯誤。
- 第 3 包再做：照片輸出選項（格式、尺寸、移除拍攝地點等資訊）、無障礙檢查與手機細節。

## 2026-12-23 — V3.3.0 第十八階段：介面改版第 1 包（一份文件、四個步驟）
依 2026-12-22 決定的方案 B 重做介面：放進來 → 整理頁面 → 加工 → 輸出。處理核心沿用第十四～十七階段的函式與測試，只重寫畫面。
- 首頁：拖放區、四個步驟，以及六個捷徑（合併 PDF、壓縮檔案、轉成圖片、照片做成 PDF、加頁碼或浮水印、抓出文字）。捷徑只是先選好輸出方式，進去仍是同一個工作台。
- 整理頁面：所有檔案的頁面一起整理（排序、旋轉、鏡像、複製、排除、刪除、移到最前／最後，檔案上下移與移除）。選取頁面後出現浮動操作列，手機上固定在畫面下方；底部固定列顯示頁數摘要、復原／重做與下載按鈕，按鈕文字直接說明會下載什麼（例如「下載 3 個 PDF（ZIP）」）。
- 加工（可疊加，可用開關暫停而不遺失設定）：頁碼、浮水印／印章（文字、圖片、日期章，已存樣式沿用舊工具存的資料）、頁面尺寸（新增「方向跟著頁面」）、裁切（四邊 mm）、清除文件資訊。每項都有設定畫面與即時預覽，預覽和下載用同一套計算；頁碼、浮水印、裁切可以只套用在選取的頁面。
- 輸出：PDF（每張紙 1／2／4 頁；檔案大小原始／平衡／最小）、拆成多個 PDF（每幾頁、自訂範圍、奇偶頁、前後半，頁面上標示每頁在第幾份）、圖片（JPG／PNG／WebP，三種清晰度）、文字（TXT／Markdown）、內嵌圖片。壓縮後沒有變小時改給原始品質的版本並提示。文字與內嵌圖片輸出不套用加工，介面上會註明。
- 一次加入多個檔案時，讀不了的檔案會略過並說明原因，其他檔案照常加入。
- 首頁顯示後，背景先載入工作台與 PDF 引擎：第一次開檔更快，也讓離線可用（正式建置實測：開過一次後斷網，仍可開檔、下載 PDF 與文字）。
- 移除舊的工具畫面與工具列（`organize.js`、`organize-ux.js`、`image.js`、`text.js`、`markdown.js`、`watermark-v285.js`），各處理模組只保留函式；新增 `js/workspace.js`、`js/panel-ops.js`、`js/panel-output.js`、`js/pipeline.js`、`js/ops.js`、`js/icons.js`。
- 修正：改完數字欄位後直接按下載，第一下可能沒有反應（按鈕內容在按下的瞬間被重畫）；PDF.js 會在設定 worker 之前就放出全域物件，改為先取得 worker 位址再載入，避免剛好在那一刻開檔失敗。
- 版本改為 V3.3.0，Service Worker 快取 `v3.3.0-s18`；驗收清單（`test-plan.html`）改寫為新介面的 31 項。
- 第 2 包再做：縮圖直接顯示加工效果、在預覽上拖曳浮水印（含逐頁位置）、在預覽上框選裁切範圍與比例、中文頁碼格式。第 3 包：照片輸出選項（格式、尺寸、移除拍攝地點等資訊）與手機細節。
- 測試：單元測試改寫為新模組（36 項）；E2E 改寫為 `app`、`outputs`、`ops` 三組，保留以 PDF.js 為基準的函式測試，共 56 項 × chromium／mobile-chromium = 112 項，全數通過。另在正式建置 + CSP 下以真實檔案實測（多檔、旋轉頁、掃描檔、未內嵌字型中文、內嵌圖片、XMP、加密檔、40 頁），沒有 CSP 違規或頁面錯誤。

## 2026-12-22 — V3.2.3 第十七階段：第一輪驗收修正
依 2026-12-22 版本驗收結果（30 項：18 通過、6 不通過、6 無法驗證）修正：
- 浮水印（#19、#21）：位置預設改依「目前頁」的畫面方向計算（舊版固定為直式 A4 中心 298, 421，旋轉頁會偏左下）；「全部頁面」時中央 / 上方 / 下方逐頁計算，自訂位置依頁面比例套用；圖片浮水印預設寬度為頁寬 40%（舊版 36 pt，像小圖示）；移除已不需要的 Rotate 警告。
- 圖片擷取（#14）：PDF.js 6 以 WebCodecs 解碼 JPEG 時給的是 VideoFrame，舊程式讀不到寬高而漏掉；JPEG 圖片改為直接輸出原始檔（含 ReportLab 等工具包的 ASCII85 外層），其他圖片存 PNG，無 ImageBitmap 時也能由原始像素轉出；同一張圖重複出現只存一次。
- 加密 PDF（#24）：有開啟密碼的 PDF 會跳出密碼輸入框（密碼錯誤可重試、可取消），同一次使用中不會重複詢問；整理 / 合併匯出時以影像輸出並提示。
- 整理 / 合併（#7）：新增「🗑 刪除」按鈕與 Delete 鍵刪除選取頁面，可復原；整個檔案的頁面都刪除時，該檔案一併移除。
- 工具切換（#2）：切到尚未載入的工具時先顯示「載入工具中…」，不再短暫顯示上一個工具的內容；工具載入失敗時也提供「重新整理」按鈕（#26）。
- 深色模式輸入框改為深底淺字；停用中的主要按鈕（如無檔案時的「匯出 PDF」）明顯變淡（#3）。
- 驗收清單同步更新刪除與加密項目的說明。
- 未內嵌字型中文（#23）：本機正式建置 + CSP 下，ReportLab 產生的 STSong-Light（GB1）與 MSung-Light（CNS1）都能正確擷取文字，待在正式站以一般瀏覽器複測。
- 測試：新增 `watermark-rotated-ui.spec.mjs`、`extract-images.spec.mjs`、`encrypted.spec.mjs` 與整理頁刪除測試。本機單元測試 35 項、E2E 82 項（chromium + mobile-chromium）全數通過。

## 2026-12-22 — V3.2.3 第十六階段：PDF.js 6 升級與測試驗收頁修復
- pdfjs-dist 3.11.174 → 6.5.438（legacy build 與相符的 worker），解除舊版的已知安全弱點；PDF.js 6 已移除 eval 路徑，原本的 `isEvalSupported:false` 一併拿掉。
- 新增 `openPdf()` / `closePdf()`（`js/core.js`），所有工具統一開關 PDF.js 文件；PDF.js 6 改由 loading task 釋放文件，舊寫法會悄悄失效而佔用記憶體。
- PDF.js 6 執行時需要的資源由 Vite 複製到 `dist/pdfjs/`：JPEG 2000 / JBIG2 解碼（wasm，掃描型 PDF 常見）、色彩描述檔、中文 CMap、標準字型；未內嵌字型的中文 PDF 現在可正確顯示與擷取文字。CSP 加入 `'wasm-unsafe-eval'`（只允許編譯 wasm）。
- @playwright/test 1.55.0 → 1.66.1；CI 改回 `ubuntu-latest`，並在建置後檢查 `dist/pdfjs/` 資源存在。
- `test-plan.html`（首頁「✓ 測試驗收」）改由 Vite 建置：移除 Tailwind CDN 與內嵌 script，在 CSP 下可正常使用（舊版正式站開啟會 404）；檢查項目更新為 V3.2.3 現況，無法使用 localStorage 時改提示匯出。
- Service Worker 快取名稱更新為 `v3.2.3-s16`，讓舊版快取在更新後清除。
- 測試：新增 `tests/e2e/pdfjs-assets.spec.mjs`（JPEG 2000 影像、未內嵌字型的中文文字）與 `tests/e2e/test-plan.spec.mjs`；也在正式建置 + CSP 下以介面實測各工具。本機單元測試 35 項、E2E 64 項（chromium + mobile-chromium）全數通過。

## 2026-12-22 — V3.2.3 第十五階段：各工具支援旋轉頁面與輸出品質修正
- 頁面尺寸、裁切、浮水印、頁碼改用共用座標模組 `js/pdf-geometry.js`，含 /Rotate 或 CropBox 的頁面也會依畫面所見輸出：頁面尺寸以畫面方向縮放置中；裁切輸出使用者框選的範圍；浮水印（文字與圖片）任意角度都落在預覽位置；頁碼在旋轉頁面上保持正向、位置正確，移除原本的「旋轉頁面可能錯位」警告。
- 頁面尺寸與裁切改為向量輸出（文字保留）；裁切「全部頁面」也套用同一框選範圍。
- 壓縮：輸出頁面維持原始尺寸與方向（舊版會放大 1.2 倍），解析度改為 150 / 110 / 72 DPI 三段可選；壓縮後沒有變小時會提示保留原檔。
- Metadata 清除：除文件資訊外，也移除 XMP 中繼資料與頁面層級的 Metadata / PieceInfo，且不留下孤立物件；讀取時顯示是否含 XMP。
- 文字 / Markdown 擷取：中文字之間不再插入空格，依原文換行；康熙部首形近字（如「⾴」）轉回一般中文字（「頁」）。
- 處理中鎖定：主要按鈕改為等工具實際完成才解鎖，不再因進度訊息或 45 秒逾時提早解鎖。
- 安全性：所有 PDF.js 開檔加上 `isEvalSupported:false`（對應 pdfjs-dist 3.11.174 的已知弱點）。
- Service Worker：只有成功（200）的首頁回應才會更新離線快取，錯誤頁不再覆蓋；快取名稱更新為 `v3.2.3-s15`。
- 浮水印日期改用本地日期（舊版用 UTC，台灣早上 8 點前會顯示前一天）；預設選項名稱做 HTML 跳脫。
- 測試：新增 `tests/e2e/tools-geometry.spec.mjs`，以 PDF.js 為基準驗證頁面尺寸、裁切、浮水印、頁碼、壓縮在四種 /Rotate × 有無 CropBox 的結果，以及 Metadata、文字擷取與處理中鎖定；oracle 輔助函式移到 `tests/e2e/helpers.mjs` 共用。本機單元測試 34 項、E2E 58 項（chromium + mobile-chromium）全數通過。

## 2026-12-02 — V3.2.3 第十四階段：整理 / 合併改為向量匯出
- 整理 / 合併匯出不再把每頁轉成圖片：文字可搜尋、可選取，頁面尺寸與原檔相同（舊版會放大 1.75 倍）。不需轉向或鏡像的頁面直接複製，連結等註解一併保留。
- 新增共用座標模組 `js/pdf-geometry.js`，集中處理 /Rotate、使用者旋轉、鏡像與 CropBox；之後頁面尺寸、裁切、浮水印、頁碼也會改用它。
- 「轉向後 Rotate 歸 0」恢復作用：取消勾選時，輸出保留 Rotate 記錄。
- 縮圖改為套用 PDF 本身的 /Rotate，圖片頁也會顯示使用者旋轉，與輸出一致。
- 2-up / 4-up 改用同一套向量流程；「自動方向」改為選擇頁面能放得最大的紙張方向（直向頁面的 2-up 改用橫向紙張）。
- 只有 pdf-lib 無法讀取的檔案（例如加密 PDF）才改以影像輸出，並維持原始頁面尺寸；完成訊息會註明影像輸出的頁數。
- 不再把每頁畫面暫存在記憶體；本機 40 頁文件匯出約 0.3 秒，輸出檔比原檔小。
- 測試：新增 `tests/pdf-geometry.test.mjs`；新增 `tests/e2e/organizer-export.spec.mjs`，以 PDF.js 為基準比對 160 種 /Rotate × 旋轉 × 鏡像 × Rotate 模式（含 CropBox）組合的文字位置、頁面尺寸與文字保留，並涵蓋 N-up、圖片頁、影像備援與縮圖方向。本機單元測試 32 項、E2E 42 項（chromium + mobile-chromium）全數通過。

## 2026-12-02 — V3.2.3 第十三階段：CI 修復與 P0 功能修正
- 新增由 npm 產生的 `package-lock.json`，讓 CI 的 `npm ci` 與 npm 快取可以正常運作；移除與 CI 重複的 `build.yml`。
- 修正「轉圖片」與「圖片擷取」都因 `JSZip is not defined` 失敗：2026-09-01 移除入口的 `window.JSZip` 後沒有任何地方載入 JSZip；現在由 App Shell 在開啟這兩個工具前載入。
- 修正「圖片擷取」永遠抓不到圖片：PDF.js 文件物件沒有 `objs`，改用 `page.objs`／`page.commonObjs` 取得影像。
- 整理 / 合併：加入檔案、Undo / Redo 後保留「輸出版面」的 N-up 設定，不再被重設成 1-up。
- 整理 / 合併：匯出期間鎖定匯出按鈕（顯示「匯出中…」），避免連點產生多份下載。
- E2E：測試先等 lazy-load 工具出現再操作；改用 pdf-lib 產生結構正確的測試 PDF（舊的手寫位元組缺 xref，PDF.js 判定為 Invalid PDF structure）；手機版先展開 N-up 設定；Watermark 失敗重試改為「壞圖片 → 顯示失敗 → 換正確圖片 → 可輸出」；新增 PDF → 圖片 ZIP、圖片擷取 ZIP、匯出防連點的下載回歸。
- 本機驗收：`npm ci`、單元測試、build、bundle check 與 E2E（chromium + mobile-chromium，34 項）全數通過。
- GitHub Actions（CI #238、#240）：安裝相依、單元測試、build 與各項檢查都已通過，卡在「Install Chromium for E2E」。原因是 GitHub 在 2026 年 10～11 月把 `ubuntu-latest` 換成 Ubuntu 26.04，而 Playwright 1.55 不支援；CI 改為固定 `ubuntu-24.04`（9 月時同一步驟在 24.04 可正常安裝）。升級 Playwright 到 1.61 以上後再改回 `ubuntu-latest`。
- 已知未處理（下一階段）：Organizer 匯出仍為點陣化（文字不可搜尋、頁面放大 1.75 倍）；含 /Rotate 的頁面在頁面尺寸、裁切、浮水印的輸出與預覽不一致；共用 busy 鎖會被進度 toast 提早解除。

## 2026-10-04 — V3.2.3 第十二階段：Watermark 圖片輸出實機驗收
- 使用者實機確認 PNG 圖片浮水印輸出正常。
- 使用者實機確認 JPEG 圖片浮水印輸出正常。
- 使用者實機確認多頁 PDF 圖片浮水印處理正常。
- 使用者實機確認 Rotate PDF 圖片浮水印處理正常。
- 以上為使用者回報的實機驗收結果；不等同 GitHub Actions CI 已通過。
- 下一階段轉向 Organizer 完整操作／輸出回歸，以及四種 viewport 的剩餘人工驗收；暫不新增功能。

> V2.x 為已完成的產品功能建置與穩定化階段；自 V3.0 起進入架構、效能、安全性與 UI/UX 升級階段。

## 2026-09-14 — V3.2.3 UI / UX 整併第十一階段：Watermark 圖片浮水印狀態 UX
- 修正 Watermark 圖片浮水印「選圖後沒有明確處理狀態」的 UX 缺口。
- 圖片選擇後新增「圖片處理中…」狀態；處理期間停用「套用浮水印」，避免尚未完成載入時執行輸出。
- 圖片成功載入後明確顯示「圖片已就緒」、檔名與圖片尺寸，並重新啟用輸出操作。
- 圖片載入失敗時顯示可理解的錯誤與「請重新選擇圖片」提示；不清除原本已選取的 PDF，保留直接重試能力。
- 圖片模式在尚未選圖時，輸出按鈕保持 disabled，避免使用者只能按下輸出後才發現缺少圖片。
- 保留既有 Watermark PDF 輸出、預覽、拖曳定位、Rotate 與多頁處理核心邏輯。
- 新增 `tests/e2e/watermark-image.spec.mjs`，以 synthetic PDF + PNG 驗證「圖片模式 → 選圖 → 圖片就緒 → 成功下載」回歸路徑。
- 本階段已建立自動化覆蓋，但尚未宣稱 GitHub CI 實際通過；仍需 CI / 瀏覽器實機驗收確認。

## 2026-09-09 — V3.2.3 UI / UX 整併第十階段：Watermark 成功輸出回歸覆蓋
- 新增 `tests/e2e/watermark.spec.mjs`，建立獨立的 Watermark 成功輸出 E2E regression。
- 測試使用最小 synthetic PDF，切換為文字浮水印、設定中央位置後執行輸出。
- 以 Playwright `download` 事件確認實際產生 PDF 下載，並驗證建議檔名為 `e2e_watermark.pdf`。
- 同時確認輸出完成後 `#wmGo` 的 `aria-busy` 已解除，且原始 PDF 的 selected-file 狀態仍保留。
- 本階段驗證的是「成功執行 → 產生下載」的瀏覽器回歸路徑；尚未宣稱完成 PDF 內容像素級浮水印位置比對。
- 未修改 `js/watermark-v285.js` 的 PDF 輸出核心邏輯。

## 2026-09-09 — V3.2.3 UI / UX 整併第九階段：Watermark 失敗／重試回歸覆蓋
- `tests/e2e/app.spec.mjs` 新增 Watermark controlled-failure regression，透過瀏覽器 `DataTransfer` 注入最小 PDF，驗證單檔 Drop Zone 進入 `has-file` 狀態並保留檔名。
- 測試將 Watermark 切換為「圖片浮水印」但不提供圖片，形成可預期的失敗情境；執行後確認主要操作的 busy 狀態會解除。
- 失敗後再次確認 `#wmDrop` 仍保留原 PDF 的 selected-file 狀態，確保使用者可以直接重試，不必重新選檔。
- 本階段沒有改寫 `js/watermark-v285.js` 的預覽、拖曳定位、Rotate 座標轉換或 PDF 輸出核心邏輯；以回歸測試先鎖定高風險的失敗／重試 UX。
- 本階段仍不宣稱已完成 Watermark 實際成功下載、PDF Rotate 視覺定位與多頁輸出內容的瀏覽器實機驗收；這些仍列為下一層專項驗收。
- `Roadmap.md` 同步更新 Phase 9 與目前優先順序。

## 2026-09-08 — V3.2.3 UI / UX 整併第八階段：Organizer 全流程 E2E 回歸覆蓋
- `tests/e2e/app.spec.mjs` 新增 Organizer 全流程自動化案例，建立可重複執行的回歸路徑。
- 覆蓋主流程：**加入 PDF → 選取頁面 → Rotate → Mirror → N-up 設定 → Undo / Redo → Export**。
- 測試透過瀏覽器 `DataTransfer` 注入最小 PDF，避免測試依賴外部測試檔案，降低 CI 與維護成本。
- Export 驗收加入 `#statusText` 成功訊息與主要按鈕 busy 狀態恢復檢查，確認 UI 整併沒有阻斷既有輸出流程。
- 本階段仍不宣稱已完成實際多頁 PDF 的視覺內容比對；Rotate / Mirror / N-up 的像素級輸出驗證仍屬進階人工／專項測試。
- 未改變 Organizer PDF 核心輸出邏輯，屬回歸測試覆蓋強化。
- `Roadmap.md` 同步將 Organizer 全流程列為目前第一優先驗收項目。

## 2026-09-08 — V3.2.3 UI / UX 整併第七階段：Responsive Smoke Coverage
- 將 V3.2.3 原本僅存在於驗收規格的四種 viewport 回歸，正式加入 Playwright E2E Smoke。
- `tests/e2e/app.spec.mjs` 新增 **1440×900、1280×800、390×844、844×390** 四種目標尺寸。
- Smoke 目前檢查：主導覽、Panel 可用性、整頁水平溢位、Watermark / Crop 入口，以及特殊工具主要操作的共用 busy 綁定。
- 新增 Watermark `#wmGo` 與 Crop `#cropGoCurrent` / `#cropGoAll` 的 `data-action-state-bound` 驗證，確保 App Shell 共用處理狀態確實套用。
- 自動化測試刻意不宣稱已完成 PDF 實際輸出驗證；PDF 內容、下載與失敗重試仍列為瀏覽器實機驗收項目。
- 未改變 PDF 核心處理邏輯，屬低風險測試覆蓋強化。
- `UI_STATE_MATRIX.md` 同步補上 Responsive Smoke Coverage 與「自動化 ≠ 實機完整驗收」說明。
- **V3.2.3 尚未結案**；下一步優先進行 Organizer 完整流程與 Watermark / Stamp 實際輸出／失敗重試驗收。

## 2026-09-07 — V3.2.3 UI / UX 整併第六階段：五狀態驗收矩陣與 Watermark / Stamp 盤點
- 建立 `UI_STATE_MATRIX.md`，正式定義全站五狀態 UX：**未加入 → 已加入 → 處理中 → 完成／無結果 → 失敗／重試**。
- 以目前 Core / App Shell 實作進行靜態盤點，確認 Crop、Watermark / Stamp 等特殊工具已繼承共用單檔選檔與主要操作 busy 行為。
- Watermark 使用既有 `bindDrop(..., false)`，因此已自動取得共用 selected-file Drop Zone；不改動其預覽、拖曳定位、Rotate 座標轉換與 PDF 輸出邏輯。
- Watermark 的成功／失敗仍維持工具專屬 Toast；本階段不強迫特殊工具改成統一結果版型。
- 驗收矩陣明確區分「程式已具備」與「瀏覽器實機已驗證」，避免把靜態盤點誤認為完成驗收。
- 同時定義 Desktop Wide、Laptop、Mobile Portrait、Mobile Landscape 四種 Responsive 回歸尺寸，以及每工具最小操作流程。
- V3.2.3 尚未結案；下一步進入四種 viewport 實機回歸與 Organizer 全流程驗收。

## 2026-09-07 — V3.2.3 UI / UX 整併第五階段：共用處理狀態與單檔選檔自動同步
- 延續第四階段，將五狀態 UX 從單一工具案例提升為全站共用基礎。
- `js/core.js` 的 `bindDrop()` 在單檔模式下自動套用 `setDropFileState()`，因此 Crop 等仍使用共用 `bindDrop()` 的複雜工具也會取得一致的已選檔狀態。
- 新增共用 `bindActionState()`，由 App Shell 在主要輸出操作上提供「處理中」鎖定、`aria-busy` 與完成後自動恢復。
- `js/app.js` 將主要工具按鈕與 Crop 的目前頁／全部頁輸出按鈕納入共用處理狀態；避免重複點擊與各工具自行維護處理中 UI。
- 完成與失敗仍由各工具既有 Toast／結果區負責，保持工具專屬訊息，不強迫所有工具使用相同結果版型。
- 本階段以共用 UX 基礎為主，不改變 PDF 核心處理與輸出邏輯。
- 下一階段：繼續檢查 Watermark / Stamp 等特殊工具，並開始建立完整工具 UI 五狀態驗收矩陣。

## 2026-09-07 — V3.2.3 UI / UX 整併第四階段：工具五狀態回饋與處理鎖定
- 建立 Core 共用 `setToolBusy()`，統一工具在「處理中」狀態下的按鈕鎖定、`aria-busy` 與按鈕文字恢復。
- `js/extract-images.js` 完成五狀態 UX 的第一個正式落地案例：未選檔 → 已選檔 → 處理中 → 完成／無結果 → 失敗。
- 圖片擷取開始時明確提示「正在擷取圖片…」，避免使用者重複點擊造成並行處理。
- 成功、無結果、失敗均保留清楚的 Toast 回饋；失敗後仍保留已選檔案，可直接重新執行。
- 圖片擷取的 Drop Zone 改用共用 `setDropFileState()`，移除工具自行維護的檔名區塊。
- 本階段仍不改變 PDF 圖片擷取的核心處理與輸出格式。
- 下一階段：將相同五狀態模式逐步套用到其餘複雜工具，優先檢查 Crop / Watermark，再進行 Responsive 回歸與 Organizer 全流程驗收。

## 2026-09-07 — V3.2.3 UI / UX 整併第三階段：剩餘單檔工具選檔狀態清理
- 延續前兩階段，繼續清理各工具自行撰寫的「已選擇檔案」UI。
- `js/pagenum.js` 改用 Core `setDropFileState()`，並移除「📄 選擇 PDF」的客製化初始內容。
- `js/size.js` 改用 Core `setDropFileState()`，移除自行產生檔名顯示的 HTML。
- `js/metadata.js` 改用 Core `setDropFileState()`，保留 Metadata 資訊區作為工具專屬結果資訊。
- 至此，主要單檔 PDF 工具的選檔後狀態已逐步收斂到同一套 UI 心智模型。
- 保留 Metadata、頁碼預覽等工具本身的特殊工作區，不強迫所有工具使用完全相同的版型。
- 本階段仍只調整 UI / UX 與共用狀態，不改變 PDF 實際處理與輸出邏輯。
- 下一階段重點轉為剩餘工具盤點、按鈕／設定區／輸出區一致性，以及 Responsive 回歸驗收。

## 2026-09-07 — V3.2.3 UI / UX 整併第二階段：共用檔案狀態與工具頁一致性
- 延續第一階段 Responsive Workspace 調整，開始處理各工具頁「同功能、不同呈現」的細節差異。
- `js/core.js` 新增共用 `setDropFileState()`，統一單檔工具在「已選擇檔案」後的顯示狀態。
- 已套用至 **PDF → 圖片、文字提取、PDF → Markdown、PDF 壓縮、快速分割** 等工具；後續工具持續盤點。
- 已選檔狀態統一顯示檔案圖示、檔名、檔案類型與「點擊可重新選擇」提示，避免各工具自行產生不同 UI。
- 統一長檔名截斷與 selected / hover / drag-over 視覺狀態，並補強 Dark Mode 與 Mobile 尺寸。
- `split.js` 與 `compress.js` 移除各自手寫的檔案選擇後 HTML，改用 Core 共用狀態。
- 保留各工具既有功能與處理流程，不改變 PDF 實際輸出邏輯。
- 此階段確認後續 UI 整併應優先建立「共用元件／共用狀態」，再逐工具清理，降低未來維護成本。

## 2026-09-07 — V3.2.3 UI / UX 整併第一階段
- 開始依 Roadmap 進行全站 Responsive Workspace UI 基礎整併。
- 建立共通 UI 規則：工具按鈕最低觸控高度、disabled 狀態、操作列間距與工作區優先原則。
- 手機版主工具列改為可水平滑動，避免大量工具按鈕擠壓版面。
- Organizer 的頁面操作列在手機版不再固定 sticky，避免佔據／遮擋主要頁面編輯空間。
- Organizer 底部「Undo / Redo / 匯出」區在手機版改為一般文流區塊，匯出按鈕獨立成較明確的主要操作，避免大型浮動面板持續覆蓋 Workspace。
- 桌面版保留接近 Workspace 的 sticky 操作能力，但降低其對編輯區的干擾。
- 保留既有功能與操作邏輯，這一階段以低風險 CSS / Responsive 調整為主。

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
