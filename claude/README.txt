pdftool 向量匯出修改包（基準：main 838ce11，2026-12-02 驗證）

files/  修改後的完整檔案，依 repo 路徑放好；ChatGPT 改壞時可直接用這些檔案覆蓋。
pdftool-vector-export.patch  給能執行 git 的工具：
    git checkout -b feat/organizer-vector-export main
    git am < pdftool-vector-export.patch

本機驗證：npm ci、npm test（32 項）、npm run build、bundle check、E2E 42 項（chromium＋mobile-chromium）全數通過。
