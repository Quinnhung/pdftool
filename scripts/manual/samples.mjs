// The documents shown in the pictures of the guide and the manual. Everything in them is made up.
// Printed by Chromium, so the text is real text; needs a Chinese font on the computer.
import { plainText } from './plain-text.mjs';

const FONT = '"Noto Sans TC","Noto Sans CJK TC","Microsoft JhengHei","PingFang TC",sans-serif';
const page = (body, css = '') => `<!doctype html><html lang="zh-TW"><meta charset="utf-8"><style>
  *{box-sizing:border-box}body{margin:0;font:13.5pt/1.75 ${FONT};color:#1a1a1a}
  h1{font-size:21pt;margin:0 0 10pt;text-align:center}h2{font-size:15pt;margin:15pt 0 5pt}p{margin:0 0 7pt;text-align:justify}
  table{border-collapse:collapse;width:100%;margin:8pt 0 12pt}th,td{border:.75pt solid #333;padding:4.5pt 8pt;text-align:left;vertical-align:middle}th{background:#eef1f5;font-weight:600}
  .r{text-align:right}.c{text-align:center}ol{margin:0;padding-left:20pt}li{margin:0 0 5pt}.next{break-before:page}${css}
</style>${body}`;

const MEETING = page(`
  <h1>第 4 次部門會議紀錄</h1>
  <table><tr><th style="width:16%">日期</th><td>2026 年 12 月 10 日</td><th style="width:16%">地點</th><td>三樓會議室</td></tr><tr><th>主席</th><td>王小明</td><th>紀錄</th><td>陳小華</td></tr></table>
  <h2>一、報告事項</h2>
  <p>本月共辦理教育訓練三場，參加人數 86 人，滿意度平均 4.6 分。設備點檢完成率由上月的 92% 提高到 97%，未完成的 3 台已排入下週。</p>
  <p>文件改版共 5 份，新版自 12 月 15 日起生效。請各單位在生效日前收回舊版，並確認現場張貼的是新版。</p>
  <h2>二、討論事項</h2>
  <p>（一）年度預算編列：各單位的需求已彙整成附件一。會中討論後，教育訓練費用增加 10%，影印耗材減少 15%，總額不變。</p>
  <p>（二）倉庫搬遷時程：廠商建議分三週進行，避免影響出貨。搬遷期間的動線與聯絡窗口，請參考附件二。</p>
  <p>（三）紙本表單改為電子填寫：先從報名表和點檢表開始，試行一個月後檢討。</p>
  <div class="next"></div>
  <h2>三、決議事項</h2>
  <ol><li>年度預算照修正後的附件一送審，由陳小華在 12 月 18 日前完成。</li><li>倉庫搬遷訂在 2027 年 1 月 5 日開始，每週五回報進度。</li><li>電子表單由林小美負責製作，12 月底前提供試用版。</li></ol>
  <h2>四、追蹤事項</h2>
  <table><tr><th>項目</th><th>負責人</th><th>期限</th><th>進度</th></tr><tr><td>預算送審</td><td>陳小華</td><td>12/18</td><td>進行中</td></tr><tr><td>搬遷動線圖</td><td>張小安</td><td>12/22</td><td>進行中</td></tr><tr><td>電子表單試用版</td><td>林小美</td><td>12/31</td><td>尚未開始</td></tr><tr><td>舊版文件回收</td><td>各單位</td><td>12/15</td><td>完成</td></tr></table>
  <h2>五、臨時動議</h2><p>無。</p>
  <div class="next"></div>
  <h2>六、下次會議</h2><p>訂於 2027 年 1 月 14 日上午 10 時，地點同本次會議。</p>
  <h2>七、出席人員</h2>
  <table><tr><th>單位</th><th>姓名</th><th>單位</th><th>姓名</th></tr><tr><td>管理組</td><td>王小明</td><td>倉儲組</td><td>張小安</td></tr><tr><td>管理組</td><td>陳小華</td><td>維護組</td><td>李小強</td></tr><tr><td>資訊組</td><td>林小美</td><td>品管組</td><td>黃小玲</td></tr></table>
  <p style="margin-top:30pt">主席簽核：＿＿＿＿＿＿＿＿＿＿＿＿</p>`);

const BUDGET = page(`<h1>附件一　年度預算表</h1>
  <table><tr><th>項目</th><th class="r">去年金額</th><th class="r">今年編列</th><th class="r">增減</th><th>說明</th></tr>
  ${[['教育訓練', '120,000', '132,000', '+12,000', '增加實作課程'], ['設備維護', '260,000', '260,000', '0', '照去年'], ['影印耗材', '80,000', '68,000', '−12,000', '表單改為電子填寫'], ['辦公用品', '45,000', '45,000', '0', '照去年'], ['差旅費用', '60,000', '60,000', '0', '照去年']].map(r => `<tr><td>${r[0]}</td><td class="r">${r[1]}</td><td class="r">${r[2]}</td><td class="r">${r[3]}</td><td>${r[4]}</td></tr>`).join('')}
  <tr><th>合計</th><th class="r">565,000</th><th class="r">565,000</th><th class="r">0</th><th></th></tr></table><p>單位：新臺幣元。</p>`);

const PLAN = page(`<h1>附件二　倉庫搬遷時程</h1>
  <table><tr><th style="width:18%">週次</th><th>工作內容</th><th style="width:22%">聯絡窗口</th></tr><tr><td>第一週</td><td>清點庫存、貼標籤、拍照存檔</td><td>張小安</td></tr><tr><td>第二週</td><td>搬遷 A 區與 B 區，當天完成上架</td><td>張小安</td></tr><tr><td>第三週</td><td>搬遷 C 區、盤點、更新位置圖</td><td>林小美</td></tr></table>
  <h2>注意事項</h2><ol><li>搬遷時段為每天下午 1 時到 5 時，上午照常出貨。</li><li>重物請使用推車，兩人以上搬運。</li><li>走道不得堆放物品，保持消防通道暢通。</li></ol>`);

// The two versions of one procedure: seven changes, and a header that also differs.
function rules(v) {
  const now = v === 3, t = (a, b) => (now ? b : a);
  return page(`
  <h2>1. 目的</h2><p>為確保設備正常運轉、降低故障與意外，訂定本規範。</p>
  <h2>2. 適用範圍</h2><p>本規範適用於廠區內所有生產設備與公用設備。${t('', '租用的設備比照辦理。')}</p>
  <h2>3. 權責</h2><p>3.1 使用單位：每天開機前點檢，並填寫點檢表。</p><p>3.2 維護單位：${t('每季', '每月')}檢查一次，處理異常並留下紀錄。</p><p>3.3 主管：每月抽查點檢表，確認有確實執行。</p>
  <h2>4. 作業內容</h2><p>4.1 點檢前先確認設備已經停止，並掛上「點檢中」告示牌。</p><p>4.2 依照點檢表逐項檢查外觀、異音、溫度與安全裝置。</p><p>4.3 發現異常時應立即停機，${t('通知主管', '在 30 分鐘內通知主管與維護單位')}，不得自行拆修。</p><p>4.4 點檢完成後，在點檢表上簽名並註明時間。</p>
  <p>4.5 夜班由當班人員負責點檢，交接時應口頭說明設備狀況。</p><p>4.6 新設備啟用前，由維護單位說明點檢重點，並更新點檢表。</p>
  <div class="next"></div>
  <h2>5. 點檢項目</h2>
  <table><tr><th>項目</th><th>檢查重點</th><th>週期</th></tr><tr><td>外觀</td><td>無破損、漏油、鬆脫</td><td>每天</td></tr><tr><td>異音</td><td>運轉聲音平穩</td><td>每天</td></tr><tr><td>溫度</td><td>${t('不超過 70 度', '不超過 65 度')}</td><td>每天</td></tr><tr><td>安全裝置</td><td>緊急停止按鈕可作動</td><td>每週</td></tr></table>
  <h2>6. 紀錄保存</h2><p>點檢表由使用單位保存${t('一年', '三年')}，到期後依程序銷毀。${t('紙本影印一份交維護單位。', '')}</p><p>異常處理紀錄由維護單位保存三年。</p>
  <h2>7. 教育訓練</h2><p>新進人員應在到職一個月內完成點檢訓練，由單位主管確認後才能單獨作業。</p>
  <h2>8. 實施</h2><p>本規範自 ${t('2025 年 7 月 1 日', '2026 年 12 月 15 日')}起實施，修訂時亦同。</p>`);
}
const HEADER = v => `<div style="font:8.5pt ${FONT.replace(/"/g, "'")};width:100%;padding:0 20mm;-webkit-print-color-adjust:exact"><table style="width:100%;border-collapse:collapse"><tr><td style="border:.75pt solid #333;padding:3pt 6pt;width:40%">設備點檢作業規範</td><td style="border:.75pt solid #333;padding:3pt 6pt">文件編號：EQ-03</td><td style="border:.75pt solid #333;padding:3pt 6pt">版次：第 ${v} 版</td><td style="border:.75pt solid #333;padding:3pt 6pt">第 <span class="pageNumber"></span> 頁，共 <span class="totalPages"></span> 頁</td></tr></table></div>`;

const SIGNUP = page(`<h1>教育訓練報名表</h1>
  <table><tr><th style="width:18%">姓名</th><td></td><th style="width:18%">單位</th><td style="width:32%"></td></tr><tr><th>分機</th><td></td><th>到職日期</th><td></td></tr><tr><th>課程名稱</th><td colspan="3"></td></tr><tr style="height:74pt"><th>期望學到<br>的內容</th><td colspan="3"></td></tr></table>
  <p style="margin-top:14pt">上課時段：　○ 上午　　○ 下午　　○ 都可以</p><p>用餐：　□ 葷食　　□ 素食　　□ 不用餐</p>
  <p style="margin-top:22pt">申請人簽名：＿＿＿＿＿＿＿＿＿＿　　　日期：＿＿＿＿＿＿＿＿</p>
  <p style="margin-top:26pt;font-size:10pt;color:#555">請在開課前三天交給承辦人。資料只用於本次課程聯絡。</p>`, 'td,th{height:26pt}');

// Private details to cover; no real ID number looks like these.
const ROSTER = page(`<h1>教育訓練學員名單</h1>
  <table><tr><th style="width:18%">課程名稱</th><td>設備點檢實務班</td><th style="width:18%">上課日期</th><td>2026 年 12 月 22 日</td></tr></table>
  <h2>一、學員資料</h2>
  <table><tr><th>姓名</th><th>手機</th><th>單位</th><th>身分證字號</th><th>用餐</th></tr>${[['王小明', '管理組', '葷食'], ['陳小華', '管理組', '素食'], ['林小美', '資訊組', '葷食'], ['張小安', '倉儲組', '葷食'], ['李小強', '維護組', '不用餐'], ['黃小玲', '品管組', '素食']].map(([name, unit, meal], i) => `<tr><td>${name}</td><td>0900 000 00${i + 1}</td><td>${unit}</td><td>A00000000${i + 1}</td><td>${meal}</td></tr>`).join('')}</table>
  <h2>二、注意事項</h2><ol><li>請在上課前 10 分鐘完成報到。</li><li>手機號碼只用來通知課程異動，身分證字號只用來申請證書。</li><li>名單要貼在教室門口或寄給其他單位時，請先遮蔽個人資料。</li></ol>`);

const CONFIRM = page(`<h1>場地借用確認單</h1>
  <table><tr><th style="width:18%">借用單位</th><td>維護組</td><th style="width:18%">場地</th><td style="width:32%">三樓會議室</td></tr><tr><th>借用日期</th><td>2026 年 12 月 22 日</td><th>時間</th><td>13:30 到 16:30</td></tr><tr><th>用途</th><td colspan="3">設備點檢教育訓練</td></tr><tr><th>人數</th><td></td><th>聯絡分機</th><td></td></tr><tr><th>需要器材</th><td colspan="3"></td></tr></table>
  <h2>借用須知</h2><ol><li>請準時歸還，超過時間請先通知管理組。</li><li>使用後請關閉電源、恢復桌椅位置。</li><li>器材如有損壞，請當天告知。</li></ol>
  <p style="margin-top:40pt">我已閱讀並同意上面的說明。</p><p style="margin-top:26pt">借用人簽名：＿＿＿＿＿＿＿＿＿＿＿＿　　　日期：＿＿＿＿＿＿＿＿</p>`, 'td,th{height:28pt}');

export async function makeSamples(browser) {
  const p = await browser.newPage(), a4 = { format: 'A4', printBackground: true, margin: { top: '20mm', bottom: '18mm', left: '20mm', right: '20mm' }, preferCSSPageSize: false };
  const print = async (html, options = {}) => { await p.setContent(html); return plainText(await p.pdf({ ...a4, ...options })); };
  const versions = v => print(rules(v), { displayHeaderFooter: true, headerTemplate: HEADER(v), footerTemplate: '<span></span>', margin: { ...a4.margin, top: '28mm' }, outline: true, tagged: true });
  const files = {
    meeting: { name: '會議紀錄.pdf', bytes: await print(MEETING, { outline: true, tagged: true }) },
    budget: { name: '附件一_預算表.pdf', bytes: await print(BUDGET, { landscape: true }) },
    plan: { name: '附件二_搬遷時程.pdf', bytes: await print(PLAN) },
    old: { name: '設備點檢作業規範_第2版.pdf', bytes: await versions(2) },
    new: { name: '設備點檢作業規範_第3版.pdf', bytes: await versions(3) },
    signup: { name: '教育訓練報名表.pdf', bytes: await print(SIGNUP) },
    roster: { name: '教育訓練學員名單.pdf', bytes: await print(ROSTER) },
    confirm: { name: '場地借用確認單.pdf', bytes: await print(CONFIRM) }
  };
  // Receipts as a phone would take them, and a round stamp.
  const draw = (w, h, fn, type, arg) => p.evaluate(async ([w, h, src, type, arg]) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    new Function('g', 'w', 'h', 'arg', src)(c.getContext('2d'), w, h, arg);
    return c.toDataURL(type, 0.9).split(',')[1];
  }, [w, h, fn, type, arg]).then(s => Buffer.from(s, 'base64'));
  const RECEIPT = `const F='${FONT}';g.fillStyle=arg.desk;g.fillRect(0,0,w,h);g.save();g.translate(w/2,h/2);g.rotate(arg.turn);g.shadowColor='rgba(0,0,0,.35)';g.shadowBlur=40;g.shadowOffsetY=18;g.fillStyle='#fffdf7';g.fillRect(-w*.36,-h*.42,w*.72,h*.84);g.shadowColor='transparent';
    g.fillStyle='#222';g.textAlign='center';g.font='700 '+w*.052+'px '+F;g.fillText(arg.title,0,-h*.345);g.font=w*.03+'px '+F;g.fillText(arg.date,0,-h*.305);
    g.strokeStyle='#999';g.setLineDash([10,8]);const line=y=>{g.beginPath();g.moveTo(-w*.31,y);g.lineTo(w*.31,y);g.stroke()};line(-h*.28);let y=-h*.235;
    g.font=w*.036+'px '+F;for(const [a,b] of arg.rows){g.textAlign='left';g.fillText(a,-w*.31,y);g.textAlign='right';g.fillText(b,w*.31,y);y+=h*.045}line(y-h*.012);g.font='700 '+w*.048+'px '+F;g.textAlign='left';g.fillText('合計',-w*.31,y+h*.035);g.textAlign='right';g.fillText(arg.total,w*.31,y+h*.035);g.textAlign='center';g.font=w*.028+'px '+F;g.fillStyle='#666';g.fillText('（範例單據，內容為虛構）',0,h*.37);g.restore()`;
  files.receipt1 = { name: '單據_1.jpg', type: 'image/jpeg', bytes: await draw(1200, 1600, RECEIPT, 'image/jpeg', { desk: '#8a9a94', turn: -0.02, title: '範例文具行', date: '2026-12-03', rows: [['影印紙 5 包', '625'], ['資料夾 20 個', '300'], ['白板筆 6 支', '210']], total: '1,135' }) };
  files.receipt2 = { name: '單據_2.jpg', type: 'image/jpeg', bytes: await draw(1200, 1600, RECEIPT, 'image/jpeg', { desk: '#9b8f80', turn: 0.025, title: '範例五金行', date: '2026-12-08', rows: [['標籤貼紙 4 卷', '360'], ['束帶 2 包', '120'], ['推車輪 4 個', '880']], total: '1,360' }) };
  files.stamp = { name: '核對章.png', type: 'image/png', bytes: await draw(400, 400, `g.strokeStyle=g.fillStyle='#c62828';g.lineWidth=12;g.beginPath();g.arc(200,200,180,0,7);g.stroke();g.lineWidth=4;g.beginPath();g.moveTo(34,150);g.lineTo(366,150);g.moveTo(34,250);g.lineTo(366,250);g.stroke();g.textAlign='center';g.textBaseline='middle';g.font='700 62px ${FONT}';g.fillText('已核對',200,202);g.font='600 40px ${FONT}';g.fillText('管理組',200,104);g.fillText('範例',200,300)`, 'image/png') };
  await p.close();
  return files;
}
