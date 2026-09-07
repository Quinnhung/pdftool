import {$,toast,bindDrop,setDropFileState,download} from './core.js';

let previewFile=null, previewPdf=null, previewPage=null;

function renderPreview(){
  const canvas=$('#pnCanvas'),wrap=$('#pnPreview');
  if(!canvas||!previewPage)return;
  const ctx=canvas.getContext('2d');
  const base=previewPage.getViewport({scale:1});
  const maxW=Math.max(260,(wrap?.clientWidth||520)-24);
  const scale=Math.min(1.6,maxW/base.width);
  const vp=previewPage.getViewport({scale});
  canvas.width=Math.ceil(vp.width); canvas.height=Math.ceil(vp.height);
  canvas.style.width=`${Math.ceil(vp.width)}px`; canvas.style.height=`${Math.ceil(vp.height)}px`;
  previewPage.render({canvasContext:ctx,viewport:vp}).promise.then(()=>{
    const start=Number($('#pnStart').value)||1;
    const fmt=$('#pnFmt').value;
    const pos=$('#pnPos').value;
    const size=Number($('#pnSize').value)||10;
    const n=start;
    const text=fmt==='page'?`Page ${n}`:String(n);
    ctx.save();
    ctx.font=`${size*scale}px Arial, sans-serif`;
    ctx.fillStyle='rgba(15,23,42,.9)';
    ctx.textBaseline='alphabetic';
    const tw=ctx.measureText(text).width;
    const margin=18*scale;
    let x=(canvas.width-tw)/2, y=canvas.height-margin;
    if(pos==='bottom-left')x=margin;
    if(pos==='bottom-right')x=canvas.width-tw-margin;
    if(pos==='top-center'){x=(canvas.width-tw)/2;y=margin+size*scale;}
    if(pos==='top-left'){x=margin;y=margin+size*scale;}
    if(pos==='top-right'){x=canvas.width-tw-margin;y=margin+size*scale;}
    ctx.fillText(text,x,y);
    ctx.restore();
  }).catch(e=>toast('預覽失敗：'+e.message));
}

async function loadPreview(file){
  previewFile=file;
  try{
    const bytes=await file.arrayBuffer();
    previewPdf=await window.pdfjsLib.getDocument({data:bytes}).promise;
    previewPage=await previewPdf.getPage(1);
    const rotate=((previewPage.rotate||0)%360+360)%360;
    $('#pnRotateWarning')?.classList.toggle('hidden',rotate===0);
    $('#pnPreviewEmpty')?.classList.add('hidden');
    $('#pnCanvas')?.classList.remove('hidden');
    renderPreview();
  }catch(e){
    toast('預覽失敗：'+e.message);
  }
}

export function renderPageNum(){
  $('#panel').innerHTML=`<h2 class="text-xl font-bold">頁碼</h2><p class="mt-1 text-sm text-slate-500">在輸出前預覽頁碼位置與樣式，並套用到 PDF。</p><div id="pnRotateWarning" class="hidden mt-4 rounded-xl border-2 border-amber-400 bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"><b>⚠️ 此 PDF 含有頁面 Rotate 轉向資訊</b><p class="mt-1">目前文件中有頁面的 Rotate 不是 0°。頁碼仍會正常輸出，但預覽位置與實際 PDF 可能不同。若希望預覽與輸出使用一致座標，建議先到「整理 / 合併」使用「轉向後 Rotate 歸 0」。若你刻意要保留 Rotate（例如對稱頁面），可直接繼續使用。</p></div><div class="mt-5 grid gap-5 lg:grid-cols-[minmax(280px,1fr)_minmax(280px,1fr)]"><div><div id="pnDrop" class="drop mt-1 cursor-pointer rounded-2xl p-8 text-center"></div><div class="mt-4 grid gap-3 sm:grid-cols-2"><label class="text-sm">起始頁碼<input id="pnStart" type="number" min="1" value="1" class="mt-1 w-full rounded-lg border p-3"></label><label class="text-sm">格式<select id="pnFmt" class="mt-1 w-full rounded-lg border p-3"><option value="n">1 / 2 / 3</option><option value="page">Page 1</option></select></label><label class="text-sm">位置<select id="pnPos" class="mt-1 w-full rounded-lg border p-3"><option value="bottom-center">下方置中</option><option value="bottom-left">下方靠左</option><option value="bottom-right">下方靠右</option><option value="top-center">上方置中</option><option value="top-left">上方靠左</option><option value="top-right">上方靠右</option></select></label><label class="text-sm">字體大小<input id="pnSize" type="number" min="6" max="72" value="10" class="mt-1 w-full rounded-lg border p-3"></label></div><button id="pnGo" class="mt-5 rounded-lg bg-blue-600 px-5 py-2.5 text-white">加入頁碼</button></div><div id="pnPreview" class="rounded-2xl border bg-slate-50 p-3 dark:bg-slate-900"><div id="pnPreviewEmpty" class="flex min-h-[320px] items-center justify-center text-sm text-slate-400">選擇 PDF 後顯示第一頁預覽</div><canvas id="pnCanvas" class="mx-auto hidden max-w-full shadow" aria-label="頁碼預覽"></canvas></div></div>`;
  let file=null;
  bindDrop('pnDrop',f=>{file=f[0];setDropFileState('pnDrop',file,'application/pdf');loadPreview(file);},'application/pdf',false);
  ['pnStart','pnFmt','pnPos','pnSize'].forEach(id=>$('#'+id).addEventListener('input',renderPreview));
  $('#pnGo').onclick=async()=>{
    if(!file)return toast('請先選擇 PDF');
    try{
      const pdf=await PDFLib.PDFDocument.load(await file.arrayBuffer());
      const font=await pdf.embedFont(PDFLib.StandardFonts.Helvetica);
      const start=Math.max(1,Number($('#pnStart').value)||1),size=Math.max(6,Math.min(72,Number($('#pnSize').value)||10)),fmt=$('#pnFmt').value,pos=$('#pnPos').value;
      pdf.getPages().forEach((p,i)=>{
        const {width,height}=p.getSize(),n=start+i,text=fmt==='page'?`Page ${n}`:String(n),tw=font.widthOfTextAtSize(text,size),margin=18;
        let x=(width-tw)/2,y=18;
        if(pos==='bottom-left')x=margin;
        if(pos==='bottom-right')x=width-tw-margin;
        if(pos==='top-center'){x=(width-tw)/2;y=height-margin-size;}
        if(pos==='top-left'){x=margin;y=height-margin-size;}
        if(pos==='top-right'){x=width-tw-margin;y=height-margin-size;}
        p.drawText(text,{x,y,size,font,color:PDFLib.rgb(0.06,0.09,0.16)});
      });
      download(new Blob([await pdf.save()],{type:'application/pdf'}),file.name.replace(/\.pdf$/i,'')+'_pagenum.pdf');toast('頁碼完成');
    }catch(e){toast('處理失敗：'+e.message)}
  };
}
