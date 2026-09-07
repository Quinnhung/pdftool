import {$,toast,bindDrop,download} from './core.js';

export function parseSplitGroup(text,total){
  if(!text.trim())return null;
  const result=[];
  for(const token of text.split(',').map(s=>s.trim()).filter(Boolean)){
    const n=Number(token);
    if(Number.isInteger(n)){if(n<1||n>total)throw new Error(`頁碼 ${n} 超出範圍（1-${total}）`);result.push(n);continue}
    const m=token.match(/^(\d+)\s*-\s*(\d+)$/);
    if(!m)throw new Error(`無法解析頁碼：${token}`);
    let a=+m[1],b=+m[2];
    if(a<1||b<1||a>total||b>total)throw new Error(`頁碼範圍 ${token} 超出範圍（1-${total}）`);
    if(a>b)[a,b]=[b,a];
    for(let i=a;i<=b;i++)result.push(i)
  }
  return [...new Set(result)].sort((a,b)=>a-b)
}

export function renderSplit(ctx){
  $('#panel').innerHTML=`<div class="tool-shell"><div class="tool-head"><h2 class="text-xl font-bold">快速分割</h2><p class="mt-1 text-sm text-slate-500">已知頁碼時快速產出 PDF。支援單頁、逗號列表、頁碼範圍；分號可一次產生多份。</p></div><div class="tool-section"><div id="splitDrop" class="drop cursor-pointer rounded-2xl p-8 text-center"><div class="text-3xl">✂️</div><b class="drop-label">拖放 PDF 到這裡</b><div id="splitName" class="mt-1 text-xs text-slate-500">或點擊選擇檔案</div></div></div><div class="tool-section grid gap-4 sm:grid-cols-2"><label class="text-sm font-medium">分割規則<input id="ranges" class="mt-2 w-full rounded-lg border p-3" placeholder="例如：1-3;4-6;8,10-12 或 1,3,5"></label><div class="flex flex-wrap items-end gap-2"><button class="mini rule" data-v="odd">奇數頁</button><button class="mini rule" data-v="even">偶數頁</button><button class="mini rule" data-v="half1">前半段</button><button class="mini rule" data-v="half2">後半段</button></div></div><div class="tool-note rounded-lg bg-slate-50 p-3 text-xs text-slate-600">規則說明：<b>1,3,5</b>＝同一份 PDF 的第 1、3、5 頁；<b>1-3</b>＝第 1～3 頁；<b>1-3;4-6</b>＝產生兩份 PDF。</div><div class="tool-output"><button id="doSplit" class="tool-primary rounded-lg bg-blue-600 px-5 py-2.5 font-semibold text-white">快速分割</button></div></div>`;
  let file=null;
  bindDrop('splitDrop',f=>{file=f[0];$('#splitName').textContent=file?.name||''},'application/pdf',false);
  document.querySelectorAll('.rule').forEach(b=>b.onclick=async()=>{
    if(!file)return toast('請先選擇 PDF');
    const n=(await ctx.getPDF(file)).numPages;
    let v=[];
    if(b.dataset.v==='odd')v=Array.from({length:n},(_,i)=>i+1).filter(x=>x%2===1);
    else if(b.dataset.v==='even')v=Array.from({length:n},(_,i)=>i+1).filter(x=>x%2===0);
    else if(b.dataset.v==='half1')v=Array.from({length:Math.ceil(n/2)},(_,i)=>i+1);
    else v=Array.from({length:Math.floor(n/2)},(_,i)=>i+Math.ceil(n/2)+1);
    $('#ranges').value=v.join(',');
  });
  $('#doSplit').onclick=async()=>{if(!file)return toast('請先選擇 PDF');try{const pdf=await PDFLib.PDFDocument.load(await file.arrayBuffer()),n=pdf.getPageCount(),raw=$('#ranges').value.trim(),groups=raw.split(';').map(s=>parseSplitGroup(s,n)).filter(Boolean);if(!groups.length)return toast('請輸入有效頁碼，例如：1,3,5 或 1-3;4-6');for(let i=0;i<groups.length;i++){const out=await PDFLib.PDFDocument.create(),pages=await out.copyPages(pdf,groups[i].map(x=>x-1));pages.forEach(p=>out.addPage(p));download(new Blob([await out.save()],{type:'application/pdf'}),`${file.name.replace(/\.pdf$/i,'')}_part-${i+1}.pdf`)}toast(`完成 ${groups.length} 個 PDF`)}catch(e){toast('分割失敗：'+e.message)}};
}
