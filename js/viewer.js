import {$,state,esc,getPDF,openPdf,closePdf,humanError} from './core.js';
import {icon} from './icons.js';
import {keptPages,opsApply,processPages,downloadLabel,outputGroups} from './pipeline.js';
import {photoOptions} from './photo.js';
import {normalizeAngle,mirrorCss} from './workspace.js';
import {isPhoto,activeOps,lookKey,hasUnsavedChanges,exportDocument,isExporting} from './doc-state.js';
import {OP_LABELS} from './ops.js';

// 檢視: read the whole document, page after page, the way it will be downloaded.
// Only the pages near the screen are drawn; the others are empty sheets of the right size.

const CSS=96/72;                 // CSS pixels per PDF point at 100%
const GAP=16;                    // between pages
const A4=[595.28,841.89];
const STEPS=[.25,.33,.5,.67,.75,.9,1,1.1,1.25,1.5,1.75,2,2.5,3,4];
const MAX_PIXELS=16_000_000;     // phones refuse larger canvases
const THUMB=[104,140];

let v=null;                      // the open viewer, null while 整理頁面 or the home screen is shown
let keysBound=false;
// The document after 加工. Kept while switching to 整理頁面 and back, as long as nothing changed.
const look={key:'',doc:null,index:new Map()};
export function dropLook(){const d=look.doc;look.key='';look.doc=null;look.index=new Map();if(d)closePdf(d)}

const compact=()=>matchMedia('(max-width:1023px)').matches;
const pad=()=>compact()?12:24;
const inFullscreen=()=>!!document.fullscreenElement;
const readSide=()=>{try{return localStorage.getItem('qpdf-side')!=='0'}catch{return true}};

export function mount(app,ctx){
  unmount();
  const pages=keptPages(state.docs);
  v={ctx,pages,sizes:pages.map(()=>null),guess:A4,cur:0,zoom:1,mode:'auto',side:readSide()&&!compact(),
    near:new Set(),nearThumbs:new Set(),queue:0,busy:null,token:{},tops:[],setTop:-1,frame:0,cleanup:[]};
  app.innerHTML='';
  const root=v.root=document.createElement('div');
  root.className='vw';
  if(!pages.length){
    root.innerHTML=`<div class="vw-empty"><p><b>沒有可以檢視的頁面</b></p><p class="hint">所有頁面都被排除了。到「編輯」恢復頁面後再回來看。</p><button class="btn btn-primary" type="button">到編輯</button></div>`;
    root.querySelector('button').onclick=()=>ctx.setView('edit');
    app.append(root);
    return;
  }
  root.innerHTML=`<aside id="vwSide" class="vw-side" aria-label="頁面縮圖"></aside>
    <div id="vwScroll" class="vw-scroll" tabindex="0" role="region" aria-label="文件內容"><div class="vw-pages">${pages.map((p,i)=>`<div class="vw-page" data-i="${i}" role="img" aria-label="第 ${i+1} 頁"></div>`).join('')}</div></div>
    <div id="vwNote" class="vw-note" role="status" hidden></div>`;
  app.append(root);
  v.scroll=root.querySelector('#vwScroll');v.sideEl=root.querySelector('#vwSide');
  v.sheets=[...root.querySelectorAll('.vw-page')];
  buildThumbs();buildTools();bindScroll();
  v.cur=startPage(pages);
  layout();goTo(v.cur);
  observe();
  measure();
  syncLook();
  v.scroll.focus({preventScroll:true});
}

export function unmount(){
  if(!v)return;
  const old=v;v=null;
  old.cleanup.forEach(f=>f());
  cancelAnimationFrame(old.frame);
  try{old.busy?.cancel?.()}catch{}
  old.root.remove();
  const tools=$('#viewTools');if(tools){tools.innerHTML='';tools.hidden=true}
  $('#docDirty').hidden=true;
  if(inFullscreen())document.exitFullscreen?.().catch(()=>{});
  document.documentElement.classList.remove('vw-full');
}

// The page to open at: the one page selected in 整理頁面, else where reading stopped.
function startPage(pages){
  if(state.selected.size===1){const i=pages.findIndex(p=>state.selected.has(p.id));if(i>=0)return i}
  const at=pages.findIndex(p=>p.id===state.viewId);
  return at>=0?at:Math.min(state.viewIndex||0,pages.length-1);
}

// ---------- toolbar (in the header; a bar at the bottom on small screens; floating in full screen) ----------
function buildTools(){
  const t=$('#viewTools'),n=v.pages.length;
  const b=(id,name,label,cls='')=>`<button id="${id}" class="btn btn-ghost btn-icon ${cls}" type="button" aria-label="${label}" title="${label}">${icon(name)}</button>`;
  t.innerHTML=`${b('vwSideBtn','sidebar','頁面縮圖')}<span class="vw-sep"></span>
    ${b('vwPrev','chevLeft','上一頁')}<label class="vw-num"><input id="vwPage" class="input tnum" inputmode="numeric" autocomplete="off" aria-label="頁碼，共 ${n} 頁" value="1"><span class="tnum" aria-hidden="true">/ ${n}</span></label>${b('vwNext','chevRight','下一頁')}<span class="vw-sep wide"></span>
    ${b('vwOut','minus','縮小','wide')}<output id="vwZoom" class="tnum wide" aria-label="縮放比例"></output>${b('vwIn','plus','放大','wide')}${b('vwWidth','fitWidth','符合寬度','wide')}${b('vwWhole','fitPage','符合整頁','wide')}<span class="vw-sep"></span>
    ${b('vwFull','expand','全螢幕')}
    <button id="vwSave" class="btn btn-primary" type="button" hidden>${icon('download',16)}<span>下載</span></button>`;
  t.hidden=false;
  $('#vwSideBtn').onclick=()=>{v.side=!v.side;if(!compact())try{localStorage.setItem('qpdf-side',v.side?'1':'0')}catch{}showSide()};
  $('#vwPrev').onclick=()=>goTo(v.cur-1);
  $('#vwNext').onclick=()=>goTo(v.cur+1);
  $('#vwOut').onclick=()=>step(-1);
  $('#vwIn').onclick=()=>step(1);
  $('#vwWidth').onclick=()=>fit('width');
  $('#vwWhole').onclick=()=>fit('page');
  const input=$('#vwPage');
  input.onfocus=()=>input.select();
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();input.blur();v.scroll.focus({preventScroll:true})}else if(e.key==='Escape'){input.value=v.cur+1;input.blur()}};
  input.onchange=()=>{const k=parseInt(input.value,10);if(k>=1)goTo(k-1);else input.value=v.cur+1};
  const full=$('#vwFull');
  // iPhones have no full screen for pages.
  full.hidden=!document.fullscreenEnabled;
  full.onclick=()=>(inFullscreen()?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>{});
  $('#vwSave').onclick=save;
  showSide();showSaved();
}
function showSide(){
  const on=v.side&&!inFullscreen();
  v.root.classList.toggle('with-side',on);
  $('#vwSideBtn').setAttribute('aria-expanded',String(on));
  $('#vwSideBtn').setAttribute('aria-controls','vwSide');
  if(on)revealThumb();
}
function showSaved(){
  const dirty=hasUnsavedChanges(),btn=$('#vwSave');
  $('#docDirty').hidden=!dirty;btn.hidden=!dirty&&!isExporting();
  const kept=v.pages.length;let groups=0;
  try{if(state.output.fmt==='split')groups=outputGroups(state.output,kept).filter(g=>g.length).length}catch{}
  btn.title=downloadLabel(state.output,{count:kept,groups});
  btn.disabled=isExporting();
}
async function save(){
  const mine=v,btn=$('#vwSave'),text=btn.querySelector('span');
  await exportDocument({onStart(){btn.disabled=true;btn.setAttribute('aria-busy','true');text.textContent='處理中…'}});
  if(v!==mine)return;
  btn.removeAttribute('aria-busy');text.textContent='下載';
  showSaved();
}

// ---------- sizes and scrolling ----------
const sizeOf=i=>v.sizes[i]||v.guess;
// 100% (or less in a narrow window), 符合寬度 and 符合整頁 fit each page by itself, so one wide
// drawing does not push the other pages aside. A zoom picked by hand is the same for every page.
function zoomAt(i){
  if(v.mode==='custom')return v.zoom;
  const [w,h]=sizeOf(i),width=v.room[0]/(w*CSS),height=v.room[1]/(h*CSS);
  const z=v.mode==='auto'?Math.min(1,width):v.mode==='width'?width:Math.min(width,height);
  return Math.min(4,Math.max(.1,z));
}
const showZoom=()=>{$('#vwZoom').textContent=`${Math.round(zoomAt(v.cur)*100)}%`};
function layout(){
  // In full screen the small bar gets its own room below a whole page.
  v.room=[v.scroll.clientWidth-pad()*2,v.scroll.clientHeight-(inFullscreen()?88:pad()*2)];
  let y=pad();
  v.tops=v.sheets.map((el,i)=>{
    const [w,h]=sizeOf(i),k=zoomAt(i)*CSS,H=Math.round(h*k),top=y;
    el.style.width=`${Math.round(w*k)}px`;el.style.height=`${H}px`;
    y+=H+GAP;
    return top;
  });
  showZoom();
}
// Where the middle of the screen (or `at`, measured from its top) is: a page and how far down that page.
function anchor(at=v.scroll.clientHeight/2){
  const y=v.scroll.scrollTop+at,i=pageAt(y);
  const s=v.scroll;
  return {i,part:(y-v.tops[i])/(sizeOf(i)[1]*zoomAt(i)*CSS),at,across:(s.scrollLeft+s.clientWidth/2)/s.scrollWidth};
}
function hold(a){
  const s=v.scroll;
  s.scrollLeft=a.across*s.scrollWidth-s.clientWidth/2;
  setTop(v.tops[a.i]+a.part*sizeOf(a.i)[1]*zoomAt(a.i)*CSS-a.at);
}
function pageAt(y){let lo=0,hi=v.tops.length-1;while(lo<hi){const m=(lo+hi+1)>>1;if(v.tops[m]<=y)lo=m;else hi=m-1}return lo}
function setTop(y){v.scroll.scrollTop=y;v.setTop=v.scroll.scrollTop}
function goTo(i){
  i=Math.min(v.pages.length-1,Math.max(0,i));
  setTop(i?v.tops[i]-GAP/2:0);
  setCurrent(i);
}
function setCurrent(i){
  v.cur=i;state.viewIndex=i;state.viewId=v.pages[i].id;
  const input=$('#vwPage');
  input.value=i+1;
  $('#vwPrev').disabled=i<=0;$('#vwNext').disabled=i>=v.pages.length-1;
  v.thumbs.forEach((t,k)=>{if(k===i)t.setAttribute('aria-current','true');else t.removeAttribute('aria-current')});
  showZoom();revealThumb();
  pump();
}
function revealThumb(){
  const t=v.thumbs[v.cur],box=v.sideEl;
  if(!t||!box.clientHeight)return;
  const a=t.offsetTop,b=a+t.offsetHeight;
  if(a<box.scrollTop+8)box.scrollTop=a-24;
  else if(b>box.scrollTop+box.clientHeight-8)box.scrollTop=b-box.clientHeight+24;
}
function setZoom(z,at){
  const a=anchor(at);
  v.mode='custom';v.zoom=Math.min(4,Math.max(.1,z));
  layout();hold(a);redrawSoon();
}
function step(dir){
  const z=zoomAt(v.cur),next=dir>0?STEPS.find(s=>s>z+.005):[...STEPS].reverse().find(s=>s<z-.005);
  if(next)setZoom(next);
}
function fit(mode){v.mode=mode;layout();goTo(v.cur);redrawSoon()}

function bindScroll(){
  const mine=v,on=(el,type,fn,opt)=>{el.addEventListener(type,fn,opt);mine.cleanup.push(()=>el.removeEventListener(type,fn,opt))};
  on(v.scroll,'scroll',()=>{
    cancelAnimationFrame(mine.frame);
    mine.frame=requestAnimationFrame(()=>{
      // Our own scrolling already chose the page (the last pages may not reach the top).
      if(v!==mine||Math.abs(v.scroll.scrollTop-v.setTop)<2)return;
      v.setTop=-1;
      const i=pageAt(v.scroll.scrollTop+v.scroll.clientHeight/3);
      if(i!==v.cur)setCurrent(i);
    });
  },{passive:true});
  // Ctrl + wheel (and a pinch on a touchpad) zooms the document, not the whole app.
  on(v.scroll,'wheel',e=>{
    if(!e.ctrlKey&&!e.metaKey)return;
    e.preventDefault();
    setZoom(zoomAt(v.cur)*Math.exp(-Math.max(-60,Math.min(60,e.deltaY))/300),e.clientY-v.scroll.getBoundingClientRect().top);
  },{passive:false});
  on(document,'fullscreenchange',()=>{
    const full=inFullscreen(),btn=$('#vwFull'),label=full?'離開全螢幕':'全螢幕';
    document.documentElement.classList.toggle('vw-full',full);
    btn.innerHTML=icon(full?'shrink':'expand');btn.setAttribute('aria-label',label);btn.title=label;
    if(full){v.before={mode:v.mode,zoom:v.zoom};v.mode='page'}
    else if(v.before){Object.assign(v,v.before);v.before=null}
    showSide();layout();goTo(v.cur);redrawSoon();
    v.scroll.focus({preventScroll:true});
  });
  let w=v.scroll.clientWidth,h=v.scroll.clientHeight;
  const ro=new ResizeObserver(()=>{
    if(v!==mine||(v.scroll.clientWidth===w&&v.scroll.clientHeight===h))return;
    w=v.scroll.clientWidth;h=v.scroll.clientHeight;
    if(v.mode==='custom')return;
    const a=anchor(0);
    layout();hold(a);redrawSoon();
  });
  ro.observe(v.scroll);mine.cleanup.push(()=>ro.disconnect());
  if(!keysBound){keysBound=true;document.addEventListener('keydown',onKey)}
}

function onKey(e){
  if(!v?.scroll||document.querySelector('dialog[open]'))return;
  if(e.target?.closest?.('input,textarea,select,[contenteditable="true"]'))return;
  const mod=e.ctrlKey||e.metaKey,k=e.key,s=v.scroll;
  if(e.altKey)return;
  if(mod){
    if(k==='+'||k==='=')step(1);
    else if(k==='-')step(-1);
    else if(k==='0'){v.mode='auto';layout();goTo(v.cur);redrawSoon()}
    else return;
    e.preventDefault();return;
  }
  const wide=s.scrollWidth>s.clientWidth+1;
  if(k==='ArrowLeft'&&!wide)goTo(v.cur-1);
  else if(k==='ArrowRight'&&!wide)goTo(v.cur+1);
  else if(k==='Home')goTo(0);
  else if(k==='End')goTo(v.pages.length-1);
  // The rest scrolls by itself while the document has the focus.
  else if(document.activeElement!==s&&(k==='PageDown'||k==='PageUp'))s.scrollBy(0,(k==='PageDown'?1:-1)*s.clientHeight*.9);
  else return;
  e.preventDefault();
}

// ---------- which copy of a page to draw ----------
// Before the processed copy is ready the file itself is shown; photos wait for it.
async function source(i){
  const p=v.pages[i],at=look.doc&&look.key===v.key?look.index.get(p.id):undefined;
  if(at!==undefined)return {page:await look.doc.getPage(at+1),turn:0,mirror:'',from:'look'};
  if(isPhoto(p.file))return null;
  return {page:await(await getPDF(p.file)).getPage(p.sourceIndex+1),turn:p.rotation||0,mirror:p.mirror&&p.mirror!=='none'?p.mirror:'',from:'file'};
}
const viewport=(s,scale)=>s.page.getViewport({scale,rotation:normalizeAngle(s.page.rotate+s.turn)});

// Page sizes come in batches, so a long document opens at once and settles while it is read.
async function measure(){
  const mine=v,token=v.token={},n=v.pages.length;
  const order=[...Array(n).keys()].sort((a,b)=>Math.abs(a-mine.cur)-Math.abs(b-mine.cur));
  for(let from=0;from<n;from+=40){
    const batch=order.slice(from,from+40);
    const got=await Promise.all(batch.map(async i=>{try{const s=await source(i);if(!s)return null;const p=viewport(s,1);return [p.width,p.height]}catch{return null}}));
    if(v!==mine||v.token!==token)return;
    const a=anchor(0);let changed=false;
    if(!from&&got[0]&&String(got[0])!==String(v.guess)){v.guess=got[0];changed=true}
    batch.forEach((i,k)=>{if(got[k]&&String(got[k])!==String(v.sizes[i]||v.guess))changed=true;if(got[k])v.sizes[i]=got[k]});
    if(changed){const at=v.setTop>=0;layout();if(at)goTo(v.cur);else hold(a);redrawSoon()}
  }
}

// ---------- 加工 ----------
function note(text,warn=false){const n=v.root.querySelector('#vwNote');n.hidden=!text;n.textContent=text;n.classList.toggle('warn',warn)}
function lookNote(){
  const on=opsApply(state.output.fmt)?activeOps().filter(t=>t!=='meta'):[];
  note(on.length?`顯示的是加工後的樣子：${on.map(t=>OP_LABELS[t]).join('、')}`:'');
}
async function syncLook(){
  const mine=v,key=v.key=lookKey({photos:true});
  if(!key){dropLook();return}
  if(look.doc&&look.key===key){lookNote();return}
  note('正在套用加工…');
  const pages=v.pages,fmt=state.output.fmt;
  try{
    // Let the first page appear before the work starts.
    await new Promise(r=>setTimeout(r,60));
    if(v!==mine)return;
    const {bytes}=await processPages(pages,state.ops,{normalize:state.output.normalize!==false,withOps:opsApply(fmt),photo:photoOptions(state.output)});
    if(v!==mine)return;
    const doc=await openPdf(bytes);
    if(v!==mine){closePdf(doc);return}
    dropLook();
    look.key=key;look.doc=doc;look.index=new Map(pages.map((p,i)=>[p.id,i]));
    lookNote();
    measure();redrawSoon(0);
  }catch(e){console.warn(e);if(v===mine)note(`無法顯示加工後的樣子：${humanError(e)}`,true)}
}

// ---------- drawing ----------
function observe(){
  const watch=(els,set,root,margin)=>{
    const mine=v,io=new IntersectionObserver(list=>{
      if(v!==mine)return;
      for(const e of list){
        const i=+e.target.dataset.i;
        if(e.isIntersecting)set.add(i);
        else{set.delete(i);e.target.querySelector('canvas')?.remove();delete e.target.dataset.drawn}
      }
      pump();
    },{root,rootMargin:margin});
    els.forEach(el=>io.observe(el));mine.cleanup.push(()=>io.disconnect());
  };
  watch(v.sheets,v.near,v.scroll,'60% 0px');
  watch(v.thumbs,v.nearThumbs,v.sideEl,'200px 0px');
}
function redrawSoon(ms=140){clearTimeout(v.queue);const mine=v;v.queue=setTimeout(()=>{if(v===mine)pump()},ms)}

// What a sheet should show now; it is drawn again when this differs from what it shows.
function wanted(i,thumb){
  const p=v.pages[i],ready=look.doc&&look.key===v.key,from=ready?'look':isPhoto(p.file)?'':'file';
  if(!from)return '';
  if(thumb)return from;
  return `${from}|${zoomAt(i).toFixed(4)}|${window.devicePixelRatio||1}`;
}
// One page at a time, the page being read first, then its neighbours, then the thumbnails.
async function pump(){
  const mine=v;
  if(!v?.sheets||v.busy)return;
  const pick=(set,els,thumb)=>[...set].filter(i=>{const w=wanted(i,thumb);return w&&els[i].dataset.drawn!==w}).sort((a,b)=>Math.abs(a-v.cur)-Math.abs(b-v.cur))[0];
  let thumb=false,i=pick(v.near,v.sheets,false);
  if(i===undefined){thumb=true;i=pick(v.nearThumbs,v.thumbs,true)}
  if(i===undefined)return;
  const el=(thumb?v.thumbs:v.sheets)[i],want=wanted(i,thumb),job=v.busy={cancel(){this.stopped=true;this.task?.cancel()}};
  try{
    const s=await source(i);
    if(v!==mine||!s)return;
    const base=viewport(s,1),dpr=Math.min(3,window.devicePixelRatio||1);
    let scale=thumb?Math.min(THUMB[0]/base.width,THUMB[1]/base.height)*dpr:zoomAt(i)*CSS*dpr;
    scale*=Math.min(1,Math.sqrt(MAX_PIXELS/(base.width*base.height*scale*scale)));
    const vp=viewport(s,scale),c=document.createElement('canvas');
    c.width=Math.max(1,Math.round(vp.width));c.height=Math.max(1,Math.round(vp.height));
    if(s.mirror)c.style.transform=mirrorCss(s.mirror);
    job.task=s.page.render({canvasContext:c.getContext('2d'),viewport:vp});
    await job.task.promise;
    if(v!==mine||!(thumb?v.nearThumbs:v.near).has(i))return;
    const box=thumb?el.querySelector('.vw-thumb'):el;
    if(thumb){c.style.width=`${c.width/dpr}px`;c.style.height=`${c.height/dpr}px`}
    box.replaceChildren(c);
    el.dataset.drawn=want;
  }catch(e){
    if(v!==mine||e?.name==='RenderingCancelledException')return;
    console.warn(e);
    el.dataset.drawn=want;
    if(!thumb)el.innerHTML=`<p class="vw-bad">這一頁無法顯示：${esc(humanError(e))}</p>`;
  }finally{
    if(v===mine){v.busy=null;setTimeout(()=>{if(v===mine)pump()})}
  }
}

// ---------- thumbnails ----------
function buildThumbs(){
  const several=new Set(v.pages.map(p=>p.file)).size>1;let last=null;
  v.sideEl.innerHTML=v.pages.map((p,i)=>{
    const head=several&&p.file!==last?`<p class="vw-file" title="${esc(p.file.name)}">${esc(p.file.name)}</p>`:'';
    last=p.file;
    return `${head}<button class="vw-tab" type="button" data-i="${i}" aria-label="第 ${i+1} 頁"><span class="vw-thumb"></span><span class="vw-tabnum tnum">${i+1}</span></button>`;
  }).join('');
  v.thumbs=[...v.sideEl.querySelectorAll('.vw-tab')];
  v.thumbs.forEach((t,i)=>{t.onclick=()=>{goTo(i);if(compact()){v.side=false;showSide()}}});
}
