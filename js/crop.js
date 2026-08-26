import {$,toast,pick,download} from './core.js';

const PRESETS={
  free:null,
  a4:[595.28,841.89],
  square:[1,1],
  ratio16_9:[16,9],
  ratio4_3:[4,3]
};

function clamp(v,min,max){return Math.max(min,Math.min(max,v));}
function normRect(x,y,w,h,pageW,pageH){
  const nx=clamp(x,0,pageW), ny=clamp(y,0,pageH);
  const nw=clamp(w,1,pageW-nx), nh=clamp(h,1,pageH-ny);
  return {x:nx,y:ny,w:nw,h:nh};
}

async function preview(file,canvas,info,settings){
  const data=await file.arrayBuffer();
  const pdf=await pdfjsLib.getDocument({data}).promise;
  const page=await pdf.getPage(1);
  const viewport=page.getViewport({scale:1});
  const maxW=Math.min(720,canvas.parentElement.clientWidth||720), scale=maxW/viewport.width;
  const vp=page.getViewport({scale});
  canvas.width=Math.round(vp.width); canvas.height=Math.round(vp.height);
  await page.render({canvasContext:canvas.getContext('2d'),viewport:vp}).promise;
  const ctx=canvas.getContext('2d');
  const sx=canvas.width/viewport.width, sy=canvas.height/viewport.height;
  const r=normRect(settings.x,settings.y,settings.w,settings.h,viewport.width,viewport.height);
  ctx.save();ctx.strokeStyle='#2563eb';ctx.lineWidth=3;ctx.setLineDash([8,6]);
  ctx.strokeRect(r.x*sx,r.y*sy,r.w*sx,r.h*sy);ctx.restore();
  info.textContent=`裁切區域：${Math.round(r.w)} × ${Math.round(r.h)} pt｜位置：${Math.round(r.x)}, ${Math.round(r.y)}`;
}

export function renderCrop(){
 $('#panel').innerHTML=`<h2 class="text-xl font-bold">頁面裁切</h2><p class="mt-1 text-sm text-slate-500">以可視化裁切框選取頁面內容，可套用目前頁或全部頁面。</p><div id="cropDrop" class="drop mt-5 cursor-pointer rounded-2xl p-8 text-center">📄 選擇 PDF</div><div class="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]"><div class="rounded-xl border bg-slate-50 p-3"><canvas id="cropCanvas" class="mx-auto block max-h-[60vh] max-w-full"></canvas><p id="cropInfo" class="mt-2 text-center text-xs text-slate-500">請先選擇 PDF</p></div><div class="space-y-3"><label class="text-sm">套用<select id="cropApply" class="mt-1 w-full rounded-lg border p-3"><option value="first">目前預覽頁</option><option value="all">全部頁面</option></select></label><label class="text-sm">預設<select id="cropPreset" class="mt-1 w-full rounded-lg border p-3"><option value="free">自由裁切</option><option value="a4">A4 比例</option><option value="square">1:1</option><option value="ratio16_9">16:9</option><option value="ratio4_3">4:3</option></select></label><div class="grid grid-cols-2 gap-2"><label class="text-xs">X<input id="cropX" type="number" min="0" value="0" class="mt-1 w-full rounded-lg border p-2"></label><label class="text-xs">Y<input id="cropY" type="number" min="0" value="0" class="mt-1 w-full rounded-lg border p-2"></label><label class="text-xs">寬度<input id="cropW" type="number" min="1" value="595" class="mt-1 w-full rounded-lg border p-2"></label><label class="text-xs">高度<input id="cropH" type="number" min="1" value="842" class="mt-1 w-full rounded-lg border p-2"></label></div><button id="cropGo" class="w-full rounded-lg bg-blue-600 px-5 py-2.5 text-white">套用裁切並輸出</button></div></div>`;
 let file=null, pageW=595.28,pageH=841.89;
 const canvas=$('#cropCanvas'),info=$('#cropInfo');
 const settings=()=>({x:Number($('#cropX').value)||0,y:Number($('#cropY').value)||0,w:Number($('#cropW').value)||1,h:Number($('#cropH').value)||1});
 const redraw=()=>file&&preview(file,canvas,info,settings()).catch(e=>toast('預覽失敗：'+e.message));
 $('#cropDrop').onclick=()=>pick(false,'application/pdf',async f=>{file=f[0];$('#cropDrop').textContent=file?.name||'';try{const pdf=await PDFLib.PDFDocument.load(await file.arrayBuffer());const p=pdf.getPages()[0];pageW=p.getWidth();pageH=p.getHeight();$('#cropW').value=Math.round(pageW);$('#cropH').value=Math.round(pageH);redraw();}catch(e){toast('PDF 讀取失敗：'+e.message)}});
 ['cropX','cropY','cropW','cropH'].forEach(id=>$('#'+id).addEventListener('input',redraw));
 $('#cropPreset').onchange=()=>{const p=PRESETS[$('#cropPreset').value];if(!p)return redraw();const ratio=p[0]/p[1];let w=pageW,h=pageH;if(ratio>=1){w=Math.min(pageW,pageH*ratio);h=w/ratio;}else{h=Math.min(pageH,pageW/ratio);w=h*ratio;}$('#cropW').value=Math.round(w);$('#cropH').value=Math.round(h);$('#cropX').value=Math.round((pageW-w)/2);$('#cropY').value=Math.round((pageH-h)/2);redraw();};
 $('#cropGo').onclick=async()=>{if(!file)return toast('請先選擇 PDF');try{const src=await PDFLib.PDFDocument.load(await file.arrayBuffer()),out=await PDFLib.PDFDocument.create();const pages=src.getPages();const r0=settings();const applyAll=$('#cropApply').value==='all';for(let i=0;i<pages.length;i++){const pg=pages[i],r=applyAll?normRect(r0.x,r0.y,r0.w,r0.h,pg.getWidth(),pg.getHeight()):i===0?normRect(r0.x,r0.y,r0.w,r0.h,pg.getWidth(),pg.getHeight()):{x:0,y:0,w:pg.getWidth(),h:pg.getHeight()};const embedded=await out.embedPage(pg,{left:r.x,bottom:r.y,right:r.x+r.w,top:r.y+r.h});const page=out.addPage([r.w,r.h]);page.drawPage(embedded,{x:-r.x,y:-r.y,width:pg.getWidth(),height:pg.getHeight(),rotate:pg.getRotation()});page.setRotation(PDFLib.degrees(0));}download(new Blob([await out.save()],{type:'application/pdf'}),file.name.replace(/\.pdf$/i,'')+'_cropped.pdf');toast('裁切完成');}catch(e){toast('裁切失敗：'+e.message)}};
}
