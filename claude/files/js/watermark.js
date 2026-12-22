import { $, toast, pick, download } from './core.js';

const SHAPES=[
  ['rect','矩形'],['round','圓角矩形'],
  ['d1','對角圓角：左上／右下'],['d2','對角圓角：右上／左下'],
  ['oval','橢圓'],['capsule','扁橢圓'],['hex','六角形'],['dashed','虛線框'],['tag','標籤形']
];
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
    g.moveTo(l+r,t);g.lineTo(l+w,t);g.lineTo(l+w,t+h-r);
    g.quadraticCurveTo(l+w,t+h,l+w-r,t+h);g.lineTo(l,t+h);g.lineTo(l,t+r);
    g.quadraticCurveTo(l,t,l+r,t);g.closePath();
  }else if(s==='d2'){
    g.moveTo(l,t);g.lineTo(l+w-r,t);g.quadraticCurveTo(l+w,t,l+w,t+r);
    g.lineTo(l+w,t+h);g.lineTo(l+r,t+h);g.quadraticCurveTo(l,t+h,l,t+h-r);
    g.lineTo(l,t);g.closePath();
  }else if(s==='oval')g.ellipse(cx,cy,w/2,h/2,0,0,Math.PI*2);
  else if(s==='hex'){
    g.moveTo(l+w*.2,t);g.lineTo(l+w*.8,t);g.lineTo(l+w,cy);g.lineTo(l+w*.8,t+h);
    g.lineTo(l+w*.2,t+h);g.lineTo(l,cy);g.closePath();
  }else if(s==='tag'){
    g.moveTo(l+r,t);g.lineTo(l+w,t);g.lineTo(l+w,t+h);g.lineTo(l+r,t+h);g.lineTo(l,cy);g.closePath();
  }else g.rect(l,t,w,h);
}
function canvasData(c){return c.toDataURL('image/png')}
function imageData(img){
  const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
  c.getContext('2d').drawImage(img,0,0);return canvasData(c);
}
function makeText(s){
  const d=2,c=document.createElement('canvas'),g=c.getContext('2d'),f=Math.max(8,s.size)*d;
  g.font=`${f}px sans-serif`;const w=Math.ceil(g.measureText(s.text).width)+64*d;
  c.width=w;c.height=Math.ceil(f*1.7);g.font=`${f}px sans-serif`;g.fillStyle=s.tc;
  g.textAlign='center';g.textBaseline='middle';g.fillText(s.text,w/2,c.height/2);return c;
}
function makeStamp(s){
  const d=2,c=document.createElement('canvas'),g=c.getContext('2d');
  const f=Math.max(10,s.size*.42)*d,n=Math.max(8,s.size*.30)*d,a=s.after?Math.max(8,s.size*.28)*d:0,p=44*d;
  g.font=`bold ${f}px sans-serif`;const w1=g.measureText(s.stamp).width;
  g.font=`${n}px sans-serif`;const w2=g.measureText(s.date).width;
  g.font=`${a}px sans-serif`;const w3=s.after?g.measureText(s.after).width:0;
  const gap1=Math.max(0,Number(s.g1)||0)*d,gap2=Math.max(0,Number(s.g2)||0)*d;
  const rows=s.after?a+gap2:0;
  const w=Math.ceil(Math.max(w1,w2,w3)+p*2),h=Math.ceil(f+n+rows+gap1+p*2);
  c.width=Math.max(1,w);c.height=Math.max(1,h);
  const x=c.getContext('2d'),cx=w/2;x.lineWidth=Math.max(2,s.border*d);x.strokeStyle=s.bc;
  drawShape(x,cx,h/2,w-p,h-p,s.shape);if(s.shape==='dashed')x.setLineDash([8*d,5*d]);x.stroke();x.setLineDash([]);
  x.fillStyle=s.tc;x.textAlign='center';x.textBaseline='middle';let y=p+f/2;
  x.font=`bold ${f}px sans-serif`;x.fillText(s.stamp,cx,y);y+=f/2+gap1+n/2;
  x.font=`${n}px sans-serif`;x.fillText(s.date,cx,y);
  if(s.after){y+=n/2+gap2+a/2;x.font=`${a}px sans-serif`;x.fillText(s.after,cx,y)}
  return c;
}

export function renderWatermark(){
  $('#panel').innerHTML=`
  <h2 class="text-xl font-bold">浮水印 / 印章</h2>
  <p class="mt-1 text-sm text-slate-500">文字、圖片、日期章；預覽可拖曳，X / Y 可微調。</p>
  <div id="wmWarn" class="hidden mt-3 rounded-xl border-2 border-amber-400 bg-amber-50 p-3 text-sm text-amber-900">⚠️ 此 PDF 含 Rotate 轉向資訊。浮水印位置以畫面方向設定；若要將頁面座標固定化，請先使用「整理 / 合併」處理。</div>
  <div class="mt-4 grid gap-5 lg:grid-cols-2"><div>
  <div id="wmDrop" class="drop cursor-pointer rounded-xl p-6 text-center">📄 選擇 PDF</div><div id="wmFile" class="mt-2 text-sm text-slate-600"></div>
  <label class="mt-3 block text-sm">套用方式<select id="wmScope" class="mt-1 w-full rounded-lg border p-2"><option value="all">全部頁面（同一視覺位置）</option><option value="each">逐頁設定位置</option></select></label>
  <div id="wmPageBox" class="hidden mt-2 grid grid-cols-[auto_1fr] gap-2 items-center"><label>目前頁</label><select id="wmPage" class="rounded border p-2"></select></div>
  <label class="mt-3 block text-sm">類型<select id="wmType" class="mt-1 w-full rounded border p-2"><option value="text">文字浮水印</option><option value="image">圖片浮水印</option><option value="date">日期章</option></select></label>
  <div id="wmF" class="mt-3 grid gap-2 sm:grid-cols-2"></div>
  <div class="mt-3 grid gap-2 sm:grid-cols-2">
  <label>X<input id="wmX" type="number" step="1" value="298" class="mt-1 w-full rounded border p-2"></label>
  <label>Y<input id="wmY" type="number" step="1" value="421" class="mt-1 w-full rounded border p-2"></label>
  <label>大小<input id="wmSize" type="number" min="8" max="2000" value="36" class="mt-1 w-full rounded border p-2"></label>
  <label>透明度<input id="wmOpacity" type="number" min="0" max="1" step="0.05" value="0.22" class="mt-1 w-full rounded border p-2"></label>
  <label>旋轉<input id="wmRotate" type="number" step="1" value="45" class="mt-1 w-full rounded border p-2"></label></div>
  <label class="block mt-2 text-sm">位置<select id="wmPos" class="mt-1 w-full rounded border p-2"><option value="center">中央</option><option value="top">上方</option><option value="bottom">下方</option><option value="custom">自訂</option></select></label>
  <button id="wmGo" class="mt-4 rounded bg-blue-600 px-4 py-2 text-white">套用浮水印</button>
  </div><div><div class="mb-2 text-sm">預覽（拖曳浮水印）</div>
  <div id="wmPreview" class="rounded-xl border bg-slate-100 p-4 flex justify-center overflow-auto"><canvas id="wmC" class="max-w-full max-h-[500px] touch-none cursor-move bg-white shadow"></canvas>
  </div></div></div>`;

  let file=null,pdf=null,pdfjs=null,srcPage=null,img=null,imgUrl=null,current=0;
  let renderTask=null,renderSeq=0,baseC=null,previewScale=1;
  const positions=new Map(),C=$('#wmC'),G=C.getContext('2d');
  const val=id=>$('#'+id)?.value??'';
  const num=(id,d)=>{const n=Number(val(id));return Number.isFinite(n)?n:d};
  const opacity=()=>{const v=clamp(num('wmOpacity',.22),0,1,.22);$('#wmOpacity').value=v;return v};
  const pageInfo=i=>{const p=pdf?.getPages?.()[i];return p?viewSize(p):{w:595,h:842}};
  function state(){
    const v=pageInfo(current);
    return{type:val('wmType'),text:val('wmText')||'CONFIDENTIAL',stamp:val('wmStamp')||'收件章',date:val('wmDate')||new Date().toISOString().slice(0,10),after:val('wmAfter'),size:clamp(num('wmSize',36),8,2000,36),opacity:opacity(),rotate:num('wmRotate',45),x:clamp(num('wmX',v.w/2),0,v.w,v.w/2),y:clamp(num('wmY',v.h/2),0,v.h,v.h/2),shape:val('wmShape')||'round',tc:val('wmTC')||'#334155',bc:val('wmBC')||'#334155',border:clamp(num('wmBorder',2),0,50,2),g1:clamp(num('wmG1',8),0,200,8),g2:clamp(num('wmG2',8),0,200,8)};
  }
  function position(){const v=pageInfo(current);return{x:clamp(num('wmX',v.w/2),0,v.w,v.w/2),y:clamp(num('wmY',v.h/2),0,v.h,v.h/2)}}
  function overlayAsset(s){
    if(s.type==='image'&&img)return{c:img,w:s.size,h:s.size*(img.naturalHeight/img.naturalWidth)};
    const c=s.type==='date'?makeStamp(s):makeText(s);return{c,w:c.width/2,h:c.height/2};
  }
  function drawOverlay(scale){
    const s=state(),a=overlayAsset(s);if(!a?.c)return;
    G.save();G.translate(s.x*scale,s.y*scale);G.rotate(s.rotate*Math.PI/180);G.globalAlpha=s.opacity;
    G.drawImage(a.c,-a.w*scale/2,-a.h*scale/2,a.w*scale,a.h*scale);G.restore();G.globalAlpha=1;
  }
  function redrawFromBase(){
    if(!baseC)return;
    C.width=baseC.width;C.height=baseC.height;G.clearRect(0,0,C.width,C.height);G.drawImage(baseC,0,0);drawOverlay(previewScale);
  }
  async function preview(){
    if(!srcPage)return;
    const seq=++renderSeq;
    if(renderTask){try{renderTask.cancel()}catch{}renderTask=null}
    try{
      const wrap=$('#wmPreview'),p=pdf?.getPages?.()[current],r=p?rot(p):0;
      const base=srcPage.getViewport({scale:1,rotation:r});
      const maxW=Math.max(300,(wrap?.clientWidth||600)-32);
      previewScale=Math.min(1.2,maxW/base.width,500/base.height);
      const vp=srcPage.getViewport({scale:previewScale,rotation:r});
      const nextBase=document.createElement('canvas');nextBase.width=Math.ceil(vp.width);nextBase.height=Math.ceil(vp.height);
      const ctx=nextBase.getContext('2d');
      renderTask=srcPage.render({canvasContext:ctx,viewport:vp});
      await renderTask.promise;renderTask=null;
      if(seq!==renderSeq)return;
      baseC=nextBase;redrawFromBase();
    }catch(e){
      renderTask=null;if(e?.name==='RenderingCancelledException'||seq!==renderSeq)return;
      toast('預覽失敗：'+e.message);
    }
  }
  function draw(){
    if(srcPage){redrawFromBase();return;}
    const v=pageInfo(current),sc=Math.min(1,500/v.h,600/v.w);previewScale=sc;C.width=Math.ceil(v.w*sc);C.height=Math.ceil(v.h*sc);G.fillStyle='#fff';G.fillRect(0,0,C.width,C.height);drawOverlay(sc);
  }
  function fields(){
    const t=val('wmType');
    $('#wmF').innerHTML=t==='text'?`<label class="text-sm sm:col-span-2">文字<input id="wmText" value="CONFIDENTIAL" class="mt-1 w-full rounded border p-2"></label><label>文字顏色<input id="wmTC" type="color" value="#334155"></label>`:t==='image'?`<label class="text-sm sm:col-span-2">圖片<input id="wmI" type="file" accept="image/png,image/jpeg" class="mt-1 w-full rounded border p-2"></label>`:`<label>章面文字<input id="wmStamp" value="收件章" class="mt-1 w-full rounded border p-2"></label><label>日期<input id="wmDate" type="date" value="${new Date().toISOString().slice(0,10)}" class="mt-1 w-full rounded border p-2"></label><label>日期後文字<input id="wmAfter" class="mt-1 w-full rounded border p-2"></label><label>章面↔日期<input id="wmG1" type="number" min="0" value="8" class="mt-1 w-full rounded border p-2"></label><label>日期↔後文字<input id="wmG2" type="number" min="0" value="8" class="mt-1 w-full rounded border p-2"></label><label>外框<select id="wmShape" class="mt-1 w-full rounded border p-2">${SHAPES.map(x=>`<option value="${x[0]}">${x[1]}</option>`).join('')}</select></label><label>框線顏色<input id="wmBC" type="color" value="#334155"></label><label>文字顏色<input id="wmTC" type="color" value="#334155"></label><label>框線粗細<input id="wmBorder" type="number" min="0" value="2" class="mt-1 w-full rounded border p-2"></label>`;
    ['wmText','wmStamp','wmDate','wmAfter','wmG1','wmG2','wmShape','wmTC','wmBC','wmBorder'].forEach(id=>$('#'+id)?.addEventListener('input',draw));
    if(t==='image')$('#wmI').addEventListener('change',e=>{const f=e.target.files?.[0];if(!f)return;if(imgUrl)URL.revokeObjectURL(imgUrl);imgUrl=URL.createObjectURL(f);img=new Image();img.onload=draw;img.onerror=()=>toast('圖片載入失敗');img.src=imgUrl});
    draw();
  }
  async function load(f){
    file=f;try{const bytes=await f.arrayBuffer();pdfjs=await window.pdfjsLib.getDocument({isEvalSupported:false,data:bytes.slice(0)}).promise;pdf=await PDFLib.PDFDocument.load(bytes);current=0;srcPage=await pdfjs.getPage(1);
      $('#wmFile').textContent=`📄 ${f.name} · ${pdf.getPageCount()} 頁`;const has=pdf.getPages().some(p=>rot(p)!==0);$('#wmWarn').classList.toggle('hidden',!has);
      $('#wmX').value=pageInfo(0).w/2;$('#wmY').value=pageInfo(0).h/2;populate();await preview();
    }catch(e){toast('讀取失敗：'+e.message)}
  }
  function populate(){const sel=$('#wmPage');if(!sel||!pdf)return;sel.innerHTML=pdf.getPages().map((p,i)=>`<option value="${i}">第 ${i+1} 頁${rot(p)?` · Rotate ${rot(p)}°`:''}</option>`).join('');sel.value=current}
  $('#wmDrop').onclick=()=>pick(false,'application/pdf',fs=>{if(fs[0])load(fs[0])});
  $('#wmType').onchange=()=>{if(imgUrl)URL.revokeObjectURL(imgUrl);img=null;imgUrl=null;fields()};
  $('#wmScope').onchange=()=>{$('#wmPageBox').classList.toggle('hidden',val('wmScope')!=='each');draw()};
  $('#wmPage').onchange=async()=>{positions.set(current,position());current=Number(val('wmPage'));const p=pageInfo(current),z=positions.get(current)||{x:p.w/2,y:p.h/2};$('#wmX').value=z.x;$('#wmY').value=z.y;srcPage=pdfjs?await pdfjs.getPage(current+1):null;await preview()};
  ['wmX','wmY','wmSize','wmOpacity','wmRotate'].forEach(id=>$('#'+id).addEventListener('input',()=>{if(id==='wmOpacity')opacity();if(id==='wmSize')$('#wmSize').value=clamp(num('wmSize',36),8,2000,36);draw()}));
  $('#wmPos').onchange=()=>{if(!pdf)return;const v=pageInfo(current);if(val('wmPos')==='center'){$('#wmX').value=v.w/2;$('#wmY').value=v.h/2}else if(val('wmPos')==='top'){$('#wmX').value=v.w/2;$('#wmY').value=80}else if(val('wmPos')==='bottom'){$('#wmX').value=v.w/2;$('#wmY').value=v.h-80}draw()};
  C.addEventListener('pointerdown',e=>{if(!pdf)return;C.setPointerCapture(e.pointerId);C._last={x:e.clientX,y:e.clientY};C._drag=true});
  C.addEventListener('pointermove',e=>{if(!C._drag)return;const v=pageInfo(current),dx=(e.clientX-C._last.x)*v.w/C.clientWidth,dy=(e.clientY-C._last.y)*v.h/C.clientHeight;C._last={x:e.clientX,y:e.clientY};$('#wmX').value=clamp(num('wmX',v.w/2)+dx,0,v.w,v.w/2);$('#wmY').value=clamp(num('wmY',v.h/2)+dy,0,v.h,v.h/2);$('#wmPos').value='custom';draw()});
  C.addEventListener('pointerup',()=>C._drag=false);C.addEventListener('pointercancel',()=>C._drag=false);
  $('#wmGo').onclick=async()=>{
    if(!file||!pdf)return toast('請先選擇 PDF');
    try{
      positions.set(current,position());const s0=state(),out=await PDFLib.PDFDocument.load(await file.arrayBuffer());let embedded=null;
      if(s0.type==='image'){if(!img)throw Error('請先選擇圖片');embedded=await out.embedPng(imageData(img))}
      const sourceW=pageInfo(current).w,sourceH=pageInfo(current).h;
      for(let i=0;i<out.getPages().length;i++){
        const p=out.getPages()[i],v=viewSize(p),z=val('wmScope')==='each'?(positions.get(i)||{x:v.w/2,y:v.h/2}):{x:(s0.x/sourceW)*v.w,y:(s0.y/sourceH)*v.h};
        const point=visualToPdf(z.x,z.y,p),c=s0.type==='image'?embedded:await out.embedPng(canvasData(s0.type==='date'?makeStamp(s0):makeText(s0)));
        const iw=s0.type==='image'?s0.size:c.width/2,ih=s0.type==='image'?s0.size*(img.naturalHeight/img.naturalWidth):c.height/2;
        const pdfAngle=rot(p)-s0.rotate,b=centeredBox(point.x,point.y,iw,ih,pdfAngle);
        p.drawImage(c,{x:b.x,y:b.y,width:iw,height:ih,rotate:PDFLib.degrees(pdfAngle),opacity:s0.opacity});
      }
      download(new Blob([await out.save()],{type:'application/pdf'}),file.name.replace(/\.pdf$/i,'')+'_watermark.pdf');toast('浮水印完成');
    }catch(e){console.error(e);toast('處理失敗：'+(e?.message||String(e)||'未知錯誤'))}
  };
  fields();
}
