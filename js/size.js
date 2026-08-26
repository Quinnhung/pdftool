import {$,toast,pick,download} from './core.js';

const PAPER={A4:[595.28,841.89],A3:[841.89,1190.55],A5:[419.53,595.28],Letter:[612,792]};

export function renderSize(){
 $('#panel').innerHTML=`<h2 class="text-xl font-bold">頁面尺寸統一</h2><p class="mt-1 text-sm text-slate-500">將每頁重新排版到指定紙張尺寸，內容保持比例。</p><div id="szDrop" class="drop mt-5 cursor-pointer rounded-2xl p-8 text-center">📄 選擇 PDF</div><div class="mt-4 grid gap-3 sm:grid-cols-2"><label class="text-sm">紙張<select id="szPaper" class="mt-1 w-full rounded-lg border p-3"><option value="A4">A4</option><option value="A3">A3</option><option value="A5">A5</option><option value="Letter">Letter</option></select></label><label class="text-sm">模式<select id="szMode" class="mt-1 w-full rounded-lg border p-3"><option value="contain">保持比例</option><option value="cover">填滿頁面</option></select></label></div><button id="szGo" class="mt-5 rounded-lg bg-blue-600 px-5 py-2.5 text-white">統一尺寸</button>`;
 let file=null;
 $('#szDrop').onclick=()=>pick(false,'application/pdf',f=>{file=f[0];$('#szDrop').textContent=file?.name||''});
 $('#szGo').onclick=async()=>{
   if(!file)return toast('請先選擇 PDF');
   try{
     const src=await PDFLib.PDFDocument.load(await file.arrayBuffer()),out=await PDFLib.PDFDocument.create();
     const [W,H]=PAPER[$('#szPaper').value];
     const mode=$('#szMode').value;
     for(let i=0;i<src.getPageCount();i++){
       const pg=src.getPages()[i],{width,height}=pg.getSize(),rot=((pg.getRotation().angle||0)%360+360)%360;
       const rotated=rot===90||rot===270,visualW=rotated?height:width,visualH=rotated?width:height;
       const scale=mode==='cover'?Math.max(W/visualW,H/visualH):Math.min(W/visualW,H/visualH);
       const w=visualW*scale,h=visualH*scale;
       const page=out.addPage([W,H]);
       const embedded=await out.embedPage(pg);
       const x=(W-w)/2,y=(H-h)/2;
       if(rot===0) page.drawPage(embedded,{x,y,width:w,height:h});
       else if(rot===90) page.drawPage(embedded,{x:x+h,y,width:w,height:h,rotate:PDFLib.degrees(90)});
       else if(rot===180) page.drawPage(embedded,{x:x+w,y:y+h,width:w,height:h,rotate:PDFLib.degrees(180)});
       else page.drawPage(embedded,{x,y:y+w,width:w,height:h,rotate:PDFLib.degrees(270)});
       page.setRotation(PDFLib.degrees(0));
     }
     download(new Blob([await out.save()],{type:'application/pdf'}),file.name.replace(/\.pdf$/i,'')+'_'+$('#szPaper').value+'.pdf');
     toast('頁面尺寸統一完成');
   }catch(e){toast('處理失敗：'+e.message)}
 };
}
