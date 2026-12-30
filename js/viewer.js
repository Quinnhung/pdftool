import {$,state,esc,toast,copyText,getPDF,openPdf,closePdf,humanError} from './core.js';
import {icon} from './icons.js';
import {keptPages,opsApply,processPages,downloadLabel,outputGroups} from './pipeline.js';
import {photoOptions} from './photo.js';
import {normalizeAngle,mirrorCss} from './workspace.js';
import {isPhoto,activeOps,lookKey,hasUnsavedChanges,exportDocument,isExporting} from './doc-state.js';
import {OP_LABELS} from './ops.js';
import {addNavigation} from './navigation.js';
import {foldRadicals,itemsToText} from './text-extract.js';
import {indexPage,findInPage,matchParts,snippet} from './viewer-text.js';
import {printPages} from './viewer-print.js';
import {multiply,mirrorMatrix} from './pdf-geometry.js';
import {notesStamp,viewOfPlace,NOTE_NAMES} from './notes.js';
import * as notes from './notes-edit.js';
import * as forms from './forms-edit.js';
import {drawButtons,drawMarks,fieldMode,pageFields} from './forms.js';
import {withoutHidden} from './redact.js';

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
const look={key:'',doc:null,index:new Map(),places:[]};
export function dropLook(){const d=look.doc;look.key='';look.doc=null;look.index=new Map();look.places=[];if(d)closePdf(d)}

const compact=()=>matchMedia('(max-width:1023px)').matches;
const pad=()=>compact()?12:24;
const inFullscreen=()=>!!document.fullscreenElement;
const readSide=()=>{try{return localStorage.getItem('qpdf-side')!=='0'}catch{return true}};

export function mount(app,ctx){
  unmount();
  const pages=keptPages(state.docs);
  v={ctx,pages,tab:'thumbs',texts:new Map(),find:{query:'',list:[],at:-1,token:0},sizes:pages.map(()=>null),frames:pages.map(()=>null),guess:A4,cur:0,zoom:1,mode:'auto',side:readSide()&&!compact(),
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
  root.innerHTML=`<aside id="vwSide" class="vw-side" aria-label="縮圖、目錄、搜尋和標註">
      <div class="modes vw-tabs" role="group" aria-label="側邊欄內容"><button type="button" data-tab="thumbs">縮圖</button><button type="button" data-tab="outline">目錄</button><button type="button" data-tab="find">搜尋</button><button type="button" data-tab="notes">標註</button></div>
      <div id="vwThumbs" class="vw-pane"></div>
      <div id="vwOutline" class="vw-pane" hidden></div>
      <div id="vwFind" class="vw-pane" hidden></div>
      <div id="vwNoteList" class="vw-pane" hidden></div>
    </aside>
    <div id="vwScroll" class="vw-scroll" tabindex="0" role="region" aria-label="文件內容"><div class="vw-pages">${pages.map((p,i)=>`<div class="vw-page" data-i="${i}" role="group" aria-label="第 ${i+1} 頁"></div>`).join('')}</div></div>
    <div id="vwNote" class="vw-note" role="status" hidden></div>`;
  app.append(root);
  v.scroll=root.querySelector('#vwScroll');v.sideEl=root.querySelector('#vwThumbs');
  v.sheets=[...root.querySelectorAll('.vw-page')];
  root.querySelectorAll('.vw-tabs button').forEach(b=>b.onclick=()=>showTab(b.dataset.tab));
  buildThumbs();buildFind();
  const host={root,scroll:v.scroll,sheets:v.sheets,frames:v.frames,pages:()=>v.pages,frame:frameOf,current:()=>v.cur,changed:notesChanged,render:refresh,typed:showSaved,reveal,zoom:(k,y)=>setZoom(zoomAt(v.cur)*k,y-v.scroll.getBoundingClientRect().top),designing:notes.isDesigning,designed(){v?.near.forEach(i=>forms.paint(i));forms.look()}};
  notes.attach(host);forms.attach(host);
  buildTools();bindScroll();bindSelection();
  v.cur=startPage(pages);
  layout();goTo(v.cur);
  observe();
  // Known before measuring, so a processed copy that is still good also gives the sizes.
  v.key=lookKey({photos:true});
  measure();
  syncLook();
  v.scroll.focus({preventScroll:true});
}

export function unmount(){
  if(!v)return;
  notes.close();notes.detach();forms.detach();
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
  t.innerHTML=`${b('vwSideBtn','sidebar','側邊欄：縮圖、目錄、搜尋、標註')}<span class="vw-sep"></span>
    ${b('vwPrev','chevLeft','上一頁')}<label class="vw-num"><input id="vwPage" class="input tnum" inputmode="numeric" autocomplete="off" aria-label="頁碼，共 ${n} 頁" value="1"><span class="tnum" aria-hidden="true">/ ${n}</span></label>${b('vwNext','chevRight','下一頁')}<span class="vw-sep wide"></span>
    ${b('vwOut','minus','縮小','wide')}<output id="vwZoom" class="tnum wide" aria-label="縮放比例"></output>${b('vwIn','plus','放大','wide')}${b('vwWidth','fitWidth','符合寬度','wide')}${b('vwWhole','fitPage','符合整頁','wide')}<span class="vw-sep"></span>
    <button id="vwNotes" class="btn btn-ghost" type="button" aria-label="標註" title="標註：打字、螢光筆、簽名">${icon('pen')}<span>標註</span></button>${b('vwFindBtn','search','搜尋（Ctrl+F）')}${b('vwPrint','print','列印（Ctrl+P）','wide')}${b('vwFull','expand','全螢幕')}
    <button id="vwSave" class="btn btn-primary" type="button" hidden>${icon('download',16)}<span>下載</span></button>`;
  t.hidden=false;
  $('#vwSideBtn').onclick=()=>{v.side=!v.side;if(!compact())try{localStorage.setItem('qpdf-side',v.side?'1':'0')}catch{}showSide()};
  $('#vwPrev').onclick=()=>goTo(v.cur-1);
  $('#vwNext').onclick=()=>goTo(v.cur+1);
  $('#vwOut').onclick=()=>step(-1);
  $('#vwIn').onclick=()=>step(1);
  $('#vwWidth').onclick=()=>fit('width');
  $('#vwWhole').onclick=()=>fit('page');
  $('#vwNotes').onclick=()=>notes.isNoting()?notes.close():openNotes();
  $('#vwFindBtn').onclick=openFind;
  $('#vwPrint').onclick=print;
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
  v.root.querySelector('#vwSide').dataset.tab=v.tab;
  v.root.querySelectorAll('.vw-tabs button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===v.tab)));
  for(const [id,t] of [['#vwThumbs','thumbs'],['#vwOutline','outline'],['#vwFind','find'],['#vwNoteList','notes']])v.root.querySelector(id).hidden=v.tab!==t;
  if(on)revealThumb();
}
function showTab(tab){
  v.tab=tab;v.side=true;showSide();
  if(tab==='outline')showOutline();
  if(tab==='notes')showNoteList();
  if(tab==='find')v.root.querySelector('#vwQuery').focus();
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
  notes.finishTyping();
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
    el.style.width=`${Math.round(w*k)}px`;el.style.height=`${H}px`;el.style.setProperty('--total-scale-factor',k);
    y+=H+GAP;
    return top;
  });
  showZoom();notes.refit();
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
// Bring a part of page i on screen (`from`, `to`: parts of its height), if it is not there already.
function reveal(i,from,to){
  const h=sizeOf(i)[1]*zoomAt(i)*CSS,a=v.tops[i]+from*h,b=v.tops[i]+to*h,s=v.scroll;
  if(a<s.scrollTop+12||b>s.scrollTop+s.clientHeight-12)setTop(Math.max(0,a-s.clientHeight/3));
  if(i!==v.cur)setCurrent(i);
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
    if(full)notes.close();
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
  const typing=e.target?.closest?.('input,textarea,select,[contenteditable="true"]');
  if(!typing&&notes.onNoteKey(e)){e.preventDefault();return}
  // These two work from any field: the browser's own would search and print this screen instead.
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey){
    const run={f:openFind,p:print}[e.key.toLowerCase()];
    if(run){e.preventDefault();run();return}
  }
  if(typing)return;
  const mod=e.ctrlKey||e.metaKey,k=e.key,s=v.scroll;
  if(e.altKey)return;
  if(mod){
    if(k.toLowerCase()==='a')selectAll();
    else if(k.toLowerCase()==='c'&&v.all)copyAll();
    else if(k==='+'||k==='=')step(1);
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
  if(at!==undefined)return {page:await look.doc.getPage(at+1),doc:look.doc,turn:0,mirror:'',from:'look'};
  if(isPhoto(p.file))return null;
  const doc=await getPDF(p.file);
  return {page:await doc.getPage(p.sourceIndex+1),doc,turn:p.rotation||0,mirror:p.mirror&&p.mirror!=='none'?p.mirror:'',from:'file'};
}
// From the source page to the page as shown at the size of `vp` (y down), without the mirroring
// that is left to the style sheet: where the 標註 of page i go.
function noteView(i,s,vp){
  if(s.from==='file')return vp.transform;
  const p=look.places[look.index.get(v.pages[i].id)];
  return multiply([vp.width/p.width,0,0,vp.height/p.height,0,0],viewOfPlace(p));
}
function setFrame(i,s){
  const vp=viewport(s,1),flip=mirrorMatrix(vp.width,vp.height,s.mirror||'none');
  return v.frames[i]={from:s.from,W:vp.width,H:vp.height,view:multiply(flip,noteView(i,s,vp))};
}
async function frameOf(i){
  const mine=v,s=await source(i).catch(()=>null);
  return v===mine&&s?setFrame(i,s):null;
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
    const made=await processPages(pages,state.ops,{normalize:state.output.normalize!==false,withOps:opsApply(fmt),photo:photoOptions(state.output),redact:false});
    if(v!==mine)return;
    // Links as the download has them.
    const bytes=await addNavigation(made.bytes,made.places);
    if(v!==mine)return;
    const doc=await openPdf(bytes);
    if(v!==mine){closePdf(doc);return}
    dropLook();
    look.key=key;look.doc=doc;look.places=made.places;look.index=new Map(pages.map((p,i)=>[p.id,i]));
    lookNote();
    // The text may sit elsewhere now (page numbers added, pages cropped).
    v.texts.clear();
    measure();redrawSoon(0);
    if(v.find.query)search(v.find.query,true);
  }catch(e){console.warn(e);if(v===mine){v.lookFailed=true;note(`無法顯示加工後的樣子：${humanError(e)}`,true)}}
}

// ---------- drawing ----------
function observe(){
  const watch=(els,set,root,margin)=>{
    const mine=v,io=new IntersectionObserver(list=>{
      if(v!==mine)return;
      for(const e of list){
        const i=+e.target.dataset.i;
        if(e.isIntersecting)set.add(i);
        else{
          set.delete(i);
          // Text that is selected stays, or copying across many pages would lose the middle.
          if(getSelection()?.containsNode?.(e.target,true)&&!getSelection().isCollapsed)continue;
          if(set===v.near)notes.leavePage(i);
          (e.target.querySelector('.vw-thumb')||e.target).replaceChildren();
          delete e.target.dataset.drawn;delete e.target.dataset.text;
        }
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
  if(thumb)return `${from}|${notesStamp(p)}`;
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
    // On the page itself the fields are inputs (forms-edit.js).
    const p=v.pages[i],mode=fieldMode(p,thumb?undefined:(await pageFields(p.file,p.sourceIndex)).length>0);
    if(v!==mine||job.stopped)return;
    job.task=s.page.render({canvasContext:c.getContext('2d'),viewport:vp,...mode});
    await job.task.promise;
    if(v!==mine)return;
    if(thumb)await drawMarks(c.getContext('2d'),v.pages[i],noteView(i,s,vp),mode);
    else if(mode.annotationMode===2)await drawButtons(c.getContext('2d'),p,noteView(i,s,vp),mode);
    if(v!==mine||!(thumb?v.nearThumbs:v.near).has(i))return;
    const box=thumb?el.querySelector('.vw-thumb'):el;
    if(thumb){c.style.width=`${c.width/dpr}px`;c.style.height=`${c.height/dpr}px`}
    c.setAttribute('aria-hidden','true');
    box.querySelector('canvas,.vw-bad')?.remove();box.prepend(c);
    el.dataset.drawn=want;
    if(!thumb&&el.dataset.text!==s.from)await dressPage(i,el,s,mine).catch(e=>console.warn(e));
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

// ---------- 標註 ----------
function openNotes(){
  if(compact()&&v.side){v.side=false;showSide()}
  if(inFullscreen())document.exitFullscreen().catch(()=>{});
  notes.open();notesChanged();
}
function notesChanged(){
  if(!v)return;
  const b=$('#vwNotes'),on=notes.isNoting();
  b.setAttribute('aria-pressed',String(on));b.classList.toggle('on',on);
  showSaved();pump();
  if(v.side&&v.tab==='notes')showNoteList();
}
// Every 標註 of the document, page after page.
async function showNoteList(){
  const mine=v,box=v.root.querySelector('#vwNoteList'),turn=v.listing={};
  // Where a note sits on its page decides the order.
  for(let i=0;i<mine.pages.length;i++)if(mine.pages[i].notes?.some(n=>n.type!=='field')&&!mine.frames[i]){await frameOf(i);if(v!==mine||mine.listing!==turn)return}
  const list=notes.listNotes(v.pages,v.frames),had=box.contains(document.activeElement)?document.activeElement.dataset.id:null;
  box.innerHTML=list.length?`<p class="hint" role="status">共 ${list.length} 個標註，點一下跳過去</p><ul class="vw-noted">${list.map((n,k)=>`<li><button type="button" data-k="${k}" data-id="${n.id}"><span class="dot" style="--c:${n.color||(n.type==='redact'?'#000':'#1E3A8A')}"></span><span><small>第 ${n.i+1} 頁 · ${NOTE_NAMES[n.type]}</small>${esc(n.text||{sign:'圖片',line:'一條線',arrow:'一個箭頭',box:'框選一個區域',redact:'蓋住一個區域'}[n.type]||'標示一個區域')}</span></button></li>`).join('')}</ul>`
    :'<p class="hint">還沒有標註。按上方的「標註」就可以打字、畫重點或簽名。</p>';
  box.onclick=ev=>{
    const n=list[ev.target.closest('button')?.dataset.k];
    if(!n)return;
    if(compact()){v.side=false;showSide()}
    const H=v.frames[n.i]?.H||1;
    reveal(n.i,n.box?n.box[1]/H:0,n.box?(n.box[1]+n.box[3])/H:.1);
    notes.show(n.i,n.id);
  };
  if(had)box.querySelector(`[data-id="${had}"]`)?.focus({preventScroll:true});
}
// After 復原 / 重做: the same pages only get their notes drawn again, so the place is kept.
async function refresh(){
  const next=keptPages(state.docs),how=p=>[p.id,p.rotation||0,p.mirror||'none'].join();
  if(next.length===v.pages.length&&next.every((p,i)=>how(p)===how(v.pages[i]))){
    v.pages=next;
    v.frames.forEach((f,i)=>{if(f&&v.near.has(i))notes.paint(i)});
    v.near.forEach(i=>forms.paint(i));forms.look();notesChanged();return;
  }
  const was=notes.isNoting();
  await v.ctx.render();
  if(was&&v?.scroll)openNotes();
}

// ---------- text and links on a page ----------
async function dressPage(i,el,s,mine){
  const vp=viewport(s,1),content=await s.page.getTextContent();
  if(v!==mine||!v.near.has(i))return;
  const shell=document.createElement('div'),box=document.createElement('div');
  shell.className='vw-text';if(s.mirror)shell.style.transform=mirrorCss(s.mirror);
  box.className='textLayer';shell.append(box);
  const layer=new window.pdfjsLib.TextLayer({textContentSource:content,container:box,viewport:vp});
  await layer.render();
  const links=s.mirror?null:await linkLayer(i,s,vp).catch(e=>{console.warn(e);return null});
  if(v!==mine||!v.near.has(i))return;
  const end=document.createElement('div');end.className='endOfContent';box.append(end);
  el.querySelectorAll('.vw-text,.vw-links,.vw-marks').forEach(x=>x.remove());
  const marks=document.createElement('div');marks.className='vw-marks';
  el.append(marks,shell);if(links)el.append(links);
  shell.divs=layer.textDivs;
  setFrame(i,s);notes.paint(i);forms.paint(i);
  el.dataset.text=s.from;
  paintMarks(i);
}

const percent=(el,x,y,w,h,W,H)=>{el.style.left=`${x/W*100}%`;el.style.top=`${y/H*100}%`;el.style.width=`${w/W*100}%`;el.style.height=`${h/H*100}%`};
async function linkLayer(i,s,vp){
  const list=(await s.page.getAnnotations()).filter(a=>a.subtype==='Link'?a.dest||a.url:a.subtype==='Text'&&a.contentsObj?.str&&!a.hidden);
  if(!list.length)return null;
  const box=document.createElement('div');box.className='vw-links';
  list.forEach(a=>{
    const [x1,y1]=vp.convertToViewportPoint(a.rect[0],a.rect[1]),[x2,y2]=vp.convertToViewportPoint(a.rect[2],a.rect[3]);
    let el;
    if(a.subtype==='Text'){
      // A 便利貼 that is in the file: the page only shows its icon.
      const text=a.contentsObj.str;
      el=document.createElement('button');el.type='button';el.title=text;el.setAttribute('aria-label',`便利貼：${text}`);
      el.onclick=()=>notes.showCard(i,[Math.min(x1,x2),Math.min(y1,y2),Math.abs(x2-x1),Math.abs(y2-y1)],text);
    }else if(a.url){
      if(!/^(https?|mailto):/i.test(a.url))return;
      el=document.createElement('a');el.href=a.url;el.target='_blank';el.rel='noopener noreferrer';
      el.title=a.url;el.setAttribute('aria-label',`連結：${a.url}`);
    }else{
      el=document.createElement('button');el.type='button';el.title='跳到文件裡的這個位置';el.setAttribute('aria-label','跳到文件裡的位置');
      el.onclick=s.from==='look'?async()=>goTo(await s.doc.getPageIndex(a.dest[0])):()=>goToDest(v.pages[i].file,a.dest);
    }
    percent(el,Math.min(x1,x2),Math.min(y1,y2),Math.abs(x2-x1),Math.abs(y2-y1),vp.width,vp.height);
    box.append(el);
  });
  return box;
}
// Where a destination leads: the page's place in 檢視, or -1 when that page was taken out.
async function destPage(file,dest){
  const doc=await getPDF(file),d=typeof dest==='string'?await doc.getDestination(dest):dest;
  if(!Array.isArray(d))return -1;
  const index=typeof d[0]==='number'?d[0]:await doc.getPageIndex(d[0]);
  return v?v.pages.findIndex(p=>p.file===file&&p.sourceIndex===index):-1;
}
async function goToDest(file,dest){
  let to=-1;
  try{to=await destPage(file,dest)}catch(e){console.warn(e)}
  if(!v)return;
  if(to<0)toast('找不到這個連結要去的頁面，可能已經被刪除或排除');
  else goTo(to);
}

// ---------- selecting and copying ----------
function bindSelection(){
  const mine=v,on=(el,t,f)=>{el.addEventListener(t,f);mine.cleanup.push(()=>el.removeEventListener(t,f))};
  // While selecting, the empty rest of a page takes part, so the selection does not jump about.
  let dragging=false;
  on(v.scroll,'pointerdown',e=>{
    v.all=false;
    // Each press starts afresh; without this, dragging selected text would move it like a file.
    if(e.button===0&&!e.shiftKey&&e.pointerType==='mouse')getSelection().removeAllRanges();
    const layer=e.target.closest?.('.textLayer');
    layer?.classList.add('selecting');
    dragging=!!layer&&e.target!==layer&&e.pointerType==='mouse'&&e.button===0&&!e.target.classList.contains('endOfContent');
  });
  // Over an empty part of a page the selection runs to the nearest text, as in other PDF readers.
  on(v.scroll,'pointermove',e=>{
    if(!dragging||e.target.closest('.textLayer span'))return;
    const sheet=e.target.closest('.vw-page'),layer=sheet?.querySelector('.textLayer'),sel=getSelection();
    if(!layer||!sel.anchorNode)return;
    layer.classList.add('selecting');
    const near=nearestText(layer,e.clientX,e.clientY);
    if(near)sel.extend(near.node,near.offset);
  });
  on(v.scroll,'dragstart',e=>{if(e.target.nodeType===3||e.target.closest?.('.textLayer'))e.preventDefault()});
  const stop=()=>{dragging=false;v?.root.querySelectorAll('.selecting').forEach(x=>x.classList.remove('selecting'))};
  on(document,'pointerup',stop);on(document,'pointercancel',stop);
  on(v.scroll,'copy',e=>{
    const text=getSelection()?.toString();
    if(!text||!e.clipboardData)return;
    e.preventDefault();
    e.clipboardData.setData('text/plain',foldRadicals(text));
  });
}
// The line at (or closest above or below) y, then the piece of it closest to x.
function nearestText(layer,x,y){
  let best=null,score=Infinity;
  for(const s of layer.querySelectorAll('span')){
    const node=s.firstChild;
    if(!node?.length||!node.data.trim())continue;
    const b=s.getBoundingClientRect(),dy=y<b.top?b.top-y:y>b.bottom?y-b.bottom:0,dx=x<b.left?b.left-x:x>b.right?x-b.right:0,d=dy*1000+dx;
    if(d<score){score=d;best={node,offset:x>(b.left+b.right)/2?node.length:0}}
  }
  return best;
}
function selectAll(){
  const drawn=v.sheets.filter(s=>s.querySelector('.textLayer')),sel=getSelection();
  sel.removeAllRanges();
  if(drawn.length){const r=document.createRange();r.setStartBefore(drawn[0].querySelector('.textLayer'));r.setEndAfter(drawn[drawn.length-1].querySelector('.textLayer'));sel.addRange(r)}
  v.all=true;
}
// Ctrl+A then Ctrl+C: every page, also those that are not drawn.
async function copyAll(){
  const mine=v,parts=[];
  if(v.pages.length>20)toast('正在取出文字…');
  for(let i=0;i<mine.pages.length;i++){
    const s=await source(i);
    if(v!==mine)return;
    if(s)parts.push(itemsToText((await s.page.getTextContent()).items));
  }
  const text=parts.filter(Boolean).join('\n\n');
  if(!text)return toast('這份文件沒有文字可以複製，可能是掃描檔');
  toast(await copyText(text)?`已複製全部 ${mine.pages.length} 頁的文字`:'無法複製，請改用「編輯」裡的輸出文字');
}

// ---------- outline ----------
async function showOutline(){
  const mine=v,box=v.root.querySelector('#vwOutline');
  if(box.dataset.done)return;
  box.dataset.done='1';box.innerHTML='<p class="hint">讀取中…</p>';
  const files=[...new Set(v.pages.map(p=>p.file))].filter(f=>!isPhoto(f)),frag=document.createDocumentFragment();
  let any=false;
  for(const file of files){
    let tree=null;
    try{tree=await(await getPDF(file)).getOutline()}catch(e){console.warn(e)}
    if(v!==mine)return;
    if(!tree?.length)continue;
    any=true;
    if(files.length>1){const h=document.createElement('p');h.className='vw-file';h.textContent=file.name;frag.append(h)}
    frag.append(outlineList(file,tree,0));
  }
  if(any)box.replaceChildren(frag);
  else box.innerHTML='<p class="hint">這份 PDF 沒有目錄。</p>';
}
function outlineList(file,items,depth){
  const ul=document.createElement('ul');ul.className='vw-outline';
  for(const it of items){
    const li=document.createElement('li'),b=document.createElement('button');
    b.type='button';b.textContent=foldRadicals(it.title||'').trim()||'（沒有標題）';b.disabled=!it.dest;
    b.onclick=()=>{goToDest(file,it.dest);if(compact()){v.side=false;showSide()}};
    li.append(b);
    if(it.items?.length&&depth<8)li.append(outlineList(file,it.items,depth+1));
    ul.append(li);
  }
  return ul;
}

// ---------- search ----------
const LISTED=300;
function buildFind(){
  const box=v.root.querySelector('#vwFind');
  box.innerHTML=`<div class="vw-query">${icon('search',16)}<input id="vwQuery" type="search" autocomplete="off" spellcheck="false" aria-label="搜尋文件裡的文字" placeholder="搜尋文字"></div>
    <div class="vw-findbar"><span id="vwFound" class="tnum" role="status"></span><button id="vwFindPrev" class="btn btn-ghost btn-icon" type="button" aria-label="上一個" title="上一個（Shift+Enter）" disabled>${icon('chevLeft',16)}</button><button id="vwFindNext" class="btn btn-ghost btn-icon" type="button" aria-label="下一個" title="下一個（Enter）" disabled>${icon('chevRight',16)}</button></div>
    <ol id="vwHits" class="vw-hits"></ol>`;
  const input=box.querySelector('#vwQuery');let timer=0;
  input.oninput=()=>{clearTimeout(timer);const mine=v;timer=setTimeout(()=>{if(v===mine)search(input.value)},220)};
  input.onkeydown=e=>{
    if(e.isComposing)return;
    if(e.key==='Enter'){
      e.preventDefault();clearTimeout(timer);
      if(input.value!==v.find.query)search(input.value);else hop(e.shiftKey?-1:1);
    }else if(e.key==='Escape'){e.preventDefault();clearTimeout(timer);input.value='';search('');v.scroll.focus({preventScroll:true})}
  };
  box.querySelector('#vwFindPrev').onclick=()=>hop(-1);
  box.querySelector('#vwFindNext').onclick=()=>hop(1);
}
function openFind(){
  if(inFullscreen()){document.exitFullscreen().then(()=>setTimeout(()=>v&&openFind(),80)).catch(()=>{});return}
  showTab('find');
  const input=v.root.querySelector('#vwQuery'),picked=getSelection()?.toString().trim();
  if(picked&&picked.length<=60&&!picked.includes('\n')&&picked!==input.value){input.value=foldRadicals(picked);search(input.value)}
  input.select();
}
async function pageText(i){
  if(!v.texts.has(i)){
    const mine=v,s=await source(i);
    if(!s)return null;
    const content=await s.page.getTextContent(),vp=viewport(s,1);
    if(v!==mine)return null;
    const items=content.items.filter(t=>t.str!==undefined),ix=indexPage(items);
    // How far down (and across) the page an item is, to scroll there before the page is drawn.
    ix.place=k=>{const t=items[k].transform,[x,y]=vp.convertToViewportPoint(t[4],t[5]);return [x/vp.width,y/vp.height]};
    v.texts.set(i,ix);
  }
  return v.texts.get(i);
}
async function search(query,stay=false){
  const mine=v,f=v.find,token=++f.token,n=v.pages.length,had=f.at;
  const found=v.root.querySelector('#vwFound'),hits=v.root.querySelector('#vwHits');
  f.query=query;f.list=[];f.at=-1;f.byPage=new Map();
  hits.innerHTML='';hits.scrollTop=0;
  v.near.forEach(paintMarks);updateFound();
  if(!query.trim()){found.textContent='';return}
  let text=false,shown=performance.now();
  for(let i=0;i<n;i++){
    let ix=null;
    try{ix=await pageText(i)}catch(e){console.warn(e)}
    if(v!==mine||f.token!==token)return;
    if(ix?.norm)text=true;
    const got=ix?findInPage(ix,query):[];
    if(got.length){
      f.byPage.set(i,got.map((m,k)=>f.list.length+k));
      for(const m of got){f.list.push({i,m});if(f.list.length<=LISTED)hits.append(hitRow(f.list.length-1,ix))}
      if(v.near.has(i))paintMarks(i);
      // The first result from the page being read onwards.
      if(f.at<0&&i>=v.cur&&!stay)pickHit(f.byPage.get(i)[0]);
    }
    if(performance.now()-shown>120){found.textContent=`搜尋中… ${i+1} / ${n} 頁`;shown=performance.now();await new Promise(r=>setTimeout(r))}
    if(v!==mine||f.token!==token)return;
  }
  f.done=true;
  if(!f.list.length){found.textContent=text?'找不到':'這份文件沒有文字可以搜尋，可能是掃描檔';return}
  if(f.at<0)stay?f.at=Math.min(Math.max(0,had),f.list.length-1):pickHit(0);
  if(f.list.length>LISTED){const li=document.createElement('li');li.className='hint';li.textContent=`只列出前 ${LISTED} 個，其他用「下一個」查看。`;hits.append(li)}
  updateFound();v.near.forEach(paintMarks);
}
function hitRow(k,ix){
  const {i,m}=v.find.list[k],t=snippet(ix,m),li=document.createElement('li');
  li.innerHTML=`<button type="button" data-k="${k}"><small class="tnum">第 ${i+1} 頁</small><span>${esc(t.before)}<mark>${esc(t.match)}</mark>${esc(t.after)}</span></button>`;
  li.firstChild.onclick=()=>{pickHit(k);if(compact()){v.side=false;showSide()}};
  return li;
}
function updateFound(){
  const f=v.find,n=f.list.length,found=v.root.querySelector('#vwFound');
  if(n)found.textContent=f.at>=0?`第 ${f.at+1} 個，共 ${n} 個`:`共 ${n} 個`;
  v.root.querySelector('#vwFindPrev').disabled=v.root.querySelector('#vwFindNext').disabled=!n;
  v.root.querySelectorAll('#vwHits button').forEach(b=>{if(+b.dataset.k===f.at){b.setAttribute('aria-current','true');b.scrollIntoView({block:'nearest'})}else b.removeAttribute('aria-current')});
}
function hop(d){const n=v.find.list.length;if(n)pickHit((v.find.at+d+n)%n)}
function pickHit(k){
  const f=v.find,old=f.list[f.at],hit=f.list[k],ix=v.texts.get(hit.i);
  f.at=k;
  const [x,y]=ix.place(matchParts(ix,hit.m)[0].item),s=v.scroll,[w,h]=sizeOf(hit.i),z=zoomAt(hit.i)*CSS;
  const top=v.tops[hit.i]+y*h*z,seen=top>s.scrollTop+60&&top<s.scrollTop+s.clientHeight-60;
  if(!seen)setTop(top-s.clientHeight*.35);
  if(s.scrollWidth>s.clientWidth+1){const left=(s.scrollWidth-w*z)/2+x*w*z;if(left<s.scrollLeft+20||left>s.scrollLeft+s.clientWidth-80)s.scrollLeft=left-s.clientWidth*.3}
  if(hit.i!==v.cur)setCurrent(hit.i);
  if(old)paintMarks(old.i);
  paintMarks(hit.i);updateFound();
}
// Marks are drawn from where the browser put the text, so they fit whatever the font is.
function paintMarks(i){
  const el=v.sheets[i],box=el.querySelector('.vw-marks'),divs=el.querySelector('.vw-text')?.divs;
  if(!box||!divs)return;
  const f=v.find,ks=f.byPage?.get(i),ix=v.texts.get(i);
  box.replaceChildren();
  if(!ks||!ix)return;
  const page=el.getBoundingClientRect(),r=document.createRange();
  for(const k of ks){
    for(const p of matchParts(ix,f.list[k].m)){
      const node=divs[p.item]?.firstChild;
      if(!node)continue;
      r.setStart(node,Math.min(p.from,node.length));r.setEnd(node,Math.min(p.to,node.length));
      const b=r.getBoundingClientRect(),m=document.createElement('i');
      if(!b.width||!b.height)continue;
      if(k===f.at)m.className='on';
      percent(m,b.left-page.left,b.top-page.top,b.width,b.height,page.width,page.height);
      box.append(m);
    }
  }
}

// ---------- printing ----------
function print(){
  notes.finishTyping();
  const mine=v,shown=withoutHidden(v.pages); // what a black box hides is not printed on other pages either
  printPages(v.pages.length,async i=>{
    if(v!==mine)throw new Error('文件已經關閉');
    // With 加工 (or photos) wait for the finished copy, so paper and download are the same.
    for(let k=0;v===mine&&v.key&&look.key!==v.key&&!v.lookFailed&&k<1200;k++)await new Promise(r=>setTimeout(r,100));
    if(v!==mine)throw new Error('文件已經關閉');
    if(v.key&&look.key!==v.key)throw new Error('加工沒有完成，請先到「編輯」檢查設定');
    const s=await source(i),page=(await shown)[i],mode=fieldMode(page);
    if(v!==mine)throw new Error('文件已經關閉');
    return {page:s.page,base:viewport(s,1),at:scale=>viewport(s,scale),mirror:s.mirror?mirrorCss(s.mirror):'',mode,paint:(g,vp)=>drawMarks(g,page,noteView(i,s,vp),mode)};
  });
}
