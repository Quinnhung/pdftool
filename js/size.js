import {$,toast,bindDrop,setDropFileState,download}from './core.js';
import {visibleBox,normalizeRotation,visualTransform,drawOptions} from './pdf-geometry.js';
const PAPER={A4:[595.28,841.89],A3:[841.89,1190.55],A5:[419.53,595.28],Letter:[612,792]};

// Fit every page (as a viewer shows it, /Rotate included) onto the chosen paper size.
export async function buildSizedPdf(bytes,{paper='A4',mode='contain'}={}){
  const src=await PDFLib.PDFDocument.load(bytes),out=await PDFLib.PDFDocument.create(),[W,H]=PAPER[paper]||PAPER.A4;
  const pages=src.getPages(),boxes=pages.map(p=>visibleBox(p.getMediaBox(),p.getCropBox()));
  const embedded=await out.embedPages(pages,boxes.map(b=>({left:b.left,bottom:b.bottom,right:b.right,top:b.top})));
  pages.forEach((p,i)=>{
    const t=visualTransform(boxes[i].width,boxes[i].height,normalizeRotation(p.getRotation().angle));
    const scale=mode==='cover'?Math.max(W/t.width,H/t.height):Math.min(W/t.width,H/t.height);
    const o=drawOptions(t.matrix,scale,(W-t.width*scale)/2,(H-t.height*scale)/2);
    out.addPage([W,H]).drawPage(embedded[i],{x:o.x,y:o.y,rotate:PDFLib.degrees(o.rotate),xScale:o.xScale,yScale:o.yScale});
  });
  return out.save();
}

export function renderSize(){
 $('#panel').innerHTML=`<h2 class="text-xl font-bold">頁面尺寸統一</h2><p class="mt-1 text-sm text-slate-500">將每頁重新排版到指定紙張尺寸，內容保持比例。</p><div id="szDrop" class="drop mt-5 cursor-pointer rounded-2xl p-8 text-center"></div><div class="mt-4 grid gap-3 sm:grid-cols-2"><label class="text-sm">紙張<select id="szPaper" class="mt-1 w-full rounded-lg border p-3"><option value="A4">A4</option><option value="A3">A3</option><option value="A5">A5</option><option value="Letter">Letter</option></select></label><label class="text-sm">模式<select id="szMode" class="mt-1 w-full rounded-lg border p-3"><option value="contain">保持比例</option><option value="cover">填滿頁面</option></select></label></div><button id="szGo" class="mt-5 rounded-lg bg-blue-600 px-5 py-2.5 text-white">統一尺寸</button>`;
 let file=null;bindDrop('szDrop',f=>{file=f[0];setDropFileState('szDrop',file,'application/pdf')},'application/pdf',false);
 $('#szGo').onclick=async()=>{if(!file)return toast('請先選擇 PDF');try{const bytes=await buildSizedPdf(await file.arrayBuffer(),{paper:$('#szPaper').value,mode:$('#szMode').value});download(new Blob([bytes],{type:'application/pdf'}),file.name.replace(/\.pdf$/i,'')+'_'+$('#szPaper').value+'.pdf');toast('頁面尺寸統一完成')}catch(e){toast('處理失敗：'+e.message)}};
}
