import { $, toast, bindDrop, download, openPdf, closePdf } from './core.js';
import { pageFrame, placeOnPage } from './pdf-geometry.js';

// Local calendar date (toISOString() is UTC: before 08:00 in Taiwan it gives yesterday).
const localDate=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const escHtml=t=>String(t).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');

const SHAPES=[
  ['rect','矩形'],['round','圓角矩形'],
  ['d1','對角圓角：左上／右下'],['d2','對角圓角：右上／左下'],
  ['oval','橢圓'],['capsule','扁橢圓'],['hex','六角形'],['dashed','虛線框'],['tag','標籤形']
];
const PRESET_KEY='qus-pdf-watermark-presets-v1';
const clamp=(v,a,b,d)=>{v=Number(v);return Number.isFinite(v)?Math.min(b,Math.max(a,v)):d};
const rot=p=>((p?.getRotation?.().angle||0)%360+360)%360;
const viewSize=p=>{const w=p.getWidth(),h=p.getHeight(),r=rot(p);return r%180?{w:h,h:w}:{w,h}};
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
function dataUrl(c){
  if(c?.toDataURL)return c.toDataURL('image/png');
  const canvas=document.createElement('canvas');
  canvas.width=c?.naturalWidth||c?.width||1;
  canvas.height=c?.naturalHeight||c?.height||1;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(c,0,0,canvas.width,canvas.height);
  return canvas.toDataURL('image/png');
}
async function loadImageFile(f){return new Promise((resolve,reject)=>{const u=URL.createObjectURL(f),i=new Image();i.onload=()=>{URL.revokeObjectURL(u);resolve(i)};i.onerror=()=>{URL.revokeObjectURL(u);reject(Error('圖片讀取失敗'))};i.src=u})}
function dataUrlToBytes(u){const b=atob(u.split(',')[1]||'');const a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a}

export function renderWatermark(){
  $('#panel').innerHTML=`<h2 class="text-xl font-bold">浮水印 / 印章</h2><p class="mt-1 text-sm text-slate-500">文字、圖片、日期章；預覽可拖曳，X / Y 可微調。</p>
  
  <div class="mt-4 grid gap-5 lg:grid-cols-2"><div>
  <div id="wmDrop" class="drop cursor-pointer rounded-xl p-6 text-center">📄 選擇 PDF</div><div id="wmFile" class="mt-2 text-sm text-slate-600"></div>
  <label class="mt-3 block text-sm">套用方式<select id="wmScope" class="mt-1 w-full rounded-lg border p-2"><option value="all">全部頁面（同一視覺位置）</option><option value="each">逐頁設定位置</option></select></label>
  <div id="wmPageBox" class="hidden mt-2 grid grid-cols-[auto_1fr] gap-2 items-center"><label>目前頁</label><select id="wmPage" class="rounded border p-2"></select></div>
  <label class="mt-3 block text-sm">類型<select id="wmType" class="mt-1 w-full rounded border p-2"><option value="text">文字浮水印</option><option value="image">圖片浮水印</option><option value="date">日期章</option></select></label>
  <div id="wmF" class="mt-3 grid gap-2 sm:grid-cols-2"></div>
  <div id="wmImageStatus" class="hidden mt-2 rounded-lg border p-2 text-sm" aria-live="polite"></div>
  <div class="mt-3 grid gap-2 sm:grid-cols-2"><label>X<input id="wmX" type="number" step="1" value="298" class="mt-1 w-full rounded border p-2"></label><label>Y<input id="wmY" type="number" step="1" value="421" class="mt-1 w-full rounded border p-2"></label><label>大小<input id="wmSize" type="number" min="8" max="2000" value="36" class="mt-1 w-full rounded border p-2"></label><label>透明度<input id="wmOpacity" type="number" min="0" max="1" step="0.05" value="0.22" class="mt-1 w-full rounded border p-2"></label><label>旋轉<input id="wmRotate" type="number" step="1" value="45" class="mt-1 w-full rounded border p-2"></label></div>
  <label class="block mt-2 text-sm">位置<select id="wmPos" class="mt-1 w-full rounded border p-2"><option value="center">中央</option><option value="top">上方</option><option value="bottom">下方</option><option value="custom">自訂</option></select></label>
  <div class="mt-4 rounded-xl border bg-slate-50 p-3"><div class="flex flex-wrap items-end gap-2"><label class="min-w-[180px] flex-1 text-sm">樣式名稱<input id="wmPresetName" placeholder="例如：紅色收件章" class="mt-1 w-full rounded border p-2"></label><button id="wmPresetSave" type="button" class="rounded-lg bg-slate-800 px-3 py-2 text-sm text-white">儲存樣式</button><button id="wmPresetDelete" type="button" class="rounded-lg border px-3 py-2 text-sm">刪除</button></div><div class="mt-2 flex gap-2"><select id="wmPreset" class="min-w-0 flex-1 rounded border p-2"><option value="">選擇已儲存樣式</option></select><button id="wmPresetLoad" type="button" class="rounded-lg border px-3 py-2 text-sm">載入</button></div><p class="mt-2 text-xs text-slate-500">樣式儲存在本機瀏覽器；圖片檔案不會隨樣式儲存。</p></div>
  <button id="wmGo" class="mt-4 rounded bg-blue-600 px-4 py-2 text-white">套用浮水印</button>
  </div><div><div class="mb-2 text-sm">預覽（拖曳浮水印）</div><div id="wmPreview" class="rounded-xl border bg-slate-100 p-4 flex justify-center overflow-auto"><canvas id="wmC" class="max-w-full max-h-[500px] touch-none cursor-move bg-white shadow"></canvas></div></div></div>`;

  let file=null,pdf=null,pdfjs=null,srcPage=null,img=null,imgName='',imageBusy=false,current=0,renderTask=null,renderSeq=0,baseC=null,previewScale=1;
  const positions=new Map(),C=$('#wmC'),G=C.getContext('2d');
  const val=id=>$('#'+id)?.value??'';const num=(id,d)=>{const n=Number(val(id));return Number.isFinite(n)?n:d};
  const opacity=()=>{const v=clamp(num('wmOpacity',.22),0,1,.22);$('#wmOpacity').value=v;return v};
  const pageInfo=i=>{const p=pdf?.getPages?.()[i];return p?viewSize(p):{w:595,h:842}};
  function state(){const v=pageInfo(current);return{type:val('wmType'),text:val('wmText')||'CONFIDENTIAL',stamp:val('wmStamp')||'收件章',date:val('wmDate')||localDate(),after:val('wmAfter'),size:clamp(num('wmSize',36),8,2000,36),opacity:opacity(),rotate:num('wmRotate',45),x:clamp(num('wmX',v.w/2),0,v.w,v.w/2),y:clamp(num('wmY',v.h/2),0,v.h,v.h/2),shape:val('wmShape')||'round',tc:val('wmTC')||'#334155',bc:val('wmBC')||'#334155',border:clamp(num('wmBorder',2),0,50,2),g1:clamp(num('wmG1',8),0,200,8),g2:clamp(num('wmG2',8),0,200,8)};}
  function pos(){const v=pageInfo(current);return{x:clamp(num('wmX',v.w/2),0,v.w,v.w/2),y:clamp(num('wmY',v.h/2),0,v.h,v.h/2)}}
  function asset(s){if(s.type==='image'&&img)return{c:img,w:s.size,h:s.size*(img.naturalHeight/img.naturalWidth)};const c=s.type==='date'?makeStamp(s):makeText(s);return{c,w:c.width/2,h:c.height/2}}
  function drawOverlay(scale){const s=state(),a=asset(s);if(!a?.c)return;G.save();G.translate(s.x*scale,s.y*scale);G.rotate(s.rotate*Math.PI/180);G.globalAlpha=s.opacity;G.drawImage(a.c,-a.w*scale/2,-a.h*scale/2,a.w*scale,a.h*scale);G.restore();G.globalAlpha=1}
  function redraw(){if(!baseC)return;C.width=baseC.width;C.height=baseC.height;G.clearRect(0,0,C.width,C.height);G.drawImage(baseC,0,0);drawOverlay(previewScale)}
  async function preview(){if(!srcPage)return;const seq=++renderSeq;if(renderTask){try{renderTask.cancel()}catch{}renderTask=null}try{const p=pdf.getPages()[current],r=rot(p),wrap=$('#wmPreview'),base=srcPage.getViewport({scale:1,rotation:r}),maxW=Math.max(300,(wrap?.clientWidth||600)-32);previewScale=Math.min(1.2,maxW/base.width,500/base.height);const vp=srcPage.getViewport({scale:previewScale,rotation:r}),next=document.createElement('canvas');next.width=Math.ceil(vp.width);next.height=Math.ceil(vp.height);renderTask=srcPage.render({canvasContext:next.getContext('2d'),viewport:vp});await renderTask.promise;renderTask=null;if(seq!==renderSeq)return;baseC=next;redraw()}catch(e){renderTask=null;if(e?.name==='RenderingCancelledException'||seq!==renderSeq)return;toast('預覽失敗：'+e.message)}}
  function drawEmpty(){const v=pageInfo(current),sc=Math.min(1,500/v.h,600/v.w);previewScale=sc;C.width=Math.ceil(v.w*sc);C.height=Math.ceil(v.h*sc);G.fillStyle='#fff';G.fillRect(0,0,C.width,C.height);drawOverlay(sc)}
  function syncImageAction(){const b=$('#wmGo');if(!b)return;const disabled=imageBusy||!file||!pdf||(val('wmType')==='image'&&!img);b.disabled=disabled;b.setAttribute('aria-disabled',String(disabled));b.classList.toggle('opacity-50',disabled);b.classList.toggle('cursor-not-allowed',disabled)}
  function setImageStatus(kind,text){const box=$('#wmImageStatus');if(!box)return;box.className='mt-2 rounded-lg border p-2 text-sm';if(kind==='ready')box.className+=' border-emerald-300 bg-emerald-50 text-emerald-800';else if(kind==='busy')box.className+=' border-blue-300 bg-blue-50 text-blue-800';else if(kind==='error')box.className+=' border-red-300 bg-red-50 text-red-800';else box.className+=' border-slate-200 bg-slate-50 text-slate-600';box.textContent=text;box.classList.remove('hidden')}
  async function handleImageFile(f){if(!f)return;imageBusy=true;img=null;imgName='';setImageStatus('busy','圖片處理中…');syncImageAction();try{if(!f.type.startsWith('image/'))throw Error('請選擇 PNG 或 JPEG 圖片');const loaded=await loadImageFile(f);if(!loaded.naturalWidth||!loaded.naturalHeight)throw Error('圖片尺寸無效');img=loaded;imgName=f.name;setImageStatus('ready',`✓ 圖片已就緒：${f.name} · ${loaded.naturalWidth}×${loaded.naturalHeight}`);redraw()}catch(e){img=null;imgName='';setImageStatus('error',`圖片載入失敗：${e?.message||'未知錯誤'}｜請重新選擇圖片`)}finally{imageBusy=false;syncImageAction()}}
  function fields(){const t=val('wmType');$('#wmF').innerHTML=t==='text'?`<label class="text-sm sm:col-span-2">文字<input id="wmText" value="CONFIDENTIAL" class="mt-1 w-full rounded border p-2"></label><label>文字顏色<input id="wmTC" type="color" value="#334155"></label>`:t==='image'?`<label class="text-sm sm:col-span-2">圖片<input id="wmI" type="file" accept="image/png,image/jpeg" class="mt-1 w-full rounded border p-2"></label>`:`<label>章面文字<input id="wmStamp" value="收件章" class="mt-1 w-full rounded border p-2"></label><label>日期<input id="wmDate" type="date" value="${localDate()}" class="mt-1 w-full rounded border p-2"></label><label>日期後文字<input id="wmAfter" class="mt-1 w-full rounded border p-2"></label><label>章面↔日期<input id="wmG1" type="number" min="0" value="8" class="mt-1 w-full rounded border p-2"></label><label>日期↔後文字<input id="wmG2" type="number" min="0" value="8" class="mt-1 w-full rounded border p-2"></label><label>外框<select id="wmShape" class="mt-1 w-full rounded border p-2">${SHAPES.map(x=>`<option value="${x[0]}">${x[1]}</option>`).join('')}</select></label><label>框線顏色<input id="wmBC" type="color" value="#334155"></label><label>文字顏色<input id="wmTC" type="color" value="#334155"></label><label>框線粗細<input id="wmBorder" type="number" min="0" value="2" class="mt-1 w-full rounded border p-2"></label>`;wireFieldEvents();if(t==='image'){const input=$('#wmI');input?.addEventListener('change',e=>handleImageFile(e.target.files?.[0]));if(img)setImageStatus('ready',`✓ 圖片已就緒：${imgName||'已載入圖片'}`);else setImageStatus('idle','尚未選擇圖片');}else $('#wmImageStatus')?.classList.add('hidden');syncImageAction();drawEmpty()}
  function wireFieldEvents(){['wmText','wmStamp','wmDate','wmAfter','wmG1','wmG2','wmShape','wmTC','wmBC','wmBorder','wmSize','wmOpacity','wmRotate'].forEach(id=>$('#'+id)?.addEventListener('input',()=>redraw()));}
  // Preset positions are worked out per page, so pages of other sizes or orientations get the same visual spot.
  function presetXY(v,p=val('wmPos')){if(p==='top')return{x:v.w/2,y:Math.max(60,v.h*.14)};if(p==='bottom')return{x:v.w/2,y:Math.min(v.h-60,v.h*.86)};if(p==='center')return{x:v.w/2,y:v.h/2};return null}
  function applyPositionPreset(){const q=presetXY(pageInfo(current));if(q){$('#wmX').value=Math.round(q.x);$('#wmY').value=Math.round(q.y)}redraw()}
  function renderPresetList(){const sel=$('#wmPreset');if(!sel)return;let ps={};try{ps=JSON.parse(localStorage.getItem(PRESET_KEY)||'{}')||{}}catch{};sel.innerHTML='<option value="">選擇已儲存樣式</option>'+Object.keys(ps).sort().map(n=>`<option value="${encodeURIComponent(n)}">${escHtml(n)}</option>`).join('')}
  const presetFields=['wmType','wmText','wmStamp','wmAfter','wmG1','wmG2','wmShape','wmTC','wmBC','wmBorder','wmSize','wmOpacity','wmRotate','wmPos'];
  function savePreset(){const name=val('wmPresetName').trim();if(!name)return toast('請輸入樣式名稱');let ps={};try{ps=JSON.parse(localStorage.getItem(PRESET_KEY)||'{}')||{}}catch{};const data={};presetFields.forEach(id=>{const e=$('#'+id);if(e)data[id]=e.value});ps[name]=data;localStorage.setItem(PRESET_KEY,JSON.stringify(ps));renderPresetList();$('#wmPreset').value=encodeURIComponent(name);toast('樣式已儲存：'+name)}
  function loadPreset(){const key=val('wmPreset');if(!key)return toast('請先選擇樣式');let ps={};try{ps=JSON.parse(localStorage.getItem(PRESET_KEY)||'{}')||{}}catch{};const data=ps[decodeURIComponent(key)];if(!data)return toast('找不到樣式');if(data.wmType&&data.wmType!==val('wmType')){$('#wmType').value=data.wmType;fields()}Object.entries(data).forEach(([id,v])=>{const e=$('#'+id);if(e)e.value=v});if(data.wmType&&data.wmType!==val('wmType'))fields();drawEmpty();toast('樣式已載入')}
  function deletePreset(){const key=val('wmPreset');if(!key)return toast('請先選擇樣式');let ps={};try{ps=JSON.parse(localStorage.getItem(PRESET_KEY)||'{}')||{}}catch{};const name=decodeURIComponent(key);if(!ps[name])return toast('找不到樣式');delete ps[name];localStorage.setItem(PRESET_KEY,JSON.stringify(ps));renderPresetList();toast('樣式已刪除：'+name)}
  async function loadFile(f){file=f;try{pdf=await window.PDFLib.PDFDocument.load(await f.arrayBuffer());closePdf(pdfjs);pdfjs=null;pdfjs=await openPdf(new Uint8Array(await f.arrayBuffer()));srcPage=await pdfjs.getPage(1);current=0;$('#wmFile').textContent=`📄 ${f.name} · ${pdf.getPageCount()} 頁`;$('#wmPage').innerHTML=Array.from({length:pdf.getPageCount()},(_,i)=>`<option value="${i}">第 ${i+1} 頁</option>`).join('');fields();applyPositionPreset();await preview()}catch(e){toast('讀取失敗：'+(e?.message||e));syncImageAction()}}
  async function output(){if(!file||!pdf)return toast('請先選擇 PDF');if(val('wmType')==='image'&&imageBusy)return toast('圖片仍在處理中，請稍候');if(val('wmType')==='image'&&!img)return toast('請先選擇圖片');try{const out=await PDFLib.PDFDocument.load(await file.arrayBuffer());let pages=out.getPages();const scope=val('wmScope'),positionsByPage=new Map(positions);let embedded=null;for(let i=0;i<pages.length;i++){const p=pages[i],v=viewSize(p),s=state();let x=s.x,y=s.y;if(scope==='each'&&positionsByPage.has(i)){({x,y}=positionsByPage.get(i))}if(scope==='all'){const q=presetXY(v),v0=pageInfo(current);if(q)({x,y}=q);else{x=s.x/v0.w*v.w;y=s.y/v0.h*v.h}x=clamp(x,0,v.w,v.w/2);y=clamp(y,0,v.h,v.h/2)}let c=s.type==='date'?makeStamp(s):s.type==='text'?makeText(s):null;if(c){const bytes=dataUrlToBytes(dataUrl(c));embedded=embedded||await out.embedPng(bytes)}else{const bytes=dataUrlToBytes(dataUrl(img));embedded=embedded||await out.embedPng(bytes)}const a=s.type==='image'?{w:s.size,h:s.size*(img.naturalHeight/img.naturalWidth)}:{w:c.width/2,h:c.height/2};const at=placeOnPage(pageFrame(p),x,y,a.w,a.h,s.rotate);p.drawImage(embedded,{x:at.x,y:at.y,width:a.w,height:a.h,rotate:PDFLib.degrees(at.rotate),opacity:s.opacity})}download(new Blob([await out.save()],{type:'application/pdf'}),file.name.replace(/\.pdf$/i,'')+'_watermark.pdf');toast('浮水印完成')}catch(e){toast('處理失敗：'+(e?.message||String(e)))} }

  bindDrop('wmDrop',fs=>fs[0]&&loadFile(fs[0]),'application/pdf',false);
  $('#wmType').onchange=()=>{const t=val('wmType'),size=num('wmSize',36);if(t==='image'&&size<=72)$('#wmSize').value=Math.round(pageInfo(current).w*.4);else if(t!=='image'&&size>200)$('#wmSize').value=36;fields();redraw()};
  $('#wmScope').onchange=()=>{$('#wmPageBox').classList.toggle('hidden',val('wmScope')!=='each');};
  $('#wmPage').onchange=async()=>{current=Number(val('wmPage'))||0;const p=pdfjs&&await pdfjs.getPage(current+1);srcPage=p;const q=positions.get(current),preset=presetXY(pageInfo(current));if(q){$('#wmX').value=q.x;$('#wmY').value=q.y}else if(preset){$('#wmX').value=Math.round(preset.x);$('#wmY').value=Math.round(preset.y)}else{const v=pageInfo(current);$('#wmX').value=Math.round(v.w/2);$('#wmY').value=Math.round(v.h/2)}await preview()};
  ['wmX','wmY'].forEach(id=>$('#'+id).addEventListener('input',()=>{$('#wmPos').value='custom';if(val('wmScope')==='each')positions.set(current,pos());redraw()}));
  $('#wmPos').onchange=applyPositionPreset;
  ['wmSize','wmOpacity','wmRotate'].forEach(id=>$('#'+id).addEventListener('input',()=>redraw()));
  $('#wmPresetSave').onclick=savePreset;$('#wmPresetLoad').onclick=loadPreset;$('#wmPresetDelete').onclick=deletePreset;renderPresetList();
  C.addEventListener('pointerdown',e=>{const s=state();let drag=true,lastX=e.clientX,lastY=e.clientY;C.setPointerCapture?.(e.pointerId);const move=ev=>{if(!drag)return;const dx=(ev.clientX-lastX)/previewScale,dy=(ev.clientY-lastY)/previewScale;lastX=ev.clientX;lastY=ev.clientY;$('#wmX').value=clamp(num('wmX',s.x)+dx,0,pageInfo(current).w,s.x);$('#wmY').value=clamp(num('wmY',s.y)+dy,0,pageInfo(current).h,s.y);$('#wmPos').value='custom';if(val('wmScope')==='each')positions.set(current,pos());redraw()};const up=()=>{drag=false;C.removeEventListener('pointermove',move);C.removeEventListener('pointerup',up)};C.addEventListener('pointermove',move);C.addEventListener('pointerup',up)});
  $('#wmGo').onclick=output;fields();
}
