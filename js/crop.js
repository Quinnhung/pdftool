import {$,toast,pick,download} from './core.js';

const PRESETS={free:null,a4:[595.28,841.89],square:[1,1],ratio16_9:[16,9],ratio4_3:[4,3]};
function clamp(v,min,max){return Math.max(min,Math.min(max,v));}
function normRect(x,y,w,h,pageW,pageH){
  const nx=clamp(x,0,pageW),ny=clamp(y,0,pageH);
  const nw=clamp(w,1,pageW-nx),nh=clamp(h,1,pageH-ny);
  return{x:nx,y:ny,w:nw,h:nh};
}

export function renderCrop(){
 $('#panel').innerHTML=`<h2 class="text-xl font-bold">頁面裁切</h2><p class="mt-1 text-sm text-slate-500">直接在預覽圖上拖曳框選裁切範圍；也可用右側數值精確微調。</p><div id="cropDrop" class="drop mt-5 cursor-pointer rounded-2xl p-8 text-center">📄 選擇 PDF</div><div class="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]"><div class="rounded-xl border bg-slate-50 p-3"><div id="cropStage" class="relative mx-auto w-fit max-w-full overflow-hidden"><canvas id="cropCanvas" class="mx-auto block max-h-[60vh] max-w-full"></canvas><canvas id="cropOverlay" class="absolute left-0 top-0 block h-full w-full cursor-crosshair"></canvas></div><p id="cropInfo" class="mt-2 text-center text-xs text-slate-500">請先選擇 PDF</p><p class="mt-1 text-center text-[11px] text-slate-400">提示：在預覽圖按住滑鼠左鍵拖曳即可建立裁切框</p></div><div class="space-y-3"><label class="text-sm">套用<select id="cropApply" class="mt-1 w-full rounded-lg border p-3"><option value="first">目前預覽頁</option><option value="all">全部頁面</option></select></label><label class="text-sm">預設<select id="cropPreset" class="mt-1 w-full rounded-lg border p-3"><option value="free">自由裁切</option><option value="a4">A4 比例</option><option value="square">1:1</option><option value="ratio16_9">16:9</option><option value="ratio4_3">4:3</option></select></label><div class="grid grid-cols-2 gap-2"><label class="text-xs">X<input id="cropX" type="number" min="0" value="0" class="mt-1 w-full rounded-lg border p-2"></label><label class="text-xs">Y<input id="cropY" type="number" min="0" value="0" class="mt-1 w-full rounded-lg border p-2"></label><label class="text-xs">寬度<input id="cropW" type="number" min="1" value="595" class="mt-1 w-full rounded-lg border p-2"></label><label class="text-xs">高度<input id="cropH" type="number" min="1" value="842" class="mt-1 w-full rounded-lg border p-2"></label></div><button id="cropReset" class="w-full rounded-lg border px-5 py-2.5">重設為整頁</button><button id="cropGo" class="w-full rounded-lg bg-blue-600 px-5 py-2.5 text-white">套用裁切並輸出</button></div></div>`;
 let file=null,pageW=595.28,pageH=841.89,previewScale=1,previewReady=false,renderTask=null;
 const canvas=$('#cropCanvas'),overlay=$('#cropOverlay'),info=$('#cropInfo'),stage=$('#cropStage'),ctx=overlay.getContext('2d');
 const getSettings=()=>({x:Number($('#cropX').value)||0,y:Number($('#cropY').value)||0,w:Number($('#cropW').value)||1,h:Number($('#cropH').value)||1});
 const setSettings=r=>{$('#cropX').value=Math.round(r.x);$('#cropY').value=Math.round(r.y);$('#cropW').value=Math.round(r.w);$('#cropH').value=Math.round(r.h);drawOverlay();};
 function drawOverlay(temp){
   if(!previewReady)return;
   const r=normRect((temp||getSettings()).x,(temp||getSettings()).y,(temp||getSettings()).w,(temp||getSettings()).h,pageW,pageH);
   const sx=canvas.clientWidth/pageW,sy=canvas.clientHeight/pageH;
   overlay.width=canvas.width;overlay.height=canvas.height;
   ctx.clearRect(0,0,overlay.width,overlay.height);
   ctx.save();ctx.fillStyle='rgba(15,23,42,.35)';ctx.fillRect(0,0,overlay.width,overlay.height);ctx.clearRect(r.x*previewScale,r.y*previewScale,r.w*previewScale,r.h*previewScale);ctx.strokeStyle='#2563eb';ctx.lineWidth=3*window.devicePixelRatio;ctx.setLineDash([9,6]);ctx.strokeRect(r.x*previewScale,r.y*previewScale,r.w*previewScale,r.h*previewScale);ctx.setLineDash([]);ctx.fillStyle='#2563eb';const hs=8*window.devicePixelRatio;[[r.x,r.y],[r.x+r.w,r.y],[r.x,r.y+r.h],[r.x+r.w,r.y+r.h]].forEach(([x,y])=>ctx.fillRect(x*previewScale-hs/2,y*previewScale-hs/2,hs,hs));ctx.restore();
   info.textContent=`裁切區域：${Math.round(r.w)} × ${Math.round(r.h)} pt｜位置：${Math.round(r.x)}, ${Math.round(r.y)}`;
 }
 async function loadPreview(){
   if(!file)return;
   try{
     if(renderTask){try{renderTask.cancel();}catch{}renderTask=null;}
     previewReady=false;
     const pdf=await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise;
     const page=await pdf.getPage(1),viewport=page.getViewport({scale:1});
     pageW=viewport.width;pageH=viewport.height;const maxW=Math.min(720,stage.parentElement.clientWidth||720);previewScale=maxW/pageW;const vp=page.getViewport({scale:previewScale});
     canvas.width=Math.round(vp.width);canvas.height=Math.round(vp.height);overlay.width=canvas.width;overlay.height=canvas.height;
     renderTask=page.render({canvasContext:canvas.getContext('2d'),viewport:vp});await renderTask.promise;renderTask=null;previewReady=true;
     $('#cropW').value=Math.round(pageW);$('#cropH').value=Math.round(pageH);$('#cropX').value=0;$('#cropY').value=0;drawOverlay();
   }catch(e){if(e?.name!=='RenderingCancelledException')toast('預覽失敗：'+e.message);}
 }
 $('#cropDrop').onclick=()=>pick(false,'application/pdf',async f=>{file=f[0];if(file){$('#cropDrop').textContent='📄 '+file.name;await loadPreview();}});
 ['cropX','cropY','cropW','cropH'].forEach(id=>$('#'+id).addEventListener('input',drawOverlay));
 $('#cropPreset').onchange=()=>{const p=PRESETS[$('#cropPreset').value];if(!p){$('#cropReset').click();return;}const ratio=p[0]/p[1];let w=pageW,h=pageH;if(ratio>=1){w=Math.min(pageW,pageH*ratio);h=w/ratio;}else{h=Math.min(pageH,pageW/ratio);w=h*ratio;}setSettings({x:(pageW-w)/2,y:(pageH-h)/2,w,h});};
 $('#cropReset').onclick=()=>setSettings({x:0,y:0,w:pageW,h:pageH});
 let drag=null;
 function point(e){const rect=overlay.getBoundingClientRect();return{x:clamp((e.clientX-rect.left)*pageW/rect.width,0,pageW),y:clamp((e.clientY-rect.top)*pageH/rect.height,0,pageH)};}
 overlay.addEventListener('pointerdown',e=>{if(!previewReady)return;e.preventDefault();overlay.setPointerCapture(e.pointerId);const p=point(e);drag={x0:p.x,y0:p.y};});
 overlay.addEventListener('pointermove',e=>{if(!drag)return;const p=point(e),x=Math.min(drag.x0,p.x),y=Math.min(drag.y0,p.y),w=Math.abs(p.x-drag.x0),h=Math.abs(p.y-drag.y0);drawOverlay({x,y,w:Math.max(1,w),h:Math.max(1,h)});});
 overlay.addEventListener('pointerup',e=>{if(!drag)return;const p=point(e),x=Math.min(drag.x0,p.x),y=Math.min(drag.y0,p.y),w=Math.abs(p.x-drag.x0),h=Math.abs(p.y-drag.y0);drag=null;if(w>2&&h>2)setSettings({x,y,w,h});});
 $('#cropGo').onclick=async()=>{if(!file)return toast('請先選擇 PDF');try{const src=await PDFLib.PDFDocument.load(await file.arrayBuffer()),out=await PDFLib.PDFDocument.create(),pages=src.getPages(),r0=getSettings(),applyAll=$('#cropApply').value==='all';for(let i=0;i<pages.length;i++){const pg=pages[i],r=applyAll?normRect(r0.x,r0.y,r0.w,r0.h,pg.getWidth(),pg.getHeight()):i===0?normRect(r0.x,r0.y,r0.w,r0.h,pg.getWidth(),pg.getHeight()):{x:0,y:0,w:pg.getWidth(),h:pg.getHeight()};const embedded=await out.embedPage(pg,{left:r.x,bottom:r.y,right:r.x+r.w,top:r.y+r.h});const page=out.addPage([r.w,r.h]);page.drawPage(embedded,{x:-r.x,y:-r.y,width:pg.getWidth(),height:pg.getHeight(),rotate:pg.getRotation()});page.setRotation(PDFLib.degrees(0));}download(new Blob([await out.save()],{type:'application/pdf'}),file.name.replace(/\.pdf$/i,'')+'_cropped.pdf');toast('裁切完成');}catch(e){toast('裁切失敗：'+e.message)}};
}
