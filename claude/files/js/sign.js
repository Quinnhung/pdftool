import {esc,pick,toast,humanError} from './core.js';
import {icon} from './icons.js';

// 簽名／蓋章: write one by hand, take a picture, or use one this device remembers.

const KEY='qpdf-signs',MAX_KEPT=6,PEN=[['藍','#1E3A8A'],['黑','#0F172A']];
const read=()=>{try{const a=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(a)?a.filter(s=>/^data:image\/png;base64,/.test(s?.src)&&s.w>0&&s.h>0):[]}catch{return []}};
const write=list=>{try{localStorage.setItem(KEY,JSON.stringify(list));return true}catch{return false}};

// Cut away the empty border; null when nothing is there.
function trim(c){
  const {width:W,height:H}=c,d=c.getContext('2d').getImageData(0,0,W,H).data;
  let l=W,t=H,r=-1,b=-1;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(d[(y*W+x)*4+3]>8){if(x<l)l=x;if(x>r)r=x;if(y<t)t=y;if(y>b)b=y}
  if(r<0)return null;
  const out=document.createElement('canvas');
  out.width=r-l+1;out.height=b-t+1;out.getContext('2d').drawImage(c,-l,-t);
  return {src:out.toDataURL('image/png'),w:out.width,h:out.height};
}
// White paper around a stamp becomes clear; the ink keeps its colour.
function clearWhite(c){
  const g=c.getContext('2d'),im=g.getImageData(0,0,c.width,c.height),d=im.data;
  for(let i=0;i<d.length;i+=4){const low=Math.min(d[i],d[i+1],d[i+2]);if(low>190)d[i+3]=Math.round(d[i+3]*Math.max(0,(240-low)/50))}
  g.putImageData(im,0,0);
}

// Resolves to {src, w, h}, or null when cancelled.
export function askSignature(){return new Promise(resolve=>{
  const d=document.createElement('dialog');
  d.className='dialog sign-dialog';d.setAttribute('aria-labelledby','signTitle');
  d.innerHTML=`<div class="dialog-body"><h3 id="signTitle">簽名／蓋章</h3>
    <div id="signKept" hidden><p class="hint">這台裝置記住的，點一下直接使用</p><ul class="sign-kept"></ul></div>
    <div class="modes sign-modes" role="group" aria-label="簽名方式"><button type="button" data-way="pen" aria-pressed="true">手寫新的</button><button type="button" data-way="file" aria-pressed="false">上傳圖片</button></div>
    <div data-pane="pen"><div class="sign-pad"><canvas aria-label="簽名區，用滑鼠或手指書寫" role="img"></canvas><span class="sign-line" aria-hidden="true"></span></div>
      <div class="sign-row"><div class="note-colors" role="radiogroup" aria-label="筆的顏色">${PEN.map(([n,c],i)=>`<button type="button" role="radio" aria-checked="${!i}" aria-label="${n}" title="${n}" data-pen="${c}" style="--c:${c}"></button>`).join('')}</div><button class="btn btn-secondary btn-sm" type="button" data-again>重寫</button></div></div>
    <div data-pane="file" hidden><button class="sign-pad sign-drop" type="button" data-choose><span>選擇 PNG 或 JPG 圖片</span></button>
      <label class="check"><input type="checkbox" data-white checked> 去掉白色背景（適合印章和簽名照片）</label></div>
    <label class="check sign-keep"><input type="checkbox" data-keep><span>記住這個簽名，下次直接用<small>只存在這台裝置的瀏覽器裡，不會上傳。共用電腦請不要勾選。</small></span></label>
  </div><div class="dialog-foot"><button class="btn btn-secondary" type="button" data-cancel>取消</button><button class="btn btn-primary" type="button" data-use disabled>放到頁面上</button></div>`;
  const $=s=>d.querySelector(s),pad=$('.sign-pad canvas'),use=$('[data-use]');
  let result=null,way='pen',ink=PEN[0][1],strokes=[],live=null,file=null,picture=null;
  const ready=()=>{use.disabled=way==='pen'?!strokes.length:!picture};

  // ---- remembered ----
  const showKept=()=>{
    const list=read(),box=$('#signKept');
    box.hidden=!list.length;
    box.querySelector('ul').innerHTML=list.map((s,i)=>`<li><button type="button" data-kept="${i}" aria-label="使用記住的第 ${i+1} 個簽名"><img alt="" src="${esc(s.src)}"></button><button type="button" class="btn btn-ghost btn-icon" data-forget="${i}" aria-label="刪除記住的第 ${i+1} 個簽名" title="刪除">${icon('x',14)}</button></li>`).join('');
  };
  $('#signKept').onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    const list=read();
    if(b.dataset.forget!==undefined){list.splice(+b.dataset.forget,1);write(list);showKept();return}
    result=list[+b.dataset.kept]||null;d.close();
  };

  // ---- writing ----
  // Strokes are kept as points, so the pad can be drawn again in another size or colour.
  const RATIO=3,draw=(c,scale)=>{
    const g=c.getContext('2d');
    g.clearRect(0,0,c.width,c.height);g.strokeStyle=g.fillStyle=ink;g.lineWidth=2.6*scale;g.lineCap=g.lineJoin='round';
    for(const s of live?[...strokes,live]:strokes){
      const p=s.map(([x,y])=>[x*scale,y*scale]);
      g.beginPath();
      if(p.length<3){g.arc(...p[0],1.6*scale,0,7);g.fill();continue}
      g.moveTo(...p[0]);
      for(let i=1;i<p.length-1;i++)g.quadraticCurveTo(...p[i],(p[i][0]+p[i+1][0])/2,(p[i][1]+p[i+1][1])/2);
      g.lineTo(...p[p.length-1]);g.stroke();
    }
  };
  const size=()=>{const r=pad.getBoundingClientRect();if(!r.width)return;pad.width=Math.round(r.width*RATIO);pad.height=Math.round(r.height*RATIO);draw(pad,RATIO)};
  const at=e=>{const r=pad.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]};
  pad.onpointerdown=e=>{if(e.button||live)return;e.preventDefault();pad.setPointerCapture(e.pointerId);live=[at(e)];draw(pad,RATIO)};
  pad.onpointermove=e=>{if(!live)return;for(const x of e.getCoalescedEvents?.().length?e.getCoalescedEvents():[e])live.push(at(x));draw(pad,RATIO)};
  pad.onpointerup=pad.onpointercancel=()=>{if(!live)return;strokes.push(live);live=null;draw(pad,RATIO);ready()};
  $('[data-again]').onclick=()=>{strokes=[];draw(pad,RATIO);ready()};
  d.querySelectorAll('[data-pen]').forEach(b=>b.onclick=()=>{ink=b.dataset.pen;d.querySelectorAll('[data-pen]').forEach(x=>x.setAttribute('aria-checked',String(x===b)));draw(pad,RATIO)});

  // ---- picture ----
  const load=async()=>{
    if(!file)return;
    try{
      const bmp=await createImageBitmap(file,{imageOrientation:'from-image'}),s=Math.min(1,1200/Math.max(bmp.width,bmp.height)),c=document.createElement('canvas');
      c.width=Math.max(1,Math.round(bmp.width*s));c.height=Math.max(1,Math.round(bmp.height*s));
      c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);bmp.close?.();
      if($('[data-white]').checked)clearWhite(c);
      picture=trim(c);
      if(!picture)toast('這張圖片去掉白色背景後沒有內容，請取消勾選再試',{kind:'error'});
      $('[data-choose]').innerHTML=picture?`<img alt="選好的圖片，按一下可以換一張" src="${picture.src}">`:'<span>選擇 PNG 或 JPG 圖片</span>';
    }catch(e){picture=null;toast(`無法讀取這張圖片：${humanError(e)}`,{kind:'error'})}
    ready();
  };
  $('[data-choose]').onclick=()=>pick(false,'image/png,image/jpeg',files=>{file=files[0]||null;load()});
  $('[data-white]').onchange=load;
  d.querySelectorAll('[data-way]').forEach(b=>b.onclick=()=>{
    way=b.dataset.way;
    d.querySelectorAll('[data-way]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
    d.querySelectorAll('[data-pane]').forEach(x=>{x.hidden=x.dataset.pane!==way});
    ready();
  });

  use.onclick=()=>{
    result=way==='pen'?trim(pad):picture;
    if(!result)return;
    if($('[data-keep]').checked&&!write([result,...read().filter(s=>s.src!==result.src)].slice(0,MAX_KEPT)))toast('瀏覽器的儲存空間不夠，這個簽名可以使用，但沒有記住',{kind:'error'});
    d.close();
  };
  $('[data-cancel]').onclick=()=>d.close();
  const ro=new ResizeObserver(size);
  d.addEventListener('close',()=>{ro.disconnect();d.remove();resolve(result)},{once:true});
  document.body.append(d);d.showModal();showKept();ro.observe(pad);
})}
