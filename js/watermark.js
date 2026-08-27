import {$,toast,pick,download} from './core.js';

const SHAPES=[
 ['rect','矩形'],['rounded','圓角矩形'],['doubleRounded','圓角厚框'],['oval','橢圓形'],['capsule','扁橢圓形'],
 ['diamond','菱形'],['hex','六角形'],['shield','盾形'],['circle','圓形'],['star','星形'],
 ['flower','花形'],['gear','齒輪形'],['dashed','虛線框'],['wavy','波浪框'],['tag','標籤形'],
 ['arrow','箭頭標籤'],['ribbon','旗幟形']
];

function makePath(c,cx,cy,w,h,shape){
 const r=Math.min(w,h)*.16;c.beginPath();
 switch(shape){
  case'rect':c.rect(cx-w/2,cy-h/2,w,h);break;
  case'rounded':c.roundRect(cx-w/2,cy-h/2,w,h,r);break;
  case'oval':c.ellipse(cx,cy,w/2,h/2,0,0,Math.PI*2);break;
  case'capsule':c.roundRect(cx-w/2,cy-h/2,w,h,Math.min(h/2,w/2));break;
  case'diamond':c.moveTo(cx,cy-h/2);c.lineTo(cx+w/2,cy);c.lineTo(cx,cy+h/2);c.lineTo(cx-w/2,cy);c.closePath();break;
  case'hex':c.moveTo(cx-w*.34,cy-h/2);c.lineTo(cx+w*.34,cy-h/2);c.lineTo(cx+w/2,cy);c.lineTo(cx+w*.34,cy+h/2);c.lineTo(cx-w*.34,cy+h/2);c.lineTo(cx-w/2,cy);c.closePath();break;
  case'shield':c.moveTo(cx-w*.38,cy-h/2);c.lineTo(cx+w*.38,cy-h/2);c.lineTo(cx+w*.45,cy-h*.18);c.quadraticCurveTo(cx+w*.38,cy+h*.32,cx,cy+h/2);c.quadraticCurveTo(cx-w*.38,cy+h*.32,cx-w*.45,cy-h*.18);c.closePath();break;
  case'circle':c.arc(cx,cy,Math.min(w,h)/2,0,Math.PI*2);break;
  case'star':{const rr=Math.min(w,h)/2,ri=rr*.45;c.moveTo(cx,cy-rr);for(let i=1;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,cR=i%2?ri:rr;c.lineTo(cx+Math.cos(a)*cR,cy+Math.sin(a)*cR);}c.closePath();break;}
  case'flower':{const rr=Math.min(w,h)*.18;c.moveTo(cx+rr,cy);for(let i=0;i<24;i++){const a=i*Math.PI/12,rad=rr*(i%2?1.55:1);c.lineTo(cx+Math.cos(a)*rad,cy+Math.sin(a)*rad);}c.closePath();break;}
  case'gear':{const rr=Math.min(w,h)/2,ri=rr*.82;c.moveTo(cx,cy-rr);for(let i=1;i<24;i++){const a=-Math.PI/2+i*Math.PI/12,rad=i%2?ri:rr;c.lineTo(cx+Math.cos(a)*rad,cy+Math.sin(a)*rad);}c.closePath();break;}
  case'dashed':c.rect(cx-w/2,cy-h/2,w,h);break;
  case'wavy':{const amp=Math.min(7,h*.12),n=12;c.moveTo(cx-w/2,cy-h/2+amp);for(let i=0;i<=n;i++){const xx=cx-w/2+w*i/n;c.lineTo(xx,cy-h/2+amp+(i%2?0:amp));}c.lineTo(cx+w/2,cy+h/2-amp);for(let i=n;i>=0;i--){const xx=cx-w/2+w*i/n;c.lineTo(xx,cy+h/2-amp-(i%2?0:amp));}c.closePath();break;}
  case'tag':c.moveTo(cx-w/2+r,cy-h/2);c.lineTo(cx+w/2,cy-h/2);c.lineTo(cx+w/2,cy+h/2);c.lineTo(cx-w/2+r,cy+h/2);c.lineTo(cx-w/2,cy);c.closePath();break;
  case'arrow':c.moveTo(cx-w/2,cy-h/2);c.lineTo(cx+w*.18,cy-h/2);c.lineTo(cx+w/2,cy);c.lineTo(cx+w*.18,cy+h/2);c.lineTo(cx-w/2,cy+h/2);c.lineTo(cx-w*.34,cy);c.closePath();break;
  case'ribbon':c.moveTo(cx-w/2,cy-h/2);c.lineTo(cx-w*.18,cy-h/2);c.lineTo(cx-w*.28,cy);c.lineTo(cx-w*.18,cy+h/2);c.lineTo(cx-w/2,cy+h/2);c.lineTo(cx-w*.42,cy);c.closePath();break;
  default:c.roundRect(cx-w/2,cy-h/2,w,h,r);
 }
}

export function renderWatermark(){
 $('#panel').innerHTML=`<h2 class="text-xl font-bold">浮水印 / 印章</h2><p class="mt-1 text-sm text-slate-500">文字、圖片與日期章集中處理；日期章支援多種外框，外框寬度會依內容自動調整。</p><div id="wmRotateWarning" class="hidden mt-4 rounded-xl border-2 border-amber-400 bg-amber-50 p-4 text-sm text-amber-900"><b>⚠️ 此 PDF 含有頁面 Rotate 轉向資訊</b><p class="mt-1">浮水印仍會正常輸出，但預覽位置與實際 PDF 可能不同。若希望座標一致，建議先到「整理 / 合併」使用「轉向後 Rotate 歸 0」。</p></div><div class="mt-5 grid gap-5 lg:grid-cols-2"><div><div id="wmDrop" class="drop cursor-pointer rounded-2xl p-8 text-center">📄 選擇 PDF</div><div class="mt-4"><label class="text-sm">類型<select id="wmType" class="mt-1 w-full rounded-lg border p-3"><option value="text">文字浮水印</option><option value="image">圖片浮水印</option><option value="date">日期章</option></select></label></div><div id="wmFields" class="mt-3 grid gap-3 sm:grid-cols-2"></div><div class="mt-3 grid gap-3 sm:grid-cols-2"><label class="text-sm">位置<select id="wmPos" class="mt-1 w-full rounded-lg border p-3"><option value="center">中央</option><option value="top">上方</option><option value="bottom">下方</option></select></label><label class="text-sm">大小<input id="wmSize" type="number" min="8" max="180" value="36" class="mt-1 w-full rounded-lg border p-3"></label><label class="text-sm">透明度<input id="wmOpacity" type="number" min="0.05" max="1" step="0.05" value="0.22" class="mt-1 w-full rounded-lg border p-3"></label><label class="text-sm">旋轉<input id="wmRotate" type="number" min="-180" max="180" value="45" class="mt-1 w-full rounded-lg border p-3"></label></div><button id="wmGo" class="mt-5 rounded-lg bg-blue-600 px-5 py-2.5 text-white">套用浮水印</button></div><div><div class="mb-2 text-sm font-medium">預覽</div><div class="rounded-2xl border bg-slate-100 p-4 min-h-[360px] flex items-center justify-center"><canvas id="wmPreview" class="max-w-full max-h-[500px] rounded shadow bg-white"></canvas></div><p id="wmPreviewNote" class="mt-2 text-xs text-slate-500">尚未選擇 PDF，預覽使用 A4 比例示意。</p></div></div>`;
 let file=null,pdf=null,previewPage=null,imageData=null,imageUrl=null,imagePreview=null;
 const canvas=$('#wmPreview'),ctx=canvas.getContext('2d');
 const val=id=>{const e=$('#'+id);return e?e.value:''};
 function settings(){return{type:val('wmType'),text:val('wmText')||'CONFIDENTIAL',date:val('wmDate')||new Date().toISOString().slice(0,10),stamp:val('wmStamp')||'收件章',size:Math.max(8,+val('wmSize')||36),opacity:Math.max(.05,Math.min(1,+val('wmOpacity')||.22)),rotate:+val('wmRotate')||0,pos:val('wmPos')||'center',border:Math.max(1,+val('wmBorder')||2),shape:val('wmShape')||'rounded',borderColor:val('wmBorderColor')||'#334155',textColor:val('wmTextColor')||'#334155'};}
 function place(w,h,pos){return pos==='top'?{x:w/2,y:h-100}:pos==='bottom'?{x:w/2,y:100}:{x:w/2,y:h/2};}
 function stampCanvas(s,dpr=4){
  const c=document.createElement('canvas'),x=c.getContext('2d'),pad=18*dpr,fs=Math.max(10,s.size*.42)*dpr,ds=Math.max(8,s.size*.32)*dpr;
  x.font=`bold ${fs}px sans-serif`;const textW=Math.max(x.measureText(s.stamp).width,x.measureText(s.date).width),th=s.size*1.5*dpr,baseW=textW+38*dpr;
  let w=baseW,h=th;if(['circle','diamond','hex','shield','star','flower','gear'].includes(s.shape)){const min=Math.max(w,h);w=min;h=min;}
  c.width=Math.ceil(w+pad*2);c.height=Math.ceil(h+pad*2);const cx=c.width/2,cy=c.height/2;
  x.lineWidth=s.border*dpr;x.strokeStyle=s.borderColor;x.fillStyle=s.textColor;
  makePath(x,cx,cy,w,h,s.shape);if(s.shape==='dashed')x.setLineDash([7*dpr,5*dpr]);x.stroke();x.setLineDash([]);
  if(s.shape==='doubleRounded'){x.lineWidth=Math.max(1,s.border*.45)*dpr;makePath(x,cx,cy,w-10*dpr,h-10*dpr,'rounded');x.stroke();}
  x.textAlign='center';x.textBaseline='middle';x.font=`bold ${fs}px sans-serif`;x.fillText(s.stamp,cx,cy-h*.19);x.font=`${ds}px sans-serif`;x.fillText(s.date,cx,cy+h*.24);return c;
 }
 function draw(){
  const pw=previewPage?.getWidth?.()||595,ph=previewPage?.getHeight?.()||842,scale=Math.min(360/pw,500/ph);canvas.width=Math.round(pw*scale);canvas.height=Math.round(ph*scale);ctx.clearRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.strokeStyle='#d1d5db';ctx.strokeRect(.5,.5,canvas.width-1,canvas.height-1);
  const s=settings(),p=place(pw,ph,s.pos);ctx.save();ctx.translate(p.x*scale,(ph-p.y)*scale);ctx.rotate(-s.rotate*Math.PI/180);ctx.globalAlpha=s.opacity;
  if(s.type==='image'&&imagePreview?.complete&&imagePreview.naturalWidth){const z=s.size*scale/Math.max(imagePreview.naturalWidth,imagePreview.naturalHeight),w=imagePreview.naturalWidth*z,h=imagePreview.naturalHeight*z;ctx.drawImage(imagePreview,-w/2,-h/2,w,h);}
  else if(s.type==='date'){const stamp=stampCanvas(s,4),sc=scale/4;ctx.drawImage(stamp,-stamp.width*sc/2,-stamp.height*sc/2,stamp.width*sc,stamp.height*sc);}
  else{ctx.font=`${s.size*scale}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=s.textColor;ctx.fillText(s.text,0,0);}ctx.restore();$('#wmPreviewNote').textContent=file?`預覽：${file.name}`:'尚未選擇 PDF，預覽使用 A4 比例示意。';
 }
 function fields(){
  const type=val('wmType');
  $('#wmFields').innerHTML=type==='text'?`<label class="text-sm sm:col-span-2">文字<input id="wmText" class="mt-1 w-full rounded-lg border p-3" value="CONFIDENTIAL"></label>`:type==='image'?`<label class="text-sm sm:col-span-2">圖片<input id="wmImage" type="file" accept="image/png,image/jpeg" class="mt-1 w-full rounded-lg border p-3"></label>`:`<div class="sm:col-span-2"><label class="text-sm">章面文字<input id="wmStamp" maxlength="30" class="mt-1 w-full rounded-lg border p-3" value="收件章"></label><p class="mt-1 text-xs text-slate-500">外框寬度會依章面文字與日期自動調整。</p></div><label class="text-sm">日期<input id="wmDate" type="date" class="mt-1 w-full rounded-lg border p-3" value="${new Date().toISOString().slice(0,10)}"></label><label class="text-sm">框線粗細<input id="wmBorder" type="number" min="1" max="10" value="2" class="mt-1 w-full rounded-lg border p-3"></label><label class="text-sm sm:col-span-2">外框形狀<select id="wmShape" class="mt-1 w-full rounded-lg border p-3">${SHAPES.map(([v,n])=>`<option value="${v}">${n}</option>`).join('')}</select></label><label class="text-sm">外框顏色<input id="wmBorderColor" type="color" value="#334155" class="mt-1 h-11 w-full rounded-lg border p-1"></label><label class="text-sm">文字顏色<input id="wmTextColor" type="color" value="#334155" class="mt-1 h-11 w-full rounded-lg border p-1"></label><div class="sm:col-span-2"><details><summary class="cursor-pointer text-sm font-medium">快速選擇外框形狀</summary><div class="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">${SHAPES.map(([v,n])=>`<button type="button" data-shape="${v}" class="wmShapeBtn rounded-xl border p-2 text-xs hover:border-blue-500">${n}</button>`).join('')}</div></details></div>`;
  if(type==='image')$('#wmImage')?.addEventListener('change',async e=>{const f=e.target.files?.[0];if(!f)return;imageData=await f.arrayBuffer();if(imageUrl)URL.revokeObjectURL(imageUrl);imageUrl=URL.createObjectURL(f);imagePreview=new Image();imagePreview.onload=draw;imagePreview.onerror=()=>toast('圖片預覽載入失敗');imagePreview.src=imageUrl;});
  ['wmText','wmStamp','wmDate','wmBorder','wmShape','wmBorderColor','wmTextColor'].forEach(id=>$('#'+id)?.addEventListener('input',draw));
  document.querySelectorAll('.wmShapeBtn').forEach(b=>b.addEventListener('click',()=>{const e=$('#wmShape');if(e){e.value=b.dataset.shape;e.dispatchEvent(new Event('input'));}}));
 }
 $('#wmType').addEventListener('change',()=>{imageData=null;if(imageUrl){URL.revokeObjectURL(imageUrl);imageUrl=null;}imagePreview=null;fields();draw();});fields();draw();
 $('#wmDrop').onclick=()=>pick(false,'application/pdf',async fs=>{file=fs[0];try{pdf=await PDFLib.PDFDocument.load(await file.arrayBuffer());const pages=pdf.getPages();const has=pages.some(p=>((p.getRotation?.().angle||0)%360)!==0);$('#wmRotateWarning').classList.toggle('hidden',!has);previewPage=pages[0];draw();$('#wmDrop').textContent=file.name;}catch(e){toast('預覽載入失敗：'+e.message);}});
 ['wmPos','wmSize','wmOpacity','wmRotate'].forEach(id=>$('#'+id)?.addEventListener('input',draw));
 async function pngBytes(c){return new Uint8Array(await new Promise((res,rej)=>c.toBlob(b=>b?b.arrayBuffer().then(res).catch(rej):rej(new Error('PNG 產生失敗')),'image/png')));}
 async function sourceCanvas(s){
  if(s.type==='date')return stampCanvas(s,4);
  if(s.type==='text'){const d=4,p=24*d,c=document.createElement('canvas'),x=c.getContext('2d');x.font=`${s.size*d}px sans-serif`;const w=Math.max(1,x.measureText(s.text).width),h=s.size*1.5*d;c.width=Math.ceil(w+p*2);c.height=Math.ceil(h+p*2);x.font=`${s.size*d}px sans-serif`;x.fillStyle=s.textColor;x.textAlign='center';x.textBaseline='middle';x.fillText(s.text,c.width/2,c.height/2);return c;}
  if(!imageData)throw new Error('請先選擇圖片');const blob=new Blob([imageData]);const url=URL.createObjectURL(blob);try{const im=await new Promise((res,rej)=>{const z=new Image();z.onload=()=>res(z);z.onerror=()=>rej(new Error('圖片讀取失敗'));z.src=url});const z=s.size/Math.max(im.naturalWidth,im.naturalHeight),c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.naturalWidth*z*4));c.height=Math.max(1,Math.round(im.naturalHeight*z*4));c.getContext('2d').drawImage(im,0,0,c.width,c.height);return c;}finally{URL.revokeObjectURL(url);}
 }
 async function rotatedBytes(s){const src=await sourceCanvas(s),a=s.rotate*Math.PI/180,w=src.width,h=src.height,bw=Math.ceil(Math.abs(w*Math.cos(a))+Math.abs(h*Math.sin(a))),bh=Math.ceil(Math.abs(w*Math.sin(a))+Math.abs(h*Math.cos(a))),out=document.createElement('canvas');out.width=Math.max(1,bw+8);out.height=Math.max(1,bh+8);const x=out.getContext('2d');x.translate(out.width/2,out.height/2);x.rotate(-a);x.drawImage(src,-w/2,-h/2);return{bytes:await pngBytes(out),width:out.width/4,height:out.height/4};}
 $('#wmGo').onclick=async()=>{if(!file)return toast('請先選擇 PDF');try{const s=settings(),r=await rotatedBytes(s),img=await pdf.embedPng(r.bytes);pdf.getPages().forEach(p=>{const {width,height}=p.getSize(),q=place(width,height,s.pos);p.drawImage(img,{x:q.x-r.width/2,y:q.y-r.height/2,width:r.width,height:r.height,opacity:s.opacity});});download(new Blob([await pdf.save()],{type:'application/pdf'}),file.name.replace(/\.pdf$/i,'')+'_watermark.pdf');toast('浮水印完成');}catch(e){toast('處理失敗：'+e.message)}};
}
