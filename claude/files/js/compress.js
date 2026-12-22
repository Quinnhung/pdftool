import {$,toast,bindDrop,setDropFileState,download}from './core.js';

// Re-render each page as JPEG at `dpi`, keeping the page's original size (as viewers show it).
export async function buildCompressedPdf(pdfjsDoc,{quality=0.82,dpi=150}={}){
  const out=await PDFLib.PDFDocument.create();
  for(let i=1;i<=pdfjsDoc.numPages;i++){
    const pg=await pdfjsDoc.getPage(i),size=pg.getViewport({scale:1}),v=pg.getViewport({scale:dpi/72}),c=document.createElement('canvas');
    c.width=Math.max(1,Math.round(v.width));c.height=Math.max(1,Math.round(v.height));
    const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
    await pg.render({canvasContext:g,viewport:v}).promise;
    const b=await new Promise((r,j)=>c.toBlob(x=>x?r(x):j(Error('無法建立頁面影像')),'image/jpeg',quality));
    c.width=c.height=0;pg.cleanup?.();
    const img=await out.embedJpg(await b.arrayBuffer());
    out.addPage([size.width,size.height]).drawImage(img,{x:0,y:0,width:size.width,height:size.height});
  }
  return out.save();
}

export function renderCompress(ctx){$('#panel').innerHTML=`<h2 class="text-xl font-bold">PDF 壓縮</h2><p class="mt-1 text-sm text-slate-500">以重新渲染方式建立輕量 PDF，適合圖片型 / 掃描型 PDF；頁面尺寸維持不變。文字與向量 PDF 建議保留原檔。</p><div id="cpDrop" class="drop mt-5 cursor-pointer rounded-2xl p-8 text-center"></div><div class="mt-4 grid gap-3 sm:grid-cols-2"><label class="text-sm">品質<select id="cpQ" class="mt-1 w-full rounded-lg border p-3"><option value="0.82">平衡</option><option value="0.65">高壓縮</option></select></label><label class="text-sm">解析度<select id="cpS" class="mt-1 w-full rounded-lg border p-3"><option value="150">150 DPI（清晰）</option><option value="110">110 DPI（平衡）</option><option value="72">72 DPI（最小）</option></select></label></div><button id="cpGo" class="mt-5 rounded-lg bg-blue-600 px-5 py-2.5 text-white">開始壓縮</button>`;let file=null;bindDrop('cpDrop',f=>{file=f[0];setDropFileState('cpDrop',file,'application/pdf')},'application/pdf',false);$('#cpGo').onclick=async()=>{if(!file)return toast('請先選擇 PDF');try{const bytes=await buildCompressedPdf(await ctx.getPDF(file),{quality:+$('#cpQ').value,dpi:+$('#cpS').value});download(new Blob([bytes],{type:'application/pdf'}),file.name.replace(/\.pdf$/i,'')+'_compressed.pdf');const kb=n=>Math.max(1,Math.round(n/1024)).toLocaleString();toast(bytes.length>=file.size?`壓縮後（${kb(bytes.length)} KB）沒有比原檔（${kb(file.size)} KB）小，建議保留原檔`:`壓縮完成：${kb(file.size)} KB → ${kb(bytes.length)} KB`)}catch(e){toast('壓縮失敗：'+e.message)}}}
