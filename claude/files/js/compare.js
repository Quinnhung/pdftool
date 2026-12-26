import {$,esc,toast,humanError,openPdf,closePdf,pick} from './core.js';
import {icon} from './icons.js';
import {saveFile} from './save-file.js';
import {IGNORE} from './compare-core.js';
import {KIND,IGNORED,countKinds,makeXlsx,xlsxName} from './compare-xlsx.js';
import workerUrl from './compare-worker.js?worker&url';

// 比較兩份 PDF: choose the old and the new one, then the list of differences beside both files.
// Has nothing to do with the documents of the workspace.

const HINTS={header:'版次、日期、第幾頁',space:'排版重排、換行位置不同',width:'「，」和「,」、「１」和「1」',letters:'ISO 和 iso'};
const SIDE={old:'舊版',new:'新版'};
const CSS=96/72,GAP=14,PAD=14,LINE=.35,MAX_PIXELS=16e6,ZOOMS=[1,1.25,1.5,2,2.5,3];
const narrow=()=>matchMedia('(max-width:1023px)').matches;

let c=null; // all there is to know about the open screen; null when it is closed
export const warm=()=>fetch(workerUrl).then(()=>{},()=>{});

export function mount(app,{leave}){
  c={app,leave,slots:{old:null,new:null},ignore:{...IGNORE},result:null,at:0,filter:'all',panes:null,zoom:0,sync:true,side:'new',show:'list'};
  addEventListener('resize',onResize);
  document.addEventListener('pointerdown',closeSettings);
  document.addEventListener('keydown',onKey);
  renderPick();
}
export function unmount(){
  if(!c)return;
  stopWork();dropPanes();
  for(const s of Object.values(c.slots))s?.close();
  removeEventListener('resize',onResize);
  document.removeEventListener('pointerdown',closeSettings);
  document.removeEventListener('keydown',onKey);
  c.app.innerHTML='';c=null;
}

// ---------- choosing the files ----------
const ignoreBoxes=()=>Object.keys(IGNORED).map(k=>`<label><input type="checkbox" data-ignore="${k}"${c.ignore[k]?' checked':''}><span>${IGNORED[k]}<small>${HINTS[k]}</small></span></label>`).join('');
function renderPick(){
  c.app.innerHTML=`<section class="cmp-pick" aria-labelledby="cmpTitle">
    <div class="cmp-pick-head"><button id="cmpHome" class="btn btn-secondary" type="button">${icon('chevLeft',16)}回首頁</button><div><h2 id="cmpTitle" tabindex="-1">比較兩份 PDF</h2><p>放進舊版和新版，逐字比較文字，列出哪裡被增加、刪除或修改。</p></div></div>
    <div class="cmp-slots"><section class="cmp-slot" data-slot="old" aria-label="舊版"></section><button id="cmpSwap" class="cmp-swap" type="button" aria-label="舊版和新版對調" title="舊版和新版對調">${icon('swap',20)}</button><section class="cmp-slot" data-slot="new" aria-label="新版"></section></div>
    <fieldset class="cmp-ignore"><legend>比較時忽略</legend><div>${ignoreBoxes()}</div></fieldset>
    <div class="cmp-go"><button id="cmpStart" class="btn btn-primary" type="button">${icon('compare')}開始比較</button><span id="cmpHint" role="status"></span></div>
    <ul class="cmp-notes"><li>只比較文字。掃描檔（只有影像、沒有文字）無法比較。</li><li>有密碼的 PDF 會先請你輸入密碼。</li><li>檔案只在這台裝置上處理，不會上傳。</li></ul>
  </section>`;
  $('#cmpHome').onclick=c.leave;
  $('#cmpSwap').onclick=()=>{const s=c.slots;[s.old,s.new]=[s.new,s.old];paintSlot('old');paintSlot('new');paintReady()};
  $('#cmpStart').onclick=()=>run();
  c.app.querySelectorAll('[data-ignore]').forEach(b=>b.onchange=()=>{c.ignore[b.dataset.ignore]=b.checked});
  for(const el of c.app.querySelectorAll('.cmp-slot')){
    let depth=0;
    el.addEventListener('dragenter',()=>{depth++;el.classList.add('over')});
    el.addEventListener('dragleave',()=>{if(--depth<=0){depth=0;el.classList.remove('over')}});
    el.addEventListener('drop',()=>{depth=0;el.classList.remove('over')});
  }
  paintSlot('old');paintSlot('new');paintReady();
  $('#cmpTitle').focus({preventScroll:true});
}
const list=pages=>{const out=[];for(const p of pages){const l=out[out.length-1];if(l&&l[1]===p-1)l[1]=p;else out.push([p,p])}const s=out.slice(0,6).map(([a,b])=>a===b?a:`${a}–${b}`).join('、');return out.length>6?s+' 等':s};
function slotNote(s){
  if(!s.pages)return ['正在讀取文字…'];
  if(s.blank.length===s.pages.length)return [`${s.pages.length} 頁`,'這份看起來是掃描檔，沒有文字可以比較。'];
  if(s.blank.length)return [`${s.pages.length} 頁 · 有文字可以比較`,`第 ${list(s.blank)} 頁沒有文字，不會列入比較。`];
  return [`${s.pages.length} 頁 · 有文字可以比較`];
}
function paintSlot(id){
  const el=c.app.querySelector(`.cmp-slot[data-slot=${id}]`),s=c.slots[id];
  if(!el)return;
  if(!s){
    el.innerHTML=`<span class="cmp-side ${id}">${SIDE[id]}</span><button class="cmp-drop" type="button"><span class="dropzone-icon">${icon('upload',24)}</span><strong>拖放${SIDE[id]} PDF 到這裡</strong><span>或 <em>點擊選擇檔案</em></span></button>`;
    el.querySelector('button').onclick=()=>choose(id);
    return;
  }
  const [note,warn]=slotNote(s);
  el.innerHTML=`<span class="cmp-side ${id}">${SIDE[id]}</span><div class="cmp-file"><span class="cmp-thumb" aria-hidden="true"></span><span class="cmp-file-text"><b>${esc(s.file.name)}</b><span>${note}</span>${warn?`<span class="cmp-warn">${warn}</span>`:''}</span><button class="btn btn-secondary" type="button" aria-label="更換${SIDE[id]}">更換</button></div>`;
  el.querySelector('button').onclick=()=>choose(id);
  if(s.thumb)el.querySelector('.cmp-thumb').append(s.thumb);
}
const usable=s=>!!s?.pages&&s.blank.length<s.pages.length;
function paintReady(){
  const {old:a,new:b}=c.slots,ready=usable(a)&&usable(b),start=$('#cmpStart'),hint=$('#cmpHint');
  if(!start)return;
  start.disabled=!ready;$('#cmpSwap').disabled=!a&&!b;
  const many=ready&&a.pages.length+b.pages.length>600;
  hint.textContent=ready?`舊版 ${a.pages.length} 頁、新版 ${b.pages.length} 頁${many?'，頁數較多，會需要一會兒。':'。'}`:!a&&!b?'先放進舊版和新版。':!a||!b?'再放進另一份就可以開始。':a.pages&&b.pages?'沒有文字的檔案無法比較，請更換。':'正在讀取文字…';
}
const choose=id=>pick(false,'application/pdf,.pdf',files=>c&&put(id,files[0]));
// Files dropped anywhere on the screen. Two at once: the first one is the old version.
export function drop(files,target){
  if(!c||c.result)return c&&toast('要換檔案，請先按「重新選檔」');
  const id=target?.closest?.('.cmp-slot')?.dataset.slot;
  if(files.length>=2){put('old',files[0]);put('new',files[1]);return}
  put(id||(c.slots.old?'new':'old'),files[0]);
}
async function put(id,file){
  if(!file)return;
  if(file.type!=='application/pdf'&&!/\.pdf$/i.test(file.name)){toast('只能比較 PDF 檔案',{kind:'error'});return}
  const mine=c,s={file,doc:null,pages:null,blank:[],gone:false,close(){this.gone=true;closePdf(this.doc);this.doc=null}};
  // The old choice stays until the new file could be opened.
  try{s.doc=await openPdf(new Uint8Array(await file.arrayBuffer()),{name:file.name})}
  catch(e){console.warn(e);if(c===mine)toast(`無法開啟「${file.name}」：${humanError(e)}`,{kind:'error'});return}
  if(c!==mine||c.result){s.close();return}
  c.slots[id]?.close();c.slots[id]=s;
  paintSlot(id);paintReady();
  const where=()=>c===mine&&!s.gone&&Object.keys(c.slots).find(k=>c.slots[k]===s);
  const repaint=()=>{const k=where();if(k&&!c.result){paintSlot(k);paintReady()}};
  thumbnail(s).then(repaint,e=>console.warn(e));
  try{
    const pages=[];
    for(let i=1;i<=s.doc.numPages;i++){pages.push(await readPage(s.doc,i));if(s.gone)return}
    s.blank=pages.flatMap((p,i)=>p.items.some(x=>x.s.trim())?[]:[i+1]);s.pages=pages;repaint();
  }catch(e){
    if(s.gone)return;
    console.error(e);const k=where();if(k){c.slots[k].close();c.slots[k]=null;paintSlot(k);paintReady()}
    toast(`無法讀取「${file.name}」的文字：${humanError(e)}`,{kind:'error'});
  }
}
async function readPage(doc,n){
  const page=await doc.getPage(n),{items}=await page.getTextContent(),vp=page.getViewport({scale:1});
  // The same pieces, in the same order, as the boxes of pdf.js' text layer.
  return {w:vp.width,h:vp.height,items:items.filter(i=>i.str!==undefined).map(i=>{
    const [x,y]=vp.convertToViewportPoint(i.transform[4],i.transform[5]);
    return {s:i.str,x,y,size:Math.hypot(i.transform[2],i.transform[3])||10,eol:!!i.hasEOL};
  })};
}
async function thumbnail(s){
  const page=await s.doc.getPage(1),b=page.getViewport({scale:1}),vp=page.getViewport({scale:Math.min(144/b.width,200/b.height)}),el=document.createElement('canvas');
  el.width=Math.ceil(vp.width);el.height=Math.ceil(vp.height);
  await page.render({canvasContext:el.getContext('2d'),viewport:vp}).promise;
  s.thumb=el;
}

// ---------- comparing ----------
function stopWork(){c.work?.terminate();c.work=null}
function work(onProgress){return new Promise((resolve,reject)=>{
  stopWork();
  const w=c.work=new Worker(workerUrl,{type:'module'});
  w.onmessage=({data})=>{if(data.progress!==undefined)return onProgress(data.progress);w.terminate();if(data.error)reject(new Error(data.error));else resolve(data.done)};
  w.onerror=e=>{w.terminate();reject(new Error(e.message||'比較程式無法啟動'))};
  w.postMessage({old:c.slots.old.pages,new:c.slots.new.pages,ignore:c.ignore});
})}
async function run(){
  const mine=c,again=!!c.result,b=$('#cmpStart'),hint=$(again?'#cmpBusy':'#cmpHint');
  if(b){b.disabled=true;b.setAttribute('aria-busy','true');$('#cmpSwap').disabled=true;c.app.querySelectorAll('.cmp-slot button,[data-ignore]').forEach(x=>x.disabled=true)}
  hint.textContent='正在比較…';
  try{
    const r=await work(p=>{hint.textContent=`正在比較… ${Math.round(p*100)}%`});
    if(c!==mine)return;
    c.result=r;c.at=0;c.filter='all';c.time=new Date();c.show='list';
    if(again){hint.textContent='';paintSummary();paintList();markAll();buildTrack();if(r.changes.length&&!narrow())go(0)}
    else renderResult();
  }catch(e){
    if(c!==mine)return;
    console.error(e);toast(`比較失敗：${humanError(e)}`,{kind:'error'});
    if(again)hint.textContent='';else renderPick();
  }
}

// ---------- the result ----------
const chip=k=>`<span class="cmp-chip ${k}">${KIND[k]}</span>`;
function renderResult(){
  c.zoom=narrow()?2:0;
  const file=id=>`${SIDE[id]} <b>${esc(c.slots[id].file.name)}</b>（${c.slots[id].pages.length} 頁）`;
  c.app.innerHTML=`<section class="cmp" data-show="list" data-side="new" aria-labelledby="cmpTitle">
    <div class="cmp-top"><button id="cmpBack" class="btn btn-secondary" type="button">${icon('chevLeft',16)}重新選檔</button>
      <div class="cmp-names"><h2 id="cmpTitle" tabindex="-1">比較結果</h2><p>${file('old')} → ${file('new')}</p></div>
      <div id="cmpSum" class="cmp-sum" role="status"></div><span id="cmpBusy" class="cmp-busy" role="status"></span>
      <div class="cmp-set"><button id="cmpSet" class="btn btn-secondary" type="button" aria-expanded="false" aria-controls="cmpSetBox">${icon('tune',16)}比較設定</button><div id="cmpSetBox" class="cmp-set-box" role="group" aria-label="比較時忽略" hidden><b>比較時忽略</b>${ignoreBoxes()}<small>改了設定會重新比較。</small></div></div>
      <button id="cmpSave" class="btn btn-primary" type="button">${icon('download',16)}下載差異清單（Excel）</button></div>
    <div class="cmp-body">
      <aside class="cmp-side-list" aria-label="差異清單"><div id="cmpFilter" class="seg cmp-filter" role="radiogroup" aria-label="只看哪一種"></div><ol id="cmpList" class="cmp-list" tabindex="-1"></ol><p id="cmpFoot" class="cmp-foot"></p></aside>
      <main class="cmp-main"><div class="cmp-bar"><button id="cmpList2" class="btn btn-ghost btn-icon cmp-only-narrow" type="button" aria-label="回到差異清單">${icon('chevLeft',20)}</button><span id="cmpAt" class="cmp-at" role="status"></span>
        <span class="cmp-step"><button id="cmpPrev" class="btn btn-secondary" type="button">${icon('chevUp',16)}上一處</button><button id="cmpNext" class="btn btn-secondary" type="button">${icon('chevDown',16)}下一處</button></span>
        <span class="cmp-zoom"><button id="cmpOut" class="btn btn-ghost btn-icon" type="button" aria-label="縮小">${icon('minus',16)}</button><button id="cmpIn" class="btn btn-ghost btn-icon" type="button" aria-label="放大">${icon('plus',16)}</button></span>
        <label class="cmp-sync"><input id="cmpSync" type="checkbox"${c.sync?' checked':''}>兩邊一起捲動</label></div>
        <div class="seg cmp-sides cmp-only-narrow" role="radiogroup" aria-label="看哪一版">${['old','new'].map(id=>`<label><input class="vh" type="radio" name="cmpSide" value="${id}"${id===c.side?' checked':''}><span data-side-name="${id}">${SIDE[id]}</span></label>`).join('')}</div>
        <div class="cmp-panes">${['old','new'].map(id=>`<section class="cmp-pane" data-pane="${id}" aria-label="${SIDE[id]}"><div class="cmp-pane-head"><span class="cmp-tag ${id}">${SIDE[id]}</span><span data-where="${id}"></span></div><div class="cmp-scroll" tabindex="0" role="region" aria-label="${SIDE[id]}的頁面"><div class="cmp-pages"></div></div></section>`).join('')}</div>
        <div id="cmpWords" class="cmp-words cmp-only-narrow"></div>
        <p class="cmp-foot cmp-only-wide">刪除的字：紅底加刪除線。新增的字：綠底加底線。變淡的字是已忽略的頁首、頁尾和頁碼。</p></main>
    </div></section>`;
  $('#cmpBack').onclick=()=>{stopWork();dropPanes();c.result=null;renderPick()};
  $('#cmpSet').onclick=()=>{const b=$('#cmpSetBox');b.hidden=!b.hidden;$('#cmpSet').setAttribute('aria-expanded',String(!b.hidden))};
  c.app.querySelectorAll('[data-ignore]').forEach(b=>b.onchange=()=>{c.ignore[b.dataset.ignore]=b.checked;run()});
  $('#cmpSave').onclick=save;
  $('#cmpPrev').onclick=()=>step(-1);$('#cmpNext').onclick=()=>step(1);
  $('#cmpList2').onclick=()=>{show('list');c.app.querySelector('.cmp-item[aria-current=true]')?.focus()};
  $('#cmpOut').onclick=()=>zoom(-1);$('#cmpIn').onclick=()=>zoom(1);
  $('#cmpSync').onchange=e=>{c.sync=e.target.checked;if(c.sync)follow(c.panes.old,c.panes.new)};
  c.app.querySelectorAll('[name=cmpSide]').forEach(r=>r.onchange=()=>{c.side=r.value;c.app.querySelector('.cmp').dataset.side=c.side;layoutAll();reveal()});
  makePanes();paintSummary();paintList();layoutAll();
  $('#cmpTitle').focus({preventScroll:true});
  if(c.result.changes.length&&!narrow())go(0);else paintAt();
  scrollTo(0,0);
}
function paintSummary(){
  const {changes,alike}=c.result,n=countKinds(changes);
  $('#cmpSum').innerHTML=changes.length?`<span>共 <b>${changes.length}</b> 處</span>${['mod','add','del'].map(k=>`<span class="cmp-chip ${k}">${KIND[k]} ${n[k]}</span>`).join('')}`:'<b>沒有差異</b>';
  $('#cmpSave').disabled=!changes.length;
  $('#cmpFilter').innerHTML=[['all',`全部 ${changes.length}`],...['mod','add','del'].map(k=>[k,`${KIND[k]} ${n[k]}`])].map(([k,t])=>`<label><input class="vh" type="radio" name="cmpFilter" value="${k}"${k===c.filter?' checked':''}><span>${t}</span></label>`).join('');
  $('#cmpFilter').querySelectorAll('input').forEach(r=>r.onchange=()=>{c.filter=r.value;paintList();if(!shown().some(x=>x===c.at)&&shown().length&&!narrow())go(shown()[0]);else paintAt()});
  const on=Object.keys(IGNORED).filter(k=>c.ignore[k]),blank=['old','new'].filter(id=>c.slots[id].blank.length).map(id=>`${SIDE[id]}第 ${list(c.slots[id].blank)} 頁沒有文字，沒有比較。`).join('');
  $('#cmpFoot').textContent=`${alike<.4?'兩份的內容差很多，可能不是同一份文件的新舊版。':''}${blank}只列出文字的改變。${on.length?`已忽略：${on.map(k=>IGNORED[k]).join('，')}。`:''}整段搬到別處，會列成一處刪除和一處新增。`;
}
const shown=()=>c.result.changes.flatMap((x,i)=>c.filter==='all'||x.kind===c.filter?[i]:[]);
const short=(s,n,end)=>{const a=[...s];return a.length<=n?s:end?'…'+a.slice(-n).join(''):a.slice(0,n).join('')+'…'};
const words=(x,n)=>`${x.oldText?`<del>${esc(short(x.oldText,n))}</del>`:''}${x.newText?`<ins>${esc(short(x.newText,n))}</ins>`:''}`;
const pageName=s=>s.after?`第 ${s.page+1} 頁後`:`第 ${s.page+1} 頁`;
function paintList(){
  const ks=shown();
  $('#cmpList').innerHTML=ks.map(k=>{
    const x=c.result.changes[k];
    return `<li><button class="cmp-item" type="button" data-k="${k}" aria-current="${k===c.at}"><span class="cmp-item-head"><b>#${x.n}</b>${chip(x.kind)}<span>舊 ${pageName(x.old)} → 新 ${pageName(x.new)}</span></span><span class="cmp-item-text">${esc(short(x.before,8,true))}${words(x,44)}${esc(short(x.after,8))}</span></button></li>`;
  }).join('')||`<li class="cmp-none">${c.result.changes.length?'沒有這一種差異。':'兩份的文字完全相同（不計已忽略的項目）。'}</li>`;
  $('#cmpList').querySelectorAll('.cmp-item').forEach(b=>b.onclick=()=>{show('page');go(+b.dataset.k)});
}
function show(what){c.show=what;c.app.querySelector('.cmp').dataset.show=what;if(what==='page')layoutAll()}
function step(d){const ks=shown();if(!ks.length)return;const i=ks.indexOf(c.at);go(ks[i<0?0:(i+d+ks.length)%ks.length])}
function go(k){
  c.at=k;
  const x=c.result.changes[k];
  // On a phone, show the side that has the words.
  if(narrow()&&c.show==='page'){
    const side=x.kind==='del'?'old':'new';
    if(side!==c.side){c.side=side;c.app.querySelector('.cmp').dataset.side=side;c.app.querySelector(`[name=cmpSide][value=${side}]`).checked=true;layoutAll()}
  }
  c.app.querySelectorAll('.cmp-item').forEach(b=>{
    const on=+b.dataset.k===k;b.setAttribute('aria-current',String(on));
    if(on&&!narrow())b.scrollIntoView({block:'nearest'});
  });
  paintAt();markAll();reveal();
}
function paintAt(){
  const x=c.result.changes[c.at],n=c.result.changes.length;
  $('#cmpPrev').disabled=$('#cmpNext').disabled=!shown().length;
  $('#cmpAt').innerHTML=x?`<b>第 ${x.n} 處，共 ${n} 處</b>${chip(x.kind)}`:'';
  $('#cmpWords').innerHTML=x?`<p><span>原文：</span>${x.oldText?`<del>${esc(x.oldText)}</del>`:'（沒有這段文字）'}</p><p><span>改成：</span>${x.newText?`<ins>${esc(x.newText)}</ins>`:'（刪除了）'}</p>`:'';
  for(const id of ['old','new'])c.app.querySelector(`[data-side-name=${id}]`).textContent=x?`${SIDE[id]} ${pageName(x[id])}`:SIDE[id];
}
async function save(){
  const b=$('#cmpSave');b.setAttribute('aria-busy','true');b.disabled=true;
  try{
    const JSZip=await(await import('../src/utility-vendor.js')).loadJSZip(),s=c.slots,info=id=>({name:s[id].file.name,pages:s[id].pages.length,blank:s[id].blank});
    const blob=await makeXlsx(JSZip,{changes:c.result.changes,oldFile:info('old'),newFile:info('new'),ignore:c.ignore,time:c.time});
    const saved=await saveFile(blob,xlsxName(s.old.file.name,s.new.file.name));
    if(saved)toast(`${saved.downloaded?'已下載':'已儲存'}「${saved.name}」`);
  }catch(e){console.error(e);toast(humanError(e),{kind:'error'})}
  finally{if(b.isConnected){b.removeAttribute('aria-busy');b.disabled=!c?.result?.changes.length}}
}
function closeSettings(e){
  const b=$('#cmpSetBox');
  if(!b||b.hidden||e?.target?.closest?.('.cmp-set'))return;
  b.hidden=true;$('#cmpSet').setAttribute('aria-expanded','false');
}
function onKey(e){if(e.key==='Escape'&&$('#cmpSetBox')?.hidden===false){closeSettings();$('#cmpSet').focus()}}
let resizing;
function onResize(){clearTimeout(resizing);resizing=setTimeout(()=>{if(c?.panes){layoutAll();reveal()}},120)}

// ---------- the pages ----------
function makePanes(){
  c.panes={};
  for(const id of ['old','new']){
    const box=c.app.querySelector(`[data-pane=${id}]`),scroll=box.querySelector('.cmp-scroll'),s=c.slots[id];
    const p=c.panes[id]={id,s,scroll,tops:[],set:-1,near:new Set(),busy:null};
    p.sheets=s.pages.map((_,i)=>{const el=document.createElement('div');el.className='cmp-page';el.dataset.i=i;return el});
    scroll.firstElementChild.append(...p.sheets);
    p.look=new IntersectionObserver(es=>{
      for(const e of es){const i=+e.target.dataset.i;if(e.isIntersecting)p.near.add(i);else{p.near.delete(i);clear(p,i)}}
      draw(p);
    },{root:scroll,rootMargin:'60% 0px'});
    p.sheets.forEach(el=>p.look.observe(el));
    scroll.addEventListener('scroll',()=>onScroll(p),{passive:true});
  }
}
function dropPanes(){if(!c.panes)return;for(const p of Object.values(c.panes)){p.look.disconnect();p.near.clear();p.busy?.cancel()}c.panes=null}
function clear(p,i){const el=p.sheets[i];el.replaceChildren();delete el.dataset.drawn}
const scaleOf=p=>{
  // As wide as the pane; pages of another size keep their proportion to the widest.
  const widest=Math.max(...p.s.pages.map(x=>x.w));
  return Math.max(.1,(p.scroll.clientWidth-PAD*2)/(widest*CSS))*CSS*ZOOMS[c.zoom];
};
function layoutAll(){
  if(!c?.panes)return;
  for(const p of Object.values(c.panes)){
    if(!p.scroll.clientWidth)continue;
    const k=p.k=scaleOf(p);let y=PAD;
    p.tops=p.s.pages.map((x,i)=>{
      const el=p.sheets[i],h=Math.round(x.h*k),top=y;
      el.style.width=`${Math.round(x.w*k)}px`;el.style.height=`${h}px`;el.style.setProperty('--total-scale-factor',k);
      y+=h+GAP;return top;
    });
    where(p);draw(p);
  }
  buildTrack();
  $('#cmpOut').disabled=c.zoom===0;$('#cmpIn').disabled=c.zoom===ZOOMS.length-1;
}
function zoom(d){
  const z=Math.max(0,Math.min(ZOOMS.length-1,c.zoom+d));
  if(z===c.zoom)return;
  const spots=Object.values(c.panes).filter(p=>p.tops.length).map(p=>[p,spot(p),(p.scroll.scrollLeft+p.scroll.clientWidth/2)/p.scroll.scrollWidth]);
  c.zoom=z;layoutAll();
  for(const [p,[i,part],x] of spots){setTop(p,p.tops[i]+part*p.s.pages[i].h*p.k-p.scroll.clientHeight*LINE);p.scroll.scrollLeft=x*p.scroll.scrollWidth-p.scroll.clientWidth/2}
}
function pageAt(p,y){let lo=0,hi=p.tops.length-1;while(lo<hi){const m=(lo+hi+1)>>1;if(p.tops[m]<=y)lo=m;else hi=m-1}return lo}
const spot=p=>{const y=p.scroll.scrollTop+p.scroll.clientHeight*LINE,i=pageAt(p,y);return [i,(y-p.tops[i])/(p.s.pages[i].h*p.k)]};
function setTop(p,y){p.scroll.scrollTop=y;p.set=p.scroll.scrollTop}
function where(p){c.app.querySelector(`[data-where=${p.id}]`).textContent=`第 ${pageAt(p,p.scroll.scrollTop+p.scroll.clientHeight*LINE)+1} 頁，共 ${p.s.pages.length} 頁`}

// 兩邊一起捲動: places with the same words are next to each other, and it is straight in between.
function buildTrack(){
  const {old:a,new:b}=c.panes;
  if(!a.tops.length||!b.tops.length){c.track=null;return}
  const y=(p,i,part)=>p.tops[i]+part*p.s.pages[i].h*p.k,end=p=>y(p,p.tops.length-1,1),out=[[0,0]];
  for(const [i,f,j,g] of c.result.links){const s=y(a,i,f),t=y(b,j,g),l=out[out.length-1];if(s>l[0]&&t>l[1])out.push([s,t])}
  const l=out[out.length-1];if(end(a)>l[0]&&end(b)>l[1])out.push([end(a),end(b)]);
  c.track=out;
}
function follow(from,to){
  if(!c.track||!to.scroll.clientWidth)return;
  const [s,t]=from.id==='old'?[0,1]:[1,0],y=from.scroll.scrollTop+from.scroll.clientHeight*LINE,k=c.track;
  let lo=0,hi=k.length-1;while(lo<hi-1){const m=(lo+hi)>>1;if(k[m][s]<=y)lo=m;else hi=m}
  const a=k[lo],b=k[hi]||a,part=b[s]>a[s]?(y-a[s])/(b[s]-a[s]):0;
  setTop(to,a[t]+(b[t]-a[t])*part-to.scroll.clientHeight*LINE);
  to.scroll.scrollLeft=from.scroll.scrollLeft;where(to);
}
function onScroll(p){
  if(!c?.panes)return;
  where(p);
  // Moved by us, not by the reader.
  if(Math.abs(p.scroll.scrollTop-p.set)<2)return;
  p.set=-1;
  if(c.sync)follow(p,c.panes[p.id==='old'?'new':'old']);
}
// Bring the chosen difference into view on both sides.
function reveal(){
  const x=c.result?.changes[c.at];
  if(!x||!c.panes)return;
  for(const p of Object.values(c.panes)){
    if(!p.scroll.clientWidth||!p.tops.length)continue;
    const s=x[p.id],first=s.parts[0]??s.point,pg=p.s.pages[s.page],it=first&&pg.items[first.item];
    if(!it)continue;
    // An empty side beside added pages: the end of the page before.
    setTop(p,p.tops[s.page]+(it.y-it.size)*p.k-p.scroll.clientHeight*LINE);
    const at=(first.from??first.at??0)/Math.max(1,it.s.length),len=[...it.s].reduce((n,ch)=>n+(ch.charCodeAt(0)>0x2e7f?1:.5),0)*it.size;
    p.scroll.scrollLeft=(it.x+at*len)*p.k+PAD-p.scroll.clientWidth/2;
    where(p);
  }
}

// Pages near the middle first, one at a time.
async function draw(p){
  if(p.busy||!p.scroll.clientWidth)return;
  const dpr=Math.min(3,devicePixelRatio||1),want=()=>`${p.k.toFixed(4)}|${dpr}`,mid=()=>pageAt(p,p.scroll.scrollTop+p.scroll.clientHeight*LINE);
  for(;;){
    if(!c?.panes||c.panes[p.id]!==p)return;
    const m=mid(),i=[...p.near].filter(n=>p.sheets[n].dataset.drawn!==want()).sort((a,b)=>Math.abs(a-m)-Math.abs(b-m))[0];
    if(i===undefined)return;
    const el=p.sheets[i],now=want(),job=p.busy={cancel(){this.task?.cancel()}};
    try{
      const page=await p.s.doc.getPage(i+1),base=page.getViewport({scale:1});let k=p.k*dpr;
      k*=Math.min(1,Math.sqrt(MAX_PIXELS/(base.width*base.height*k*k)));
      const vp=page.getViewport({scale:k}),cv=document.createElement('canvas');
      cv.width=Math.max(1,Math.round(vp.width));cv.height=Math.max(1,Math.round(vp.height));cv.setAttribute('aria-hidden','true');
      job.task=page.render({canvasContext:cv.getContext('2d'),viewport:vp});await job.task.promise;
      if(p.near.has(i)){
        el.querySelector('canvas,.vw-bad')?.remove();el.prepend(cv);
        if(!el.divs||!el.querySelector('.textLayer'))await textOf(el,page,base);
        if(p.near.has(i)){mark(p,i)}else clear(p,i);
      }
    }catch(e){if(e?.name!=='RenderingCancelledException'){console.warn(e);el.innerHTML='<p class="vw-bad">這一頁無法顯示</p>'}}
    finally{p.busy=null}
    el.dataset.drawn=now;
    if(!p.near.has(i))clear(p,i);
  }
}
async function textOf(el,page,vp){
  const box=document.createElement('div'),marks=document.createElement('div');
  box.className='textLayer';marks.className='cmp-marks';
  const layer=new window.pdfjsLib.TextLayer({textContentSource:await page.getTextContent(),container:box,viewport:vp});
  el.querySelectorAll('.textLayer,.cmp-marks').forEach(x=>x.remove());el.append(marks,box);
  await layer.render();el.divs=layer.textDivs;
}
function markAll(){for(const p of Object.values(c.panes||{}))for(const i of p.near)mark(p,i)}
function mark(p,i){
  const el=p.sheets[i],box=el.querySelector('.cmp-marks'),divs=el.divs;
  if(!box||!divs)return;
  const page=el.getBoundingClientRect(),r=document.createRange(),out=[];
  if(!page.width)return;
  const put=(cls,b,w=b.width)=>{const m=document.createElement('i');m.className=cls;m.style.cssText=`left:${(b.left-page.left)/page.width*100}%;top:${(b.top-page.top)/page.height*100}%;width:${w/page.width*100}%;height:${b.height/page.height*100}%`;out.push(m)};
  for(const k of c.result.ignored[p.id][i]){const n=divs[k]?.firstChild;if(n){r.selectNodeContents(n);const b=r.getBoundingClientRect();if(b.width)put('skip',b)}}
  c.result.changes.forEach((x,k)=>{
    const s=x[p.id],on=k===c.at?' on':'';
    for(const a of s.parts){
      if(a.page!==i)continue;
      const n=divs[a.item]?.firstChild;if(!n)continue;
      r.setStart(n,Math.min(a.from,n.length));r.setEnd(n,Math.min(a.to,n.length));
      const b=r.getBoundingClientRect();if(b.width&&b.height)put((p.id==='old'?'del':'add')+on,b);
    }
    if(s.point&&s.page===i){
      const n=divs[s.point.item]?.firstChild;if(!n)return;
      const at=Math.min(s.point.at,n.length);r.setStart(n,Math.max(0,at-1));r.setEnd(n,at||1);
      const b=r.getBoundingClientRect(),x0=at?b.right:b.left;
      put((p.id==='old'?'here-add':'here-del')+on,{left:x0-1.5,top:b.top,height:b.height},3);
    }
  });
  box.replaceChildren(...out);
}
