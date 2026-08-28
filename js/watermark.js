import {$,toast,pick,download} from './core.js';

const SH=[
  ['rect','矩形'],['round','圓角矩形'],
  ['d1','對角圓角：左上／右下'],['d2','對角圓角：右上／左下'],
  ['oval','橢圓'],['capsule','扁橢圓'],['diamond','菱形'],['hex','六角形'],
  ['circle','圓形'],['dashed','虛線框'],['tag','標籤形']
];

function clamp(v,min,max,def){v=Number(v);return Number.isFinite(v)?Math.min(max,Math.max(min,v)):def}
function angle(p){return ((p?.getRotation?.().angle||0)%360+360)%360}
function pageView(p){const w=p?.getWidth?.()||595,h=p?.getHeight?.()||842,r=angle(p);return r%180?{w:h,h:w}:{w,h}}

// Visual coordinates use the same top-left origin as the preview canvas.
// Conversion is done only at PDF output time, so drag direction and preview stay intuitive.
function visualToPdf(vx,vy,p){
  const w=p.getWidth(),h=p.getHeight(),r=angle(p);
  if(r===90)return{x:w-vy,y:vx};
  if(r===180)return{x:w-vx,y:vy};
  if(r===270)return{x:vy,y:h-vx};
  return{x:vx,y:h-vy};
}

function shapePath(g,x,y,w,h,s){
  const a=x-w/2,b=y-h/2,r=Math.min(w,h)*.16;
  g.beginPath();
  if(s==='rect'||s==='dashed')g.rect(a,b,w,h);
  else if(s==='round'||s==='capsule')g.roundRect(a,b,w,h,s==='capsule'?Math.min(w,h)/2:r);
  else if(s==='d1'){
    const q=r;
    g.moveTo(a+q,b);g.lineTo(x+w/2,b);g.lineTo(x+w/2,y+h/2-q);
    g.quadraticCurveTo(x+w/2,y+h/2,x+w/2-q,y+h/2);
    g.lineTo(a,y+h/2);g.lineTo(a,b+q);g.quadraticCurveTo(a,b,a+q,b);
  } else if(s==='d2'){
    const q=r;
    g.moveTo(a,b);g.lineTo(x+w/2-q,b);g.quadraticCurveTo(x+w/2,b,x+w/2,b+q);
    g.lineTo(x+w/2,y+h/2);g.lineTo(a+q,y+h/2);g.quadraticCurveTo(a,y+h/2,a,y+h/2-q);g.lineTo(a,b+q);
  } else if(s==='oval')g.ellipse(x,y,w/2,h/2,0,0,Math.PI*2);
  else if(s==='diamond'){g.moveTo(x,b);g.lineTo(x+w/2,y);g.lineTo(x,y+h/2);g.lineTo(a,y);g.closePath()}
  else if(s==='hex'){g.moveTo(x-w*.34,b);g.lineTo(x+w*.34,b);g.lineTo(x+w/2,y);g.lineTo(x+w*.34,y+h/2);g.lineTo(x-w*.34,y+h/2);g.lineTo(a,y);g.closePath()}
  else if(s==='circle')g.arc(x,y,Math.min(w,h)/2,0,Math.PI*2);
  else if(s==='tag'){g.moveTo(a+r,b);g.lineTo(x+w/2,b);g.lineTo(x+w/2,y+h/2);g.lineTo(a+r,y+h/2);g.lineTo(a,y);g.closePath()}
  else g.rect(a,b,w,h);
}

export function renderWatermark(){
  $('#panel').innerHTML=`<h2 class="text-xl font-bold">浮水印 / 印章</h2>
  <p class="mt-1 text-sm text-slate-500">文字、圖片、日期章；可直接拖曳定位並以 X / Y 微調。</p>
  <div id="wmWarn" class="hidden mt-3 rounded-xl border-2 border-amber-400 bg-amber-50 p-3 text-sm">⚠️ 此 PDF 含 Rotate；位置以使用者看到的頁面方向定位，輸出會依每頁 Rotate 換算。</div>
  <div class="mt-4 grid gap-5 lg:grid-cols-2">
    <div>
      <div id="wmDrop" class="drop cursor-pointer rounded-xl p-6 text-center">📄 選擇 PDF</div>
      <label class="mt-3 block text-sm">類型<select id="wmType" class="mt-1 w-full rounded-lg border p-2"><option value="text">文字浮水印</option><option value="image">圖片浮水印</option><option value="date">日期章</option></select></label>
      <div id="wmF" class="mt-3 grid gap-2 sm:grid-cols-2"></div>
      <div class="grid gap-2 sm:grid-cols-2 mt-3">
        <label>X<input id="wmX" type="number" step="1" class="mt-1 w-full rounded border p-2"></label>
        <label>Y<input id="wmY" type="number" step="1" class="mt-1 w-full rounded border p-2"></label>
        <label>大小<input id="wmSize" type="number" min="8" max="2000" step="1" value="36" class="mt-1 w-full rounded border p-2"></label>
        <label>透明度<input id="wmOpacity" type="number" min="0" max="1" step="0.05" value="0.22" class="mt-1 w-full rounded border p-2"></label>
        <label>旋轉<input id="wmRotate" type="number" step="1" value="45" class="mt-1 w-full rounded border p-2"></label>
      </div>
      <label class="block mt-2 text-sm">位置<select id="wmPos" class="mt-1 w-full rounded border p-2"><option value="center">中央</option><option value="top">上方</option><option value="bottom">下方</option><option value="custom">自訂</option></select></label>
      <button id="wmGo" class="mt-4 rounded bg-blue-600 px-4 py-2 text-white">套用浮水印</button>
    </div>
    <div><div class="text-sm mb-2">預覽（拖曳定位）</div><div class="rounded-xl border bg-slate-100 p-4 flex justify-center"><canvas id="wmC" class="max-w-full max-h-[500px] touch-none cursor-move bg-white"></canvas></div></div>
  </div>`;

  let file=null,pdf=null,page=null,im=null,imData=null,imKind=null,drag=false;
  const C=$('#wmC'),G=C.getContext('2d');
  const V=i=>$('#'+i)?.value??'';
  const N=(i,d)=>Number.isFinite(Number(V(i)))?Number(V(i)):d;
  const getOpacity=()=>clamp(N('wmOpacity',.22),0,1,.22);
  const getSize=()=>clamp(N('wmSize',36),8,2000,36);

  function state(){
    const p=page||{getWidth:()=>595,getHeight:()=>842};
    const v=pageView(p);
    return{
      type:V('wmType')||'text',text:V('wmText')||'CONFIDENTIAL',stamp:V('wmStamp')||'收件章',
      date:V('wmDate')||new Date().toISOString().slice(0,10),after:V('wmAfter')||'',size:getSize(),
      opacity:getOpacity(),rotate:N('wmRotate',45),x:N('wmX',v.w/2),y:N('wmY',v.h/2),
      shape:V('wmShape')||'round',tc:V('wmTC')||'#334155',bc:V('wmBC')||'#334155',
      border:Math.max(0,N('wmBorder',2)),g1:Math.max(0,N('wmG1',8)),g2:Math.max(0,N('wmG2',8))
    };
  }

  function textCanvas(s){
    const d=3,c=document.createElement('canvas'),g=c.getContext('2d'),f=s.size*d;
    g.font=f+'px sans-serif';const w=Math.ceil(g.measureText(s.text).width);c.width=Math.max(1,w+24*d);c.height=Math.ceil(f*1.6);
    g.font=f+'px sans-serif';g.fillStyle=s.tc;g.textAlign='center';g.textBaseline='middle';g.fillText(s.text,c.width/2,c.height/2);return{canvas:c,d};
  }

  function stampCanvas(s){
    const d=3,c=document.createElement('canvas'),g=c.getContext('2d');
    const f=Math.max(10,s.size*.42)*d,n=Math.max(8,s.size*.32)*d,a=s.after?Math.max(8,s.size*.30)*d:0,pad=14*d;
    g.font='bold '+f+'px sans-serif';const w1=g.measureText(s.stamp).width;
    g.font=n+'px sans-serif';const w2=g.measureText(s.date).width;
    g.font=a+'px sans-serif';const w3=s.after?g.measureText(s.after).width:0;
    const w=Math.ceil(Math.max(w1,w2,w3)+pad*2),h=Math.ceil(f+n+s.g1*d+(s.after?a+s.g2*d:0)+pad*2);
    c.width=Math.max(1,w);c.height=Math.max(1,h);const x=c.getContext('2d'),cx=w/2,cy=h/2;
    x.lineWidth=s.border*d;x.strokeStyle=s.bc;shapePath(x,cx,cy,w-pad*1.0,h-pad*1.0,s.shape);if(s.shape==='dashed')x.setLineDash([7*d,5*d]);x.stroke();x.setLineDash([]);
    x.fillStyle=s.tc;x.textAlign='center';x.textBaseline='middle';let y=cy-h/2+pad+f/2;
    x.font='bold '+f+'px sans-serif';x.fillText(s.stamp,cx,y);y+=f/2+s.g1*d+n/2;x.font=n+'px sans-serif';x.fillText(s.date,cx,y);
    if(s.after){y+=n/2+s.g2*d+a/2;x.font=a+'px sans-serif';x.fillText(s.after,cx,y)}
    return{canvas:c,d};
  }

  function asset(s){
    if(s.type==='image')return im?.complete&&im.naturalWidth?{canvas:im,width:s.size,height:s.size,kind:'image'}:null;
    const z=s.type==='date'?stampCanvas(s):textCanvas(s);return{canvas:z.canvas,width:z.canvas.width/z.d,height:z.canvas.height/z.d,kind:'canvas'};
  }

  function draw(){
    const p=page||{getWidth:()=>595,getHeight:()=>842,getRotation:()=>({angle:0})};
    const v=pageView(p),sc=Math.min(360/v.w,500/v.h),s=state(),a=asset(s);
    C.width=Math.max(1,Math.round(v.w*sc));C.height=Math.max(1,Math.round(v.h*sc));G.clearRect(0,0,C.width,C.height);G.fillStyle='#fff';G.fillRect(0,0,C.width,C.height);
    if(!a)return;
    const ratio=s.type==='image'?(im.naturalHeight/im.naturalWidth):a.height/a.width;
    let aw=s.type==='image'?s.size: a.width,ah=s.type==='image'?s.size*ratio:a.height;
    G.save();G.translate(s.x*sc,s.y*sc);G.rotate(-s.rotate*Math.PI/180);G.globalAlpha=s.opacity;
    G.drawImage(a.canvas,-aw*sc/2,-ah*sc/2,aw*sc,ah*sc);G.restore();
  }

  function fields(){
    const t=V('wmType');
    $('#wmF').innerHTML=t==='text'
      ? `<label class="text-sm sm:col-span-2">文字<input id="wmText" value="CONFIDENTIAL" class="mt-1 w-full rounded border p-2"></label><label>文字顏色<input id="wmTC" type="color" value="#334155"></label>`
      : t==='image'
      ? `<label class="text-sm sm:col-span-2">圖片<input id="wmI" type="file" accept="image/png,image/jpeg" class="mt-1 w-full rounded border p-2"></label>`
      : `<label>章面文字<input id="wmStamp" value="收件章" class="mt-1 w-full rounded border p-2"></label><label>日期<input id="wmDate" type="date" class="mt-1 w-full rounded border p-2"></label><label>日期後文字<input id="wmAfter" class="mt-1 w-full rounded border p-2"></label><label>章面↔日期<input id="wmG1" type="number" min="0" value="8" class="mt-1 w-full rounded border p-2"></label><label>日期↔後文字<input id="wmG2" type="number" min="0" value="8" class="mt-1 w-full rounded border p-2"></label><label>外框<select id="wmShape" class="mt-1 w-full rounded border p-2">${SH.map(x=>`<option value="${x[0]}">${x[1]}</option>`).join('')}</select></label><label>框線顏色<input id="wmBC" type="color" value="#334155"></label><label>文字顏色<input id="wmTC" type="color" value="#334155"></label><label>框線粗細<input id="wmBorder" type="number" min="0" value="2"></label>`;
    ['wmText','wmStamp','wmDate','wmAfter','wmG1','wmG2','wmShape','wmTC','wmBC','wmBorder'].forEach(i=>$('#'+i)?.addEventListener('input',draw));
    if(t==='image'){
      $('#wmI').addEventListener('change',e=>{
        const f=e.target.files?.[0];if(!f)return;
        if(im?.src)URL.revokeObjectURL(im.src);
        im=new Image();imKind=f.type;im.onload=()=>draw();im.onerror=()=>toast('圖片載入失敗');im.src=URL.createObjectURL(f);
        const size=getSize();$('#wmSize').value=size;draw();
      });
    }
    draw();
  }

  $('#wmType').addEventListener('change',()=>{if(im?.src)URL.revokeObjectURL(im.src);im=null;imData=null;imKind=null;fields()});
  ['wmX','wmY','wmSize','wmOpacity','wmRotate'].forEach(i=>$('#'+i)?.addEventListener('input',()=>{if(i==='wmOpacity')$('#wmOpacity').value=clamp(N('wmOpacity',.22),0,1,.22);if(i==='wmSize')$('#wmSize').value=clamp(N('wmSize',36),8,2000,36);draw()}));
  $('#wmPos').addEventListener('change',()=>{
    if(!page||V('wmPos')==='custom')return;
    const v=pageView(page),p=V('wmPos')==='top'?{x:v.w/2,y:100}:V('wmPos')==='bottom'?{x:v.w/2,y:v.h-100}:{x:v.w/2,y:v.h/2};
    $('#wmX').value=p.x;$('#wmY').value=p.y;draw();
  });

  $('#wmDrop').addEventListener('click',()=>pick(false,'application/pdf',async f=>{
    file=f[0];pdf=await PDFLib.PDFDocument.load(await file.arrayBuffer());page=pdf.getPages()[0];
    $('#wmWarn').classList.toggle('hidden',!pdf.getPages().some(p=>angle(p)!==0));
    const v=pageView(page);$('#wmX').value=v.w/2;$('#wmY').value=v.h/2;draw();
  }));

  C.addEventListener('pointerdown',e=>{if(!page)return;drag=true;C.setPointerCapture?.(e.pointerId)});
  C.addEventListener('pointermove',e=>{
    if(!drag||!page)return;const r=C.getBoundingClientRect(),v=pageView(page);
    $('#wmX').value=clamp((e.clientX-r.left)/r.width*v.w,0,v.w, v.w/2).toFixed(1);
    $('#wmY').value=clamp((e.clientY-r.top)/r.height*v.h,0,v.h, v.h/2).toFixed(1);
    $('#wmPos').value='custom';draw();
  });
  const end=e=>{drag=false;try{C.releasePointerCapture?.(e.pointerId)}catch{}};C.addEventListener('pointerup',end);C.addEventListener('pointercancel',end);

  function dataUrlBytes(url){const b64=url.split(',')[1]||'';const bin=atob(b64);const out=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);return out}

  $('#wmGo').addEventListener('click',async()=>{
    if(!file)return toast('請先選擇 PDF');
    const s=state();
    try{
      const d=await PDFLib.PDFDocument.load(await file.arrayBuffer());
      let e,ew,eh;
      if(s.type==='image'){
        if(!imData&&im){const res=await fetch(im.src);imData=await res.arrayBuffer()}
        if(!imData)return toast('請先選擇圖片');
        e=imKind==='image/jpeg'?await d.embedJpg(imData):await d.embedPng(imData);
        ew=im.naturalWidth;eh=im.naturalHeight;
      }else{
        const z=s.type==='date'?stampCanvas(s):textCanvas(s),url=z.canvas.toDataURL('image/png');
        e=await d.embedPng(dataUrlBytes(url));ew=z.canvas.width/z.d;eh=z.canvas.height/z.d;
      }
      const first=d.getPages()[0],fv=pageView(first),nx=s.x/fv.w,ny=s.y/fv.h;
      for(const p of d.getPages()){
        const v=pageView(p),vx=nx*v.w,vy=ny*v.h,pt=visualToPdf(vx,vy,p);
        let w,h;
        if(s.type==='image'){const k=s.size/Math.max(ew,eh);w=ew*k;h=eh*k}else{w=ew;h=eh}
        p.drawImage(e,{x:pt.x-w/2,y:pt.y-h/2,width:w,height:h,opacity:clamp(s.opacity,0,1,.22),rotate:PDFLib.degrees(s.rotate)});
      }
      download(new Blob([await d.save()],{type:'application/pdf'}),file.name.replace(/\.pdf$/i,'')+'_watermark.pdf');toast('浮水印完成');
    }catch(e){toast('處理失敗：'+e.message)}
  });

  fields();draw();
}
