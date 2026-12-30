import {$,$$,state,toast,flat,checkpoint,esc,prunePDFCache,getPDF,undo,redo,openPdf,closePdf} from './core.js';
import {icon} from './icons.js';
import {renderOpsPanel} from './panel-ops.js';
import {renderOutputPanel,refreshNotes,FORMAT_SHORT} from './panel-output.js';
import {keptPages,outputGroups,downloadLabel,opsApply,processPages,withMarks} from './pipeline.js';
import {photoOptions,photoPageSize} from './photo.js';
import {multiply} from './pdf-geometry.js';
import {drawNotes,viewOfPlace} from './notes.js';
import {drawMarks,fieldMode} from './forms.js';
import {lookKey,isPhoto,exportDocument,isExporting} from './doc-state.js';

// 整理頁面: the pages of every file, page actions, and the bar with the download button.

let ctx=null,root=null,keysBound=false;
const previewTasks=new Map();
let previewObserver=null;

// Thumbnails show the 加工 (crop, page size, watermark, page numbers): the kept pages are run
// through the same steps as the download, shortly after any change, and drawn from that copy.
const THUMB_LIMIT=200;
const thumbs={key:'',doc:null,map:new Map(),token:0,timer:0};

export const normalizeAngle=a=>((a%360)+360)%360;
export function mirrorCss(mode){return mode==='horizontal'?'scaleX(-1)':mode==='vertical'?'scaleY(-1)':mode==='both'?'scale(-1,-1)':''}

export function mount(app,c){
  ctx=c;
  if(!root||!app.contains(root)){app.innerHTML='';root=build();app.append(root)}
  renderAll();
  if(isExporting()){$('#export').disabled=true;setExportLabel('處理中…')}
  showSeen();
}
export function unmount(){cancelPreviews();dropThumbs();root=null}

// Coming from 檢視: scroll to the page that was being read and point it out until the next action.
function showSeen(){
  const card=state.seenId&&root.querySelector(`.page[data-id="${state.seenId}"]`);
  state.seenId=null;
  if(!card)return;
  card.classList.add('seen');
  card.insertAdjacentHTML('afterbegin','<span class="page-seen">剛才看到這裡</span>');
  card.scrollIntoView({block:'center'});
  const clear=()=>{card.classList.remove('seen');card.querySelector('.page-seen')?.remove();removeEventListener('pointerdown',clear,true);removeEventListener('keydown',clear,true)};
  addEventListener('pointerdown',clear,true);addEventListener('keydown',clear,true);
}

function rerender(){ctx.render()}

function build(){
  const el=document.createElement('div');
  el.className='ws';el.id='ws';
  el.innerHTML=`<div class="ws-body">
    <section class="ws-main" aria-labelledby="pagesTitle">
      <div class="ws-head">
        <div><div class="ws-title"><h2 id="pagesTitle">整理頁面</h2><span id="thumbState" class="chip" aria-live="polite" hidden></span></div><p><span class="for-mouse">點選頁面可以旋轉、刪除或排除；拖曳可以調整順序。</span><span class="for-touch">點一下選取頁面；長按後拖曳可以調整順序。</span></p></div>
        <button id="all" class="btn btn-ghost" type="button">全選</button>
        <button id="add" class="btn btn-secondary" type="button">${icon('plus',16)}加入檔案</button>
        <button id="clear" class="btn btn-ghost" type="button">重新開始</button>
      </div>
      <div id="pages"></div>
      <div id="selbar" class="selbar" role="toolbar" aria-label="頁面操作" hidden>
        <span class="count"><span class="pre">已選 </span><b id="count">0</b> 頁</span>
        <button id="rot" type="button" title="順時針旋轉 90°">${icon('rotate',16)}<span class="label">旋轉</span></button>
        <span class="menu-wrap"><button id="mirror" type="button" aria-haspopup="true" aria-expanded="false" title="鏡像">${icon('flip',16)}<span class="label">鏡像</span><span class="chev">${icon('chevDown',14)}</span></button>
          <span id="mirrorMenu" class="menu" role="menu" hidden>
            <button id="mirrorH" type="button" role="menuitem">水平鏡像</button>
            <button id="mirrorV" type="button" role="menuitem">垂直鏡像</button>
            <button id="mirrorB" type="button" role="menuitem">水平＋垂直</button>
            <button id="mirrorReset" type="button" role="menuitem">取消鏡像</button>
          </span></span>
        <button id="dup" type="button" title="複製">${icon('copy',16)}<span class="label">複製</span></button>
        <button id="exc" type="button" title="排除：保留縮圖但不輸出">${icon('eyeOff',16)}<span class="label">排除</span></button>
        <button id="front" type="button" title="移到最前">${icon('up',16)}<span class="label">移到最前</span></button>
        <button id="back" type="button" title="移到最後">${icon('down',16)}<span class="label">移到最後</span></button>
        <button id="del" class="danger" type="button" title="刪除（Delete 鍵，可復原）">${icon('trash',16)}<span class="label">刪除</span></button>
        <button id="clearSel" class="close" type="button" aria-label="取消選取">${icon('x',16)}</button>
      </div>
    </section>
    <aside class="ws-panel" aria-label="加工與輸出"><div class="ws-panel-inner">
      <section id="opsPanel" class="panel-section"></section>
      <hr class="divider">
      <section id="outPanel" class="panel-section"></section>
    </div></aside>
  </div>
  <footer class="ws-bar">
    <span id="summary" class="summary"></span>
    <div class="ws-bar-actions">
      <button id="sheetOps" class="btn btn-secondary sheet-btn" type="button" aria-haspopup="dialog">加工<span id="sheetOpsCount" class="sheet-count" hidden></span></button>
      <button id="sheetOut" class="btn btn-secondary sheet-btn" type="button" aria-haspopup="dialog"></button>
      <button id="undo" class="btn btn-secondary btn-icon" type="button" aria-label="復原（Ctrl+Z）" title="復原">${icon('undo')}</button>
      <button id="redo" class="btn btn-secondary btn-icon" type="button" aria-label="重做（Ctrl+Shift+Z）" title="重做">${icon('redo')}</button>
      <button id="export" class="btn btn-primary" type="button">${icon('download')}<span id="exportLabel"></span><span class="export-short">下載</span></button>
    </div>
  </footer>
  <dialog id="sheet" class="sheet">
    <div class="sheet-head"><span class="sheet-grip" aria-hidden="true"></span><button class="btn btn-ghost btn-icon sheet-close" type="button" aria-label="關閉">${icon('x')}</button></div>
    <div class="sheet-body"></div>
    <div class="sheet-foot"><button class="btn btn-primary sheet-done" type="button">完成</button></div>
  </dialog>`;
  const on=(id,fn)=>{el.querySelector('#'+id).onclick=fn};
  on('all',toggleSelectAll);
  on('add',()=>ctx.openPicker());
  on('clear',clearAll);
  on('rot',()=>mutate(p=>{p.rotation=normalizeAngle((p.rotation||0)+90)}));
  on('mirror',e=>{e.stopPropagation();toggleMirrorMenu()});
  on('mirrorH',()=>setMirror('horizontal'));
  on('mirrorV',()=>setMirror('vertical'));
  on('mirrorB',()=>setMirror('both'));
  on('mirrorReset',()=>setMirror('none'));
  on('dup',duplicate);
  on('exc',toggleExclude);
  on('front',()=>move(true));
  on('back',()=>move(false));
  on('del',deleteSelected);
  on('clearSel',clearSelection);
  on('undo',()=>undo(rerender));
  on('redo',()=>redo(rerender));
  on('export',doExport);
  on('sheetOps',()=>openSheet('ops'));
  on('sheetOut',()=>openSheet('out'));
  bindSheet(el.querySelector('#sheet'));
  if(!keysBound){
    keysBound=true;
    document.addEventListener('keydown',onKey);
    document.addEventListener('click',e=>{if(!e.target.closest?.('.menu-wrap'))closeMirrorMenu()});
    // Back on a wide screen the panel is shown beside the pages again.
    matchMedia(SHEET_MEDIA).addEventListener?.('change',e=>{if(!e.matches)closeSheet()});
  }
  return el;
}

// ---------- 加工 / 輸出 sheets (phones and tablets) ----------
// Below 1024px the panel is not shown beside the pages; the bar opens it as a sheet instead.
// The panel element itself moves into the sheet and back, so nothing is drawn twice.
const SHEET_MEDIA='(max-width:1023px)';
const sheetMode=()=>matchMedia(SHEET_MEDIA).matches;
function openSheet(which){
  const d=root?.querySelector('#sheet');
  if(!d||!d.isConnected)return;
  if(d.open){if(d.dataset.for===which)return;d.close()}
  const panel=root.querySelector(which==='ops'?'#opsPanel':'#outPanel');
  d.querySelector('.sheet-body').append(panel);
  d.dataset.for=which;
  d.setAttribute('aria-labelledby',which==='ops'?'opsTitle':'outTitle');
  d.showModal();
  d.querySelector('.sheet-body').scrollTop=0;
}
function closeSheet(){const d=root?.querySelector('#sheet');if(d?.open)d.close()}
function bindSheet(d){
  const outside=e=>{const r=d.getBoundingClientRect();return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom};
  let downOutside=false;
  d.addEventListener('pointerdown',e=>{downOutside=e.target===d&&outside(e)});
  d.addEventListener('click',e=>{if(downOutside&&e.target===d&&outside(e))d.close();downOutside=false});
  d.querySelector('.sheet-close').onclick=()=>d.close();
  d.querySelector('.sheet-done').onclick=()=>d.close();
  // Esc first closes the 新增加工 menu, then the sheet.
  let menuOpen=false;
  d.addEventListener('keydown',e=>{if(e.key==='Escape')menuOpen=!!d.querySelector('#opMenu:not([hidden])')});
  d.addEventListener('cancel',e=>{if(menuOpen){e.preventDefault();menuOpen=false;d.querySelector('#addOp')?.focus()}});
  d.addEventListener('close',()=>{
    const inner=root?.querySelector('.ws-panel-inner'),panel=d.querySelector('.sheet-body > section');
    if(inner&&panel){if(panel.id==='opsPanel')inner.prepend(panel);else inner.append(panel)}
    delete d.dataset.for;
  });
}

function renderAll(){renderPages();renderPanels();updateBar();updateSelection()}

function context(){
  const pages=keptPages(state.docs),ids=pages.map(p=>p.id);
  return {pages,ids,selectedIds:ids.filter(id=>state.selected.has(id)),normalize:state.output.normalize!==false,photo:photoOptions(state.output)};
}

function renderPanels(){
  const opsChanged=()=>{updateBar();refreshThumbs();refreshNotes($('#outPanel'))};
  // A task shortcut that adds 加工 opens the 加工 sheet, where the menu of 加工 is.
  if(state.pendingAddOp&&sheetMode())openSheet('ops');
  renderOpsPanel($('#opsPanel'),{context,onChange:opsChanged,applies:opsApply(state.output.fmt)});
  renderOutputPanel($('#outPanel'),{keptCount:()=>keptPages(state.docs).length,hasPhotos,onChange:kind=>{
    if(kind==='fmt')renderOpsPanel($('#opsPanel'),{context,onChange:opsChanged,applies:opsApply(state.output.fmt)});
    refreshGroups();updateBar();
    if(kind==='fmt'||kind==='normalize'||kind==='photoPage')refreshThumbs();
  }});
}

// ---------- thumbnails with 加工 ----------
const hasPhotos=()=>state.docs.some(d=>isPhoto(d.file));
function thumbKey(){
  return keptPages(state.docs).length>THUMB_LIMIT?'':lookKey();
}
// The processed copy of a page, if it is up to date with how the page is turned and mirrored.
function processedEntry(pg){
  const e=thumbs.doc&&pg.keep?thumbs.map.get(pg.id):null;
  return e&&e.rotation===(pg.rotation||0)&&e.mirror===(pg.mirror||'none')?e:null;
}
function dropThumbs(){
  clearTimeout(thumbs.timer);thumbs.token++;
  const old=thumbs.doc;
  thumbs.doc=null;thumbs.map=new Map();thumbs.key='';
  if(old)closePdf(old);
}
function setThumbState(s){
  const el=$('#thumbState');
  if(!el)return;
  el.hidden=!s;
  // Photos on A4 change the thumbnails too, with or without any 加工.
  const what=state.opsOrder.some(t=>t!=='meta'&&state.ops[t]?.on)?'加工':'照片版面';
  el.textContent=s==='busy'?'更新縮圖中…':s==='ready'?`縮圖已套用${what}`:s==='error'?`縮圖暫時無法顯示${what}`:'';
  el.classList.toggle('chip-warn',s==='error');
  el.dataset.state=s;
}
// Returns true when the processed copy was dropped, so the pages must be drawn again.
function syncThumbs(){
  const key=thumbKey();
  if(!key){const had=!!thumbs.doc;clearTimeout(thumbs.timer);if(had)dropThumbs();thumbs.key='';setThumbState('');return had}
  if(key===thumbs.key){clearTimeout(thumbs.timer);setThumbState('ready');return false}
  clearTimeout(thumbs.timer);setThumbState('busy');
  thumbs.timer=setTimeout(()=>buildThumbs(key),350);
  return false;
}
function refreshThumbs(){if(syncThumbs())renderPages()}
async function buildThumbs(key){
  if(key!==thumbKey())return;
  const token=++thumbs.token,kept=keptPages(state.docs);
  try{
    const {bytes,places}=await processPages(kept,state.ops,{normalize:state.output.normalize!==false,total:kept.length,ids:kept.map(p=>p.id),photo:photoOptions(state.output),redact:false});
    if(token!==thumbs.token||key!==thumbKey())return;
    const doc=await openPdf(await withMarks(bytes,places,{values:false}));
    if(token!==thumbs.token||key!==thumbKey()){closePdf(doc);return}
    const old=thumbs.doc;
    thumbs.doc=doc;thumbs.key=key;
    thumbs.map=new Map(kept.map((p,i)=>[p.id,{i,rotation:p.rotation||0,mirror:p.mirror||'none',place:places[i]}]));
    renderPages();
    if(old)closePdf(old);
    setThumbState('ready');
  }catch(e){console.warn(e);if(token===thumbs.token)setThumbState('error')}
}

// "第 n 份" labels while 拆成多個 PDF is chosen.
function groupMap(){
  if(state.output.fmt!=='split')return null;
  const kept=keptPages(state.docs);
  let groups=[];
  try{groups=outputGroups(state.output,kept.length)}catch{return new Map()}
  const map=new Map();
  groups.forEach((g,gi)=>g.forEach(i=>{const id=kept[i]?.id;if(!id)return;map.set(id,[...(map.get(id)||[]),gi+1])}));
  return map;
}
function groupLabel(nums){return nums?.length?`第 ${nums.join('、')} 份`:'不輸出'}
function refreshGroups(){
  const map=groupMap();
  $$('.page').forEach(card=>{
    const chip=card.querySelector('.page-group'),id=card.dataset.id,keep=!card.classList.contains('excluded');
    if(!map||!keep){chip.hidden=true;return}
    const nums=map.get(id);chip.hidden=false;chip.textContent=groupLabel(nums);chip.classList.toggle('odd',!!nums?.length&&nums[0]%2===1);
  });
}

function pageLabel(d,pg,i){return d.file.type==='application/pdf'?`第 ${i+1} 頁`:d.pages.length>1?`照片 ${i+1}`:'照片'}
function mirrorText(m){return m==='horizontal'?'水平鏡像':m==='vertical'?'垂直鏡像':m==='both'?'雙向鏡像':''}

function renderPages(){
  cancelPreviews();
  const box=$('#pages');
  if(!box)return;
  if(thumbs.doc&&!thumbKey())dropThumbs();
  const map=groupMap();
  box.innerHTML=state.docs.map((d,di)=>{
    const isPdf=d.file.type==='application/pdf',count=isPdf?`${d.pages.length} 頁`:`${d.pages.length} 張`;
    return `<section class="doc" aria-label="${esc(d.file.name)}">
      <div class="doc-head"><span class="doc-name">${esc(d.file.name)}</span><span class="doc-count">${count}</span>
        <div class="doc-actions">
          <button class="btn btn-ghost btn-sm file-up" type="button" data-di="${di}" ${di===0?'disabled':''}>上移</button>
          <button class="btn btn-ghost btn-sm file-down" type="button" data-di="${di}" ${di===state.docs.length-1?'disabled':''}>下移</button>
          <button class="btn btn-danger btn-sm file-remove" type="button" data-di="${di}">移除檔案</button>
        </div></div>
      <div class="page-grid" data-doc="${di}">${d.pages.map((pg,i)=>{
        const label=pageLabel(d,pg,i),rot=normalizeAngle(pg.rotation||0),mir=pg.mirror&&pg.mirror!=='none'?pg.mirror:'';
        const sel=state.selected.has(pg.id),nums=map?.get(pg.id),showGroup=map&&pg.keep,proc=!!processedEntry(pg);
        // The name read out is the text on the tile (第 n 份, 第 n 頁, the badges), so it is the
        // same as what people see and can say to voice control.
        return `<div class="page${sel?' selected':''}${pg.keep?'':' excluded'}" data-id="${pg.id}" role="button" tabindex="0" aria-pressed="${sel}">
          <span class="page-group${nums?.length&&nums[0]%2===1?' odd':''}"${showGroup?'':' hidden'}>${showGroup?groupLabel(nums):''}</span>
          <span class="page-check">${icon('check',14)}</span>
          <div class="page-thumb"><canvas data-di="${di}" data-pi="${i}"${proc?' data-proc="1"':mir?` style="transform:${mirrorCss(mir)}"`:''}></canvas></div>
          <div class="page-label">${label}${rot?` <span class="badge">${rot}°</span>`:''}${mir?` <span class="badge">${mirrorText(mir)}</span>`:''}${pg.keep?'':' <span class="badge badge-warn">已排除</span>'}</div>
        </div>`;
      }).join('')}</div>
    </section>`;
  }).join('');
  box.querySelectorAll('.file-up').forEach(b=>b.onclick=()=>moveFile(+b.dataset.di,-1));
  box.querySelectorAll('.file-down').forEach(b=>b.onclick=()=>moveFile(+b.dataset.di,1));
  box.querySelectorAll('.file-remove').forEach(b=>b.onclick=()=>removeFile(+b.dataset.di));
  box.querySelectorAll('.page').forEach(card=>{
    card.onclick=ev=>selectCard(card,ev);
    card.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();selectCard(card,ev)}};
  });
  const canvases=[...box.querySelectorAll('canvas')];
  const draw=c=>preview(state.docs[+c.dataset.di]?.pages[+c.dataset.pi],c);
  if('IntersectionObserver'in window){
    previewObserver=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting){draw(entry.target);previewObserver?.unobserve(entry.target)}}},{rootMargin:'600px 0px'});
    canvases.forEach(c=>previewObserver.observe(c));
  }else canvases.forEach(draw);
  bindSorting();
  syncThumbs();
}

function selectCard(card,ev){
  const id=card.dataset.id;
  if(ev.shiftKey&&state.last){
    const cards=$$('.page'),a=cards.findIndex(x=>x.dataset.id===state.last),b=cards.findIndex(x=>x.dataset.id===id);
    if(a>=0&&b>=0)cards.slice(Math.min(a,b),Math.max(a,b)+1).forEach(x=>state.selected.add(x.dataset.id));
  }else if(state.selected.has(id))state.selected.delete(id);
  else state.selected.add(id);
  state.last=id;
  updateSelection();
}

function updateSelection(){
  $$('.page').forEach(e=>{const on=state.selected.has(e.dataset.id);e.classList.toggle('selected',on);e.setAttribute('aria-pressed',String(on))});
  const n=state.selected.size,bar=$('#selbar');
  if(bar){bar.hidden=!n;$('#count').textContent=n}
  if(!n)closeMirrorMenu();
  const chosen=flat().filter(x=>state.selected.has(x.p.id)),allExcluded=chosen.length&&chosen.every(x=>!x.p.keep);
  const exc=$('#exc');
  if(exc){exc.innerHTML=`${icon(allExcluded?'eye':'eyeOff',16)}<span class="label">${allExcluded?'恢復':'排除'}</span>`;exc.title=allExcluded?'恢復：重新輸出這些頁面':'排除：保留縮圖但不輸出'}
  const all=$('#all'),total=flat().length;
  if(all)all.textContent=n&&n===total?'取消全選':'全選';
  updateSummary();
}

function updateSummary(){
  const list=flat(),kept=list.filter(x=>x.p.keep).length,n=state.selected.size,s=$('#summary');
  if(s)s.textContent=`${state.docs.length} 個檔案 · ${list.length} 頁 · ${kept} 頁會輸出${n?` · 已選 ${n} 頁`:''}`;
}

function updateBar(){
  updateSummary();
  const kept=keptPages(state.docs).length;
  let groups=0,bad=false;
  if(state.output.fmt==='split'){try{groups=outputGroups(state.output,kept).filter(g=>g.length).length}catch{bad=true}}
  const btn=$('#export');
  if(btn&&!isExporting()){
    // Only the label text changes: replacing the button's content between mousedown and mouseup
    // (e.g. a number field committing on blur) would swallow the click.
    setExportLabel(downloadLabel(state.output,{count:kept,groups}));
    btn.disabled=!kept||bad;
    btn.title=!kept?'所有頁面都被排除了':bad?'拆分範圍有誤':'';
  }
  const u=$('#undo'),r=$('#redo');
  if(u)u.disabled=!state.undo.length;
  if(r)r.disabled=!state.redo.length;
  const on=state.opsOrder.filter(t=>state.ops[t]?.on).length,c=$('#sheetOpsCount'),so=$('#sheetOps'),out=$('#sheetOut');
  if(c){c.hidden=!on;c.textContent=on||''}
  if(so)so.setAttribute('aria-label',on?`加工（${on} 項開啟）`:'加工');
  if(out){const t=`輸出：${FORMAT_SHORT[state.output.fmt]||'PDF'}`;if(out.textContent!==t)out.textContent=t}
}

function setExportLabel(text){const s=$('#exportLabel');if(s&&s.textContent!==text)s.textContent=text}

function mutate(fn){
  if(!state.selected.size)return toast('請先點選頁面');
  checkpoint();
  flat().forEach(x=>{if(state.selected.has(x.p.id))fn(x.p)});
  closeMirrorMenu();
  // Excluding pages changes the page count that 加工 summaries and the split hint show.
  renderPages();renderPanels();updateBar();updateSelection();
}
function setMirror(mode){mutate(p=>{p.mirror=mode})}
function toggleExclude(){
  const chosen=flat().filter(x=>state.selected.has(x.p.id)),restore=chosen.length&&chosen.every(x=>!x.p.keep);
  mutate(p=>{p.keep=restore});
  toast(restore?'已恢復，這些頁面會輸出':'已排除：縮圖保留，但不會輸出');
}
function duplicate(){
  if(!state.selected.size)return toast('請先點選頁面');
  checkpoint();
  state.docs.forEach(d=>{const add=d.pages.filter(p=>state.selected.has(p.id)).map(p=>({...p,id:'p'+(++state.seq)}));d.pages.push(...add)});
  renderPages();renderPanels();updateBar();updateSelection();
}
function move(toFront){
  if(!state.selected.size)return toast('請先點選頁面');
  checkpoint();
  const chosen=new Set(state.selected);
  state.docs.forEach(d=>{const a=d.pages.filter(p=>chosen.has(p.id)),b=d.pages.filter(p=>!chosen.has(p.id));d.pages=toFront?[...a,...b]:[...b,...a]});
  renderPages();updateBar();updateSelection();
}
// Delete the selected pages (undoable). A file left with no pages leaves the workspace.
function deleteSelected(){
  if(!state.selected.size)return toast('請先點選頁面');
  checkpoint();
  const n=state.selected.size;
  state.docs.forEach(d=>{d.pages=d.pages.filter(p=>!state.selected.has(p.id))});
  state.docs=state.docs.filter(d=>d.pages.length);
  state.selected.clear();state.last=null;prunePDFCache();
  toast(`已刪除 ${n} 頁（可以按「復原」還原）`);
  if(!state.docs.length)return rerender();
  renderAll();
}
function toggleSelectAll(){
  const ids=flat().map(x=>x.p.id);
  if(state.selected.size===ids.length)state.selected.clear();else ids.forEach(id=>state.selected.add(id));
  updateSelection();
}
function clearSelection(){state.selected.clear();updateSelection()}
function clearAll(){
  checkpoint();
  state.docs=[];state.selected.clear();prunePDFCache();
  toast('已清空工作台（可以按 Ctrl+Z 復原）');
  rerender();
}
function moveFile(di,delta){
  const ni=di+delta;
  if(ni<0||ni>=state.docs.length)return;
  checkpoint();
  const [d]=state.docs.splice(di,1);state.docs.splice(ni,0,d);
  renderAll();
}
function removeFile(di){
  if(!state.docs[di])return;
  checkpoint();
  const name=state.docs[di].file.name;
  state.docs.splice(di,1);state.selected.clear();prunePDFCache();
  toast(`已移除「${name}」（可以按「復原」還原）`);
  if(!state.docs.length)return rerender();
  renderAll();
}

function toggleMirrorMenu(){const m=$('#mirrorMenu');if(!m)return;m.hidden=!m.hidden;$('#mirror').setAttribute('aria-expanded',String(!m.hidden))}
function closeMirrorMenu(){const m=$('#mirrorMenu');if(m&&!m.hidden){m.hidden=true;$('#mirror')?.setAttribute('aria-expanded','false')}}

function onKey(e){
  if(!state.docs.length||!root?.isConnected)return;
  if(document.querySelector('dialog[open]'))return;
  if(e.target?.closest?.('input,textarea,select,[contenteditable="true"]'))return;
  const mod=e.ctrlKey||e.metaKey,k=e.key.toLowerCase();
  if(mod&&k==='z'){e.preventDefault();(e.shiftKey?redo:undo)(rerender);return}
  if(mod&&k==='y'){e.preventDefault();redo(rerender);return}
  if(mod&&k==='a'){e.preventDefault();flat().forEach(x=>state.selected.add(x.p.id));updateSelection();return}
  if(k==='escape'){if(state.selected.size){clearSelection()}closeMirrorMenu();return}
  if((e.key==='Delete'||e.key==='Backspace')&&state.selected.size){e.preventDefault();deleteSelected()}
}

function bindSorting(){
  if(!window.Sortable)return;
  $$('.page-grid').forEach(grid=>{Sortable.create(grid,{animation:150,ghostClass:'sortable-ghost',delay:220,delayOnTouchOnly:true,group:{name:'pdf-pages',pull:true,put:true},onStart:()=>checkpoint(),onEnd:syncFromDOM})});
}
function syncFromDOM(){
  const all=new Map();
  state.docs.forEach(d=>d.pages.forEach(pg=>all.set(pg.id,pg)));
  $$('.page-grid').forEach(grid=>{state.docs[+grid.dataset.doc].pages=[...grid.querySelectorAll('.page')].map(e=>all.get(e.dataset.id)).filter(Boolean)});
  state.docs=state.docs.filter(d=>d.pages.length);
  renderAll();
}

function cancelPreviews(){
  for(const task of previewTasks.values()){try{task?.cancel?.()}catch{}}
  previewTasks.clear();previewObserver?.disconnect();previewObserver=null;
}
async function preview(pg,c){
  if(!pg)return;
  let renderTask;
  try{
    const mode=fieldMode(pg),file=pg.file,proc=c.dataset.proc?processedEntry(pg):null;
    if(proc){
      // Already turned and mirrored in the processed copy.
      const page=await thumbs.doc.getPage(proc.i+1),v=page.getViewport({scale:.4});
      if(!c.isConnected)return;
      c.width=v.width;c.height=v.height;
      renderTask=page.render({canvasContext:c.getContext('2d'),viewport:v,...mode});
      previewTasks.set(c,renderTask);
      await renderTask.promise;page.cleanup?.();
      const at=proc.place;
      await drawMarks(c.getContext('2d'),pg,multiply([v.width/at.width,0,0,v.height/at.height,0,0],viewOfPlace(at)),mode);
    }else if(file.type==='application/pdf'){
      const d=await getPDF(file),page=await d.getPage(pg.sourceIndex+1),v=page.getViewport({scale:.4,rotation:(page.rotate+(pg.rotation||0))%360});
      if(!c.isConnected)return;
      c.width=v.width;c.height=v.height;
      renderTask=page.render({canvasContext:c.getContext('2d'),viewport:v,...mode});
      previewTasks.set(c,renderTask);
      await renderTask.promise;page.cleanup?.();
      await drawMarks(c.getContext('2d'),pg,v.transform,mode);
    }else{
      const u=URL.createObjectURL(file),img=new Image();
      previewTasks.set(c,{cancel(){img.onload=null;img.src=''}});
      img.onload=()=>{try{if(c.isConnected){const s=Math.min(1,400/Math.max(img.width,img.height)),w=img.width*s,h=img.height*s,r=normalizeAngle(pg.rotation||0),q=r===90||r===270,g=c.getContext('2d');c.width=q?h:w;c.height=q?w:h;g.translate(c.width/2,c.height/2);g.rotate(r*Math.PI/180);g.drawImage(img,-w/2,-h/2,w,h);const p=photoPageSize(img.width,img.height);drawNotes(g,pg.notes,[w/p.width,0,0,-h/p.height,-w/2,h/2])}}finally{URL.revokeObjectURL(u);previewTasks.delete(c)}};
      img.onerror=()=>{URL.revokeObjectURL(u);previewTasks.delete(c)};
      img.src=u;
    }
  }catch(e){if(e?.name!=='RenderingCancelledException'&&e?.name!=='AbortError')console.warn(e)}
  finally{if(renderTask&&previewTasks.get(c)===renderTask)previewTasks.delete(c)}
}

async function doExport(){
  const btn=$('#export');
  await exportDocument({onProgress:setExportLabel,onStart(){btn.disabled=true;btn.setAttribute('aria-busy','true');setExportLabel('處理中…')}});
  if(isExporting())return;
  btn.removeAttribute('aria-busy');updateBar();
}
