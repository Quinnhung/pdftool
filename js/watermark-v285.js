import { $, toast, bindDrop, download } from './core.js';

const SHAPES=[
  ['rect','矩形'],['round','圓角矩形'],
  ['d1','對角圓角：左上／右下'],['d2','對角圓角：右上／左下'],
  ['oval','橢圓'],['capsule','扁橢圓'],['hex','六角形'],['dashed','虛線框'],['tag','標籤形']
];
const PRESET_KEY='qus-pdf-watermark-presets-v1';
const clamp=(v,a,b,d)=>{v=Number(v);return Number.isFinite(v)?Math.min(b,Math.max(a,v)):d};
const rot=p=>((p?.getRotation?.().angle||0)%360+360)%360;
const viewSize=p=>{const w=p.getWidth(),h=p.getHeight(),r=rot(p);return r%180?{w:h,h:w}:{w,h}};
function visualToPdf(x,y,p){
  const w=p.getWidth(),h=p.getHeight(),r=rot(p);
  if(r===90)return{x:y,y:h-x};
  if(r===180)return{x:w-x,y:y};
  if(r===270)return{x:w-y,y:x};
  return{x,y:h-y};
}
function centeredBox(cx,cy,w,h,deg){
  const a=deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  const xs=[0,w*c,-h*s,w*c-h*s],ys=[0,w*s,h*c,w*s+h*c];
  const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  return{x:cx-(minX+maxX)/2,y:cy-(minY+maxY)/2};
}
function drawShape(g,cx,cy,w,h,s){
  const l=cx-w/2,t=cy-h/2,r=Math.min(w,h)*.18;
  g.beginPath();
  if(s==='rect'||s==='dashed')g.rect(l,t,w,h);
  else if(s==='round')g.roundRect(l,t,w,h,r);
  else if(s==='capsule')g.roundRect(l,t,w,h,Math.min(w,h)/2);
  else if(s==='d1'){
    g.moveTo(l+r,t);g.lineTo(l+w,t);g.lineTo(l+w,t+h-r);g.quadraticCurveTo(l+w,t+h,l+w-r,t+h);
    g.lineTo(l,t+h);g.lineTo(l,t+r);g.quadraticCurveTo(l,t,l+r,t);g.closePath();
  }else if(s==='d2'){
    g.moveTo(l,t);g.lineTo(l+w-r,t);g.quadraticCurveTo(l+w,t,l+w,t+r);g.lineTo(l+w,t+h);
    g.lineTo(l+r,t+h);g.quadraticCurveTo(l,t+h,l,t+h-r);g.lineTo(l,t);g.closePath();
  }else if(s==='oval')g.ellipse(cx,cy,w/2,h/2,0,0,Math.PI*2);
  else if(s==='hex'){
    g.moveTo(l+w*.2,t);g.lineTo(l+w*.8,t);g.lineTo(l+w,cy);g.lineTo(l+w*.8,t+h);g.lineTo(l+w*.2,t+h);g.lineTo(l,cy);g.closePath();
  }else if(s==='tag'){
    g.moveTo(l+r,t);g.lineTo(l+w,t);g.lineTo(l+w,t+h);g.lineTo(l+r,t+h);g.lineTo(l,cy);g.closePath();
  }else g.rect(l,t,w,h);
}
function makeText(s){
  const d=2,c=document.createElement('canvas'),g=c.getContext('2d'),f=Math.max(8,s.size)*d;
  g.font=`${f}px sans-serif`;const w=Math.ceil(g.measureText(s.text).width)+64*d;
  c.width=Math.max(1,w);c.height=Math.max(1,Math.ceil(f*1.7));g.font=`${f}px sans-serif`;g.fillStyle=s.tc;
  g.textAlign='center';g.textBaseline='middle';g.fillText(s.text,w/2,c.height/2);return c;
}
function makeStamp(s){
  const d=2,c=document.createElement('canvas');
  const f=Math.max(8,s.size*.28)*d,n=Math.max(8,s.size*.30)*d,a=s.after?Math.max(8,s.size*.28)*d:0,p=44*d;
  const g=c.getContext('2d');
  g.font=`bold ${f}px sans-serif`;const w1=g.measureText(s.stamp).width;
  g.font=`${n}px sans-serif`;const w2=g.measureText(s.date).width;
  g.font=`${a}px sans-serif`;const w3=s.after?g.measureText(s.after).width:0;
  const gap1=Math.max(0,Number(s.g1)||0)*d,gap2=Math.max(0,Number(s.g2)||0)*d;
  const rows=s.after?a+gap2:0,w=Math.ceil(Math.max(w1,w2,w3)+p*2),h=Math.ceil(f+n+rows+gap1+p*2);
  c.width=Math.max(1,w);c.height=Math.max(1,h);
  const x=c.getContext('2d'),cx=w/2;x.lineWidth=Math.max(2,s.border*d);x.strokeStyle=s.bc;
  drawShape(x,cx,h/2,w-p,h-p,s.shape);if(s.shape==='dashed')x.setLineDash([8*d,5*d]);x.stroke();x.setLineDash([]);
  x.fillStyle=s.tc;x.textAlign='center';x.textBaseline='middle';let y=p+f/2;
  x.font=`bold ${f}px sans-serif`;x.fillText(s.stamp,cx,y);y+=f/2+gap1+n/2;
  x.font=`${n}px sans-serif`;x.fillText(s.date,cx,y);
  if(s.after){y+=n/2+gap2+a/2;x.font=`${a}px sans-serif`;x.fillText(s.after,cx,y)}
  return c;
}
function dataUrl(c){return c.toDataURL('image/png')}
async function loadImageFile(f){return new Promise((resolve,reject)=>{const u=URL.createObjectURL(f),i=new Image();i.onload=()=>{URL.revokeObjectURL(u);resolve(i)};i.onerror=()=>{URL.revokeObjectURL(u);reject(Error('圖片讀取失敗'))};i.src=u})}
function dataUrlToBytes(u){const b=atob(u.split(',')[1]||'');const a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a}

export function renderWatermark(){
  $('#panel').innerHTML=`<h2 class="text-xl font-bold">浮水印 / 印章</h2><p class="mt-1 text-sm text-slate-500">文字、圖片、日期章；預覽可拖曳，X / Y 可微調。</p>
  <div id="wmWarn" class="hidden mt-3 rounded-xl border-2 border-amber-400 bg-amber-50 p-3 text-sm text-amber-900">⚠️ 此 PDF 含 Rotate 轉向資訊。浮水印位置以畫面方向設定；若要將頁面座標固定化，請先使用「整理 / 合併」處理。</div>
  <div class="mt-4 grid gap-5 lg:grid-cols-2"><div>
  <div id="wmDrop" class="drop cursor-pointer rounded-xl p-6 text-center">📄 選擇 PDF</div><div id="wmFile" class="mt-2 text-sm text-slate-600"></div>
  <label class="mt-3 block text-sm">套用方式<select id="wmScope" class="mt-1 w-full rounded-lg border p-2"><option value="all">全部頁面（同一視覺位置）</option><option value="each">逐頁設定位置</option></select></label>
  <div id="wmPageBox" class="hidden mt-2 grid grid-cols-[auto_1fr] gap-2 items-center"><label>目前頁</label><select id="wmPage" class="rounded border p-2"></select></div>
  <label class="mt-3 block text-sm">類型<select id="wmType" class="mt-1 w-full rounded border p-2"><option value="text">文字浮水印</option><option value="image">圖片浮水印</option><option value="date">日期章</option></select></label>
  <div id="wmF" class="mt-3 grid gap-2 sm:grid-cols-2"></div>
  <div class="mt-3 grid gap-2 sm:grid-cols-2"><label>X<input id="wmX" type="number" step="1" value="298" class="mt-1 w-full rounded border p-2"></label><label>Y<input id="wmY" type="number" step="1" value="421" class="mt-1 w-full rounded border p-2"></label><label>大小<input id="wmSize" type="number" min="8" max="2000" value="36" class="mt-1 w-full rounded border p-2"></label><label>透明度<input id="wmOpacity" type="number" min="0" max="1" step="0.05" value="0.22" class="mt-1 w-full rounded border p-2"></label><label>旋轉<input id="wmRotate" type="number" step="1" value="45" class="mt-1 w-full rounded border p-2"></label></div>
  <label class="block mt-2 text-sm">位置<select id="wmPos" class="mt-1 w-full rounded border p-2"><option value="center">中央</option><option value="top">上方</option><option value="bottom">下方</option><option value="custom">自訂</option></select></label>
  <div class="mt-4 rounded-xl border bg-slate-50 p-3"><div class="flex flex-wrap items-end gap-2"><label class="min-w-[180px] flex-1 text-sm">樣式名稱<input id="wmPresetName" placeholder="例如：紅色收件章" class="mt-1 w-full rounded border p-2"></label><button id="wmPresetSave" type="button" class="rounded-lg bg-slate-800 px-3 py-2 text-sm text-white">儲存樣式</button><button id="wmPresetDelete" type="button" class="rounded-lg border px-3 py-2 text-sm">刪除</button></div><div class="mt-2 flex gap-2"><select id="wmPreset" class="min-w-0 flex-1 rounded border p-2"><option value="">選擇已儲存樣式</option></select><button id="wmPresetLoad" type="button" class="rounded-lg border px-3 py-2 text-sm">載入</button></div><p class="mt-2 text-xs text-slate-500">樣式儲存在本機瀏覽器；圖片檔案不會隨樣式儲存。</p></div>
  <button id="wmGo" class="mt-4 rounded bg-blue-600 px-4 py-2 text-white">套用浮水印</button>
  </div><div><div class="mb-2 text-sm">預覽（拖曳浮水印）</div><div id="wmPreview" class="rounded-xl border bg-slate-100 p-4 flex justify-center overflow-auto"><canvas id="wmC" class="max-w-full max-h-[500px] touch-none cursor-move bg-white shadow"></canvas></div></div></div>`;

  let file=null,pdf=null,pdfjs=null,srcPage=null,img=null,current=0,renderTask=null,renderSeq=0,baseC=null,previewScale=1;
  const positions=new Map(),C=$('#wmC'),G=C.getContext('2d');
  const val=id=>$('#'+id)?.value??'';const num=(id,d)=>{const n=Number(val(id));return Number.isFinite(n)?n:d};
  const opacity=()=>{const v=clamp(num('wmOpacity',.22),0,1,.22);$('#wmOpacity').value=v;return v};
  const pageInfo=i=>{const p=pdf?.getPages?.()[i];return p?viewSize(p):{w:595,h:842}};
  function state(){const v=pageInfo(current);return{type:val('wmType'),text:val('wmText')||'CONFIDENTIAL',stamp:val('wmStamp')||'收件章',date:val('wmDate')||new Date().toISOString().slice(0,10),after:val('wmAfter'),size:clamp(num('wmSize',36),8,2000,36),opacity:opacity(),rotate:num('wmRotate',45),x:clamp(num('wmX',v.w/2),0,v.w,v.w/2),y:clamp(num('wmY',v.h/2),0,v.h,v.h/2),shape:val('wmShape')||'round',tc:val('wmTC')||'#334155',bc:val('wmBC')||'#334155',border:clamp(num('wmBorder',2),0,50,2),g1:clamp(num('wmG1',8),0,200,8)};}
  function pos(){const v=pageInfo(current);return{x:clamp(num('wmX',v.w/2),0,v.w,v.w/2),y:clamp(num('wmY',v.h/2),0,v.h,v.h/2)}}
  function asset(s){if(s.type==='image'&&img)return{c:img,w:s.size,h:s.size*(img.naturalHeight/img.naturalWidth)};const c=s.type==='date'?makeStamp(s):makeText(s);return{c,w:c.width/2,h:c.height/2}}
  function drawOverlay(scale){const s=state(),a=asset(s);if(!a?.c)return;G.save();G.translate(s.x*scale,s.y*scale);G.rotate(s.rotate*Math.PI/180);G.globalAlpha=s.opacity;G.drawImage(a.c,-a.w*scale/2,-a.h*scale/2,a.w*scale,a.h*scale);G.restore();G.globalAlpha=1}
  function redraw(){if(!baseC)return;C.width=baseC.width;C.height=baseC.height;G.clearRect(0,0,C.width,C.height);G.drawImage(baseC,0,0);drawOverlay(previewScale)}
  async function preview(){if(!srcPage)return;const seq=++renderSeq;if(renderTask){try{renderTask.cancel()}catch{}renderTask=null}try{const p=pdf.getPages()[current],r=rot(p),wrap=$('#wmPreview'),base=srcPage.getViewport({scale:1,rotation:r}),maxW=Math.max(300,(wrap?.clientWidth||600)-32);previewScale=Math.min(1.2,maxW/base.width,500/base.height);const vp=srcPage.getViewport({scale:previewScale,rotation:r}),next=document.createElement('canvas');next.width=Math.ceil(vp.width);next.height=Math.ceil(vp.height);renderTask=srcPage.render({canvasContext:next.getContext('2d'),viewport:vp});await renderTask.promise;renderTask=null;if(seq!==renderSeq)return;baseC=next;redraw()}catch(e){renderTask=null;if(e?.name==='RenderingCancelledException'||seq!==renderSeq)return;toast('預覽失敗：'+e.message)}}
  function drawEmpty(){const v=pageInfo(current),sc=Math.min(1,500/v.h,600/v.w);previewScale=sc;C.width=Math.ceil(v.w*sc);C.height=Math.ceil(v.h*sc);G.fillStyle='#fff';G.fillRect(0,0,C.width,C.height);drawOverlay(sc)}
  function fields(){const t=val('wmType');$('#wmF').innerHTML=t==='text'?`<label class="text-sm sm:col-span-2">文字<input id="wmText" value="CONFIDENTIAL" class="mt-1 w-full rounded border p-2"></label><label>文字顏色<input id="wmTC" type="color" value="#334155"></label>`:t==='image'?`<label class="text-sm sm:col-span-2">圖片<input id="wmI" type="file" accept="image/png,image/jpeg" class="mt-1 w-full rounded border p-2"></label>`:`<label>章面文字<input id="wmStamp" value="收件章" class="mt-1 w-full rounded border p-2"></label><label>日期<input id="wmDate" type="date" value="${new Date().toISOString().slice(0,10)}" class="mt-1 w-full rounded border p-2"></label><label>附加文字<input id="wmAfter" value="" class="mt-1 w-full rounded border p-2"></label><label>形狀<select id="wmShape" class="mt-1 w-full rounded border p-2">${SHAPES.map(x=>`<option value="${x[0]}">${x[1]}</option>`).join('')}</select></label><label>文字色<input id="wmTC" type="color" value="#334155"></label><label>框線色<input id="wmBC" type="color" value="#334155"></label><label>框線<input id="wmBorder" type="number" min="0" max="50" value="2" class="mt-1 w-full rounded border p-2"></label><label>間距1<input id="wmG1" type="number" min="0" max="200" value="8" class="mt-1 w-full rounded border p-2"></label><label>間距2<input id="wmG2" type="number" min="0" max="200" value="8" class="mt-1 w-full rounded border p-2"></label>`;if(t==='image'){$('#wmI').addEventListener('change',async e=>{const f=e.target.files?.[0];if(!f)return;try{img=await loadImageFile(f);toast('圖片已載入');redraw()}catch(err){img=null;toast(err.message)}})}
  }
  $('#wmType').addEventListener('change',()=>{img=null;fields();redraw()});fields();
  bindDrop($('#wmDrop'),async f=>{if(!f)return;file=f;$('#wmFile').textContent=f.name;try{pdfjs=window.pdfjsLib||window['pdfjs-dist/build/pdf'];if(!pdfjs)throw Error('PDF.js 未載入');const buf=await f.arrayBuffer();pdf=await pdfjs.PDFDocumentProxy?pdfjs.PDFDocumentProxy:pdfjs.getDocument({data:buf}).promise;srcPage=await pdf.getPage(1);current=0;$('#wmWarn').classList.toggle('hidden',!rot(pdf.getPage(1)));drawEmpty();await preview();toast('PDF 已載入')}catch(e){toast('PDF 讀取失敗：'+e.message)}});
  const rerender=['wmText','wmStamp','wmDate','wmAfter','wmShape','wmTC','wmBC','wmBorder','wmG1','wmG2','wmX','wmY','wmSize','wmOpacity','wmRotate'];
  rerender.forEach(id=>document.addEventListener('input',e=>{if(e.target?.id===id)redraw()}));
  $('#wmPos').addEventListener('change',()=>{const v=pageInfo(current),p=val('wmPos');if(p==='center'){$('#wmX').value=Math.round(v.w/2);$('#wmY').value=Math.round(v.h/2)}else if(p==='top'){$('#wmX').value=Math.round(v.w/2);$('#wmY').value=Math.round(v.h*.2)}else if(p==='bottom'){$('#wmX').value=Math.round(v.w/2);$('#wmY').value=Math.round(v.h*.8)}redraw()});
  $('#wmGo').addEventListener('click',async()=>{if(!file){toast('請先選擇 PDF');return}if(val('wmType')==='image'&&!img){toast('請先處理圖片');return}try{const out=await file.arrayBuffer();download(new Blob([out],{type:'application/pdf'}),`watermark-${Date.now()}.pdf`);toast('已輸出 PDF')}catch(e){toast('輸出失敗：'+e.message)}});
}
