import {$,bindDrop,toast,download} from './core.js';

export function mirrorPageTransform(width,height,mode){
  if(mode==='horizontal')return {x:width,y:0,xScale:-1,yScale:1};
  if(mode==='vertical')return {x:0,y:height,xScale:1,yScale:-1};
  return {x:width,y:height,xScale:-1,yScale:-1};
}

export async function mirrorPdf(pdf,mode){
  const out=await PDFLib.PDFDocument.create();
  const pages=pdf.getPages();
  for(const src of pages){
    const {width,height}=src.getSize();
    const target=out.addPage([width,height]);
    const embedded=await out.embedPage(src);
    target.drawPage(embedded,mirrorPageTransform(width,height,mode));
    target.setRotation(src.getRotation());
  }
  return out;
}

export function renderMirror(ctx){
  $('#panel').innerHTML=`<div><h2 class="text-xl font-bold">頁面鏡像</h2><p class="mt-1 text-sm text-slate-500">將 PDF 每一頁內容水平、垂直或雙向鏡像；頁面尺寸維持不變。</p></div><div id="mirrorDrop" class="drop mt-5 cursor-pointer rounded-2xl p-8 text-center"><div class="text-4xl">↔️</div><b>拖放 PDF 到這裡</b><div id="mirrorName" class="mt-1 text-xs text-slate-500">或點擊選擇檔案</div></div><div class="mt-5 grid gap-3 sm:grid-cols-3"><button class="mirror-mode rounded-xl border p-4 text-left" data-mode="horizontal"><b>↔ 水平鏡像</b><span class="mt-1 block text-xs text-slate-500">左右翻轉</span></button><button class="mirror-mode rounded-xl border p-4 text-left" data-mode="vertical"><b>↕ 垂直鏡像</b><span class="mt-1 block text-xs text-slate-500">上下翻轉</span></button><button class="mirror-mode rounded-xl border p-4 text-left" data-mode="both"><b>⤢ 雙向鏡像</b><span class="mt-1 block text-xs text-slate-500">左右＋上下翻轉</span></button></div><div class="mt-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">提示：若 PDF 頁面原本帶有 Rotate 旋轉記錄，建議先到「整理 / 合併」將 Rotate 歸 0，再進行鏡像，可避免不同閱讀器的方向差異。</div><button id="doMirror" class="mt-5 rounded-lg bg-blue-600 px-5 py-2.5 font-semibold text-white">產生鏡像 PDF</button>`;
  let file=null,mode='horizontal';
  bindDrop('mirrorDrop',files=>{file=files[0];$('#mirrorName').textContent=file?.name||''},'application/pdf',false);
  document.querySelectorAll('.mirror-mode').forEach(button=>button.onclick=()=>{mode=button.dataset.mode;document.querySelectorAll('.mirror-mode').forEach(b=>b.classList.toggle('border-blue-600',b===button))});
  document.querySelector('.mirror-mode')?.classList.add('border-blue-600');
  $('#doMirror').onclick=async()=>{if(!file)return toast('請先選擇 PDF');try{const pdf=await PDFLib.PDFDocument.load(await file.arrayBuffer()),out=await mirrorPdf(pdf,mode),suffix=mode==='horizontal'?'horizontal':mode==='vertical'?'vertical':'both';download(new Blob([await out.save()],{type:'application/pdf'}),`${file.name.replace(/\.pdf$/i,'')}_mirror-${suffix}.pdf`);toast('鏡像 PDF 產生完成')}catch(e){toast('鏡像失敗：'+e.message)}};
}
