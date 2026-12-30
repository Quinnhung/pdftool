# Qu's PDF 工作台

在瀏覽器裡合併、整理、加頁碼、標註、簽名、遮蔽個資、填表單、比較新舊版 PDF。所有處理都在使用者的電腦上完成，檔案不會上傳。打開過一次之後，沒有網路也能用。

- 網站：<https://pdfs.w.yuai.us>
- 詳細說明（可以搜尋）：<https://pdfs.w.yuai.us/guide/>
- 簡報版使用手冊：[public/guide/pdf-workspace-manual.pdf](public/guide/pdf-workspace-manual.pdf)
- 要修改這個網站：先讀 [doc/HANDOVER.md](doc/HANDOVER.md)。交給 AI 接手時，請它從最後一節「給接手的 AI」開始讀。
- 改過什麼：[history.md](history.md)

## 在自己的電腦上執行

需要 Node.js 22 以上。

```bash
npm ci               # 安裝套件
npm run dev          # 開發用網站，http://localhost:5173
npm test             # 單元測試，幾秒
npm run test:e2e     # 瀏覽器測試（第一次先執行 npx playwright install chromium）
npm run build        # 產生要上線的檔案，放在 dist/
```

合併到 `main` 之後，Cloudflare Pages 會自動建置並上線。
