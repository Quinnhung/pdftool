import {$,state,toast,pick,humanError,checkpoint,readFiles,undo,redo,OUTPUT_DEFAULTS,setReportContext} from './core.js';
import {icon} from './icons.js';
import {followUpdates,markUsed,mountUpdate} from './update.js';
import {startOver} from '../src/start-over.js';

// App shell: home screen, theme, help, drag-and-drop and loading the workspace on demand.
// The PDF engines and the workspace code load only once a file is opened.
export const APP_VERSION=__APP_VERSION__; // from package.json (vite.config.js)
const ACCEPT='application/pdf,image/jpeg,image/png';

let enginePromise,sortablePromise,workspacePromise,viewerPromise,comparePromise;
export const loadPdfEngine=()=>(enginePromise??=import('../src/pdf-engine.js').then(m=>m.loadPdfEngine()).catch(e=>{enginePromise=null;throw e}));
const loadSortable=()=>(sortablePromise??=import('../src/utility-vendor.js').then(m=>m.loadSortable()).catch(e=>{sortablePromise=null;throw e}));
const loadWorkspace=()=>(workspacePromise??=import('./workspace.js').catch(e=>{workspacePromise=null;throw e}));
const loadViewer=()=>(viewerPromise??=import('./viewer.js').catch(e=>{viewerPromise=null;throw e}));
const loadCompare=()=>(comparePromise??=import('./compare.js').catch(e=>{comparePromise=null;throw e}));
// Installed on a computer: opening a PDF there is mostly about reading it.
const isDesktopApp=()=>matchMedia('(display-mode: standalone) and (hover: hover) and (pointer: fine)').matches;

const TASKS=[
  {id:'merge',name:'合併 PDF',desc:'多個檔案合成一份，順便調整頁面順序',icon:'layers',output:{fmt:'pdf'}},
  {id:'compress',name:'壓縮檔案',desc:'附件太大寄不出去時，縮小檔案',icon:'shrink',output:{fmt:'pdf',size:'mid'}},
  {id:'images',name:'轉成圖片',desc:'每頁存成 JPG 或 PNG',icon:'image',output:{fmt:'image'}},
  {id:'photos',name:'照片做成 PDF',desc:'手機拍的單據、掃描圖合成一份',icon:'camera',output:{fmt:'pdf'},accept:'image/jpeg,image/png'},
  {id:'stamp',name:'加頁碼或浮水印',desc:'正式文件、內部資料、收文章',icon:'hash',output:{fmt:'pdf'},addOp:true},
  {id:'text',name:'抓出文字',desc:'複製內容，或轉成 Markdown',icon:'text',output:{fmt:'text'}}
];

let mounted=null; // the module showing the open document: 整理頁面 or 檢視
let comparing=null; // 比較兩份 PDF, which has a screen and two files of its own

export async function render(){
  const app=$('#app');
  if(comparing&&!state.docs.length)return;
  if(comparing){comparing.unmount();comparing=null}
  renderHeader();
  if(!state.docs.length){mounted?.unmount();mounted=null;state.view='edit';state.viewId=null;state.viewIndex=0;renderHome(app);renderHeader();return}
  try{
    const view=state.view;
    const [mod]=await Promise.all([view==='view'?loadViewer():loadWorkspace(),loadSortable(),loadPdfEngine()]);
    // Something else was asked for while the code was loading.
    if(view!==state.view||!state.docs.length)return;
    if(mounted&&mounted!==mod){mounted.unmount();app.innerHTML=''}
    mounted=mod;
    mod.mount(app,{render,addFiles,openPicker,setView});
  }catch(e){
    console.error(e);
    app.innerHTML=`<div class="boot-error" role="alert"><b>工作台載入失敗</b><p>${humanError(e)}</p><button id="reload" class="btn btn-primary" type="button">重新載入</button></div>`;
    $('#reload').onclick=startOver;
  }
}

async function openCompare(){
  try{
    const [mod]=await Promise.all([loadCompare(),loadPdfEngine()]);
    if(comparing||state.docs.length)return;
    comparing=mod;
    document.title="比較兩份 PDF｜Qu's PDF 工作台";
    mod.mount($('#app'),{leave(){mod.unmount();comparing=null;render().then(()=>$('#compare')?.focus())}});
    scrollTo(0,0);
  }catch(e){console.error(e);toast(humanError(e),{kind:'error'})}
}

// 檢視 / 編輯: two ways to look at the same open document.
export function setView(view){
  if(state.view===view||!state.docs.length)return;
  if(view==='edit'&&state.viewIndex>0)state.seenId=state.viewId;
  state.view=view;
  return render();
}
function renderHeader(){
  const open=!!state.docs.length,name=open?state.docs[0].file.name+(state.docs.length>1?` 等 ${state.docs.length} 個檔案`:''):'';
  document.documentElement.classList.toggle('doc-open',open);
  document.title=open?`${name}｜Qu's PDF 工作台`:"Qu's PDF 工作台";
  const t=$('#docTitle');t.hidden=!open;t.textContent=name;t.title=name;
  $('#modes').hidden=!open;
  document.querySelectorAll('#modes button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===state.view)));
}

function renderHome(app){
  app.innerHTML=`<section class="home" aria-labelledby="homeTitle">
    <div class="home-head"><h2 id="homeTitle">把 PDF 或照片放進來</h2><p>合併、整理、加頁碼、轉格式，都在同一個地方完成。</p></div>
    <button id="drop" class="dropzone" type="button"><span class="dropzone-icon">${icon('upload',28)}</span><strong>拖放 PDF 或照片到這裡</strong><span>或 <em>點擊選擇檔案</em>，可以一次選多個</span></button>
    <ol class="steps" aria-label="使用步驟">${['放進來','整理頁面','加工','輸出'].map((n,i)=>`<li><span class="num">${i+1}</span>${n}${i<3?`<span class="chev">${icon('chevRight',14)}</span>`:''}</li>`).join('')}</ol>
    <h3>或從想做的事開始</h3>
    <div class="tasks">${TASKS.map(t=>`<button class="task" type="button" data-task="${t.id}"><span class="task-icon">${icon(t.icon)}</span><span><b>${t.name}</b><small>${t.desc}</small></span></button>`).join('')}</div>
    <button id="compare" class="task-wide" type="button"><span class="task-icon">${icon('compare')}</span><span><b>比較兩份 PDF</b><small>放進舊版和新版，標出文字改了哪裡，還能存成 Excel 差異清單</small></span>${icon('chevRight')}</button>
    <p class="home-foot">捷徑只是先幫你選好輸出方式，進去後一樣可以整理頁面、加上其他加工。支援 PDF、JPG、PNG。</p>
  </section>`;
  $('#drop').onclick=()=>openPicker(ACCEPT,{read:isDesktopApp()});
  $('#compare').onclick=openCompare;
  app.querySelectorAll('.task').forEach(b=>b.onclick=()=>{
    const t=TASKS.find(x=>x.id===b.dataset.task);
    state.output={...OUTPUT_DEFAULTS,...t.output};
    state.pendingAddOp=!!t.addOp;
    openPicker(t.accept);
  });
}

export function openPicker(accept=ACCEPT,options){pick(true,accept,files=>addFiles(files,options))}

// Add files to the workspace. Each file is read on its own, so one broken file does not stop the rest.
// `unread` names files that could not even be handed over (see bindFileLaunch).
// `read`: PDFs opened from the home screen are shown in 檢視 first.
export async function addFiles(files,{unread=[],read=false}={}){
  files=[...(files||[])];
  if(!files.length){
    if(unread.length)toast(`無法讀取：${unread.join('、')}`,{kind:'error'});
    return;
  }
  markUsed();
  const supported=files.filter(f=>/^(application\/pdf|image\/(jpeg|png))$/.test(f.type)),skipped=files.length-supported.length;
  if(!supported.length){toast('只支援 PDF、JPG、PNG 檔案',{kind:'error'});return}
  try{await loadPdfEngine()}catch(e){toast(humanError(e),{kind:'error'});return}
  const docs=[],failed=[...unread];
  for(const f of supported){
    try{docs.push(...await readFiles([f]))}
    catch(e){failed.push(`${f.name}（${humanError(e)}）`)}
  }
  const reading=read&&!!docs.length&&!state.docs.length&&docs.every(d=>d.file.type==='application/pdf');
  if(docs.length){
    if(reading)state.view='view';
    checkpoint();state.docs.push(...docs);await render();
  }
  const parts=[],signed=await signedFiles(docs);
  // In 檢視 the first file is already on screen; a message would only cover it.
  if(docs.length&&!(reading&&!failed.length))parts.push(`已加入 ${docs.length} 個檔案`);
  if(failed.length)parts.push(`無法讀取：${failed.join('、')}`);
  if(skipped)parts.push(`略過 ${skipped} 個不支援的檔案`);
  if(signed.length)parts.push(`${signed.join('、')}有數位簽章，在這裡修改後下載，簽章會失效`);
  if(parts.length)toast(parts.join('；'),{kind:failed.length?'error':'info'});
}

// Files with a digital signature: worth knowing before anything is changed (see protection.js).
async function signedFiles(docs){
  try{
    const {protectionOf}=await import('./protection.js'),found=await Promise.all(docs.map(d=>protectionOf(d.file)));
    return docs.filter((d,i)=>found[i].signed).map(d=>`「${d.file.name}」`);
  }catch(e){console.warn(e);return[]}
}

// The short version. Everything else is on a page of its own (guide/), which opens in a new tab so
// that a document being worked on stays open.
function openHelp(){
  const d=document.createElement('dialog');
  d.className='dialog';
  d.setAttribute('aria-labelledby','helpTitle');
  d.innerHTML=`<div class="dialog-body">
    <h3 id="helpTitle">怎麼使用</h3>
    <ol><li><b>放進來</b>：拖放或選擇 PDF、JPG、PNG，可以一次放多個。</li><li><b>整理頁面</b>：點選頁面後可以旋轉、刪除或排除；拖曳可以調整順序。</li><li><b>加工</b>：需要時再加頁碼、浮水印、頁面尺寸、裁切，或清除文件資訊。</li><li><b>輸出</b>：下載成 PDF、拆成多個 PDF、圖片或文字。</li></ol>
    <h3>還可以做什麼</h3>
    <ul><li><b>檢視和標註</b>：從畫面上方切換到「檢視」，可以搜尋、列印、打字、畫重點、簽名，以及填寫和製作表單。</li><li><b>比較兩份 PDF</b>：在首頁下方，列出新舊版改了哪裡。</li></ul>
    <p class="hint">檔案只在這台裝置上處理，不會上傳。</p>
    <div class="about"><p>Qu's PDF 工作台 ${APP_VERSION}</p><button type="button" class="btn btn-secondary btn-sm" data-update>檢查更新</button><p class="hint" data-update-note role="status"></p></div>
  </div><form method="dialog" class="dialog-foot"><a class="btn btn-secondary" href="./guide/" target="_blank" rel="noopener">詳細說明</a><button class="btn btn-primary">知道了</button></form>`;
  d.addEventListener('close',()=>d.remove(),{once:true});
  document.body.append(d);d.showModal();
  d.querySelector('.dialog-foot button').focus();
  mountUpdate(d,()=>!!state.docs.length||!!comparing);
}

function readTheme(){try{const v=localStorage.getItem('qpdf-theme');if(v==='dark'||v==='light')return v==='dark'}catch{}return !!window.matchMedia?.('(prefers-color-scheme: dark)').matches}
function applyTheme(dark){
  document.documentElement.classList.toggle('dark',dark);
  const b=$('#theme');
  if(b){b.setAttribute('aria-pressed',String(dark));b.innerHTML=icon(dark?'sun':'moon');b.setAttribute('aria-label',dark?'切換成淺色模式':'切換成深色模式')}
}

// Drop files anywhere on the page.
function bindGlobalDrop(){
  const overlay=$('#dropOverlay');let depth=0;
  const hasFiles=e=>[...(e.dataTransfer?.types||[])].includes('Files');
  document.addEventListener('dragenter',e=>{if(!hasFiles(e))return;e.preventDefault();depth++;if(overlay)overlay.hidden=!!comparing});
  document.addEventListener('dragover',e=>{if(!hasFiles(e))return;e.preventDefault();if(e.dataTransfer)e.dataTransfer.dropEffect='copy'});
  document.addEventListener('dragleave',e=>{if(!hasFiles(e))return;depth=Math.max(0,depth-1);if(!depth&&overlay)overlay.hidden=true});
  document.addEventListener('drop',e=>{
    const files=[...(e.dataTransfer?.files||[])];
    depth=0;if(overlay)overlay.hidden=true;
    if(!files.length)return;
    e.preventDefault();
    if(comparing)comparing.drop(files,e.target);else addFiles(files,{read:isDesktopApp()});
  });
}

// Installed as an app (Edge / Chrome on a computer): PDFs opened from Windows arrive here.
// The manifest's launch_handler gives every launch its own window, so the file never lands in a
// document that is already being edited. An ordinary launch has no files.
function bindFileLaunch(){
  if(!('launchQueue'in window))return;
  window.launchQueue.setConsumer(async params=>{
    if(params?.files?.length)markUsed();
    const files=[],unread=[];
    // 另存新檔 starts in the folder the PDF was opened from.
    if(params?.files?.length)import('./save-file.js').then(m=>m.setHome(params.files[0])).catch(()=>{});
    for(const handle of params?.files||[]){
      try{files.push(await handle.getFile())}
      catch(e){unread.push(`${handle.name}（${humanError(e)}）`)}
    }
    await addFiles(files,{unread,read:true});
  });
}

// Undo / redo also work from the home screen (e.g. right after 重新開始).
function bindHistoryKeys(){
  document.addEventListener('keydown',e=>{
    if(state.docs.length||comparing||document.querySelector('dialog[open]'))return;
    if(e.target?.closest?.('input,textarea,select,[contenteditable="true"]'))return;
    const mod=e.ctrlKey||e.metaKey,k=e.key.toLowerCase();
    if(!mod||(k!=='z'&&k!=='y'))return;
    e.preventDefault();
    // The restored workspace mounts before the next listener runs; stop it from handling the same key.
    e.stopImmediatePropagation();
    (k==='y'||e.shiftKey?redo:undo)(render);
  });
}

// Warm up in the background once the home screen is up: opening the first file is then quick,
// which matters most on the first visit. Storing the whole site (js/update.js) waits until this is done.
function preload(){
  const go=()=>Promise.all([
    loadWorkspace(),loadViewer(),loadSortable(),loadCompare().then(m=>m.warm()),
    import('../src/utility-vendor.js').then(m=>m.loadJSZip()),
    loadPdfEngine().then(()=>{const src=window.pdfjsLib?.GlobalWorkerOptions?.workerSrc;return src?fetch(src).catch(()=>{}):null})
  ]).catch(()=>{});
  return new Promise(done=>{
    const run=()=>go().then(done);
    if('requestIdleCallback'in window)requestIdleCallback(run,{timeout:2500});else setTimeout(run,1200);
  });
}

// The error bar's height, so the 加工 / 輸出 panel can stick below it.
function trackAlertBar(){
  const slot=$('#alertSlot');
  if(!slot||!window.ResizeObserver)return;
  new ResizeObserver(()=>document.documentElement.style.setProperty('--alert-h',`${slot.offsetHeight}px`)).observe(slot);
}

applyTheme(readTheme());
trackAlertBar();
setReportContext(`Qu's PDF 工作台 ${APP_VERSION}`);
$('#theme').onclick=()=>{const dark=!document.documentElement.classList.contains('dark');applyTheme(dark);try{localStorage.setItem('qpdf-theme',dark?'dark':'light')}catch{}};
$('#help').onclick=openHelp;
document.querySelectorAll('#modes button').forEach(b=>b.onclick=()=>setView(b.dataset.view));
bindGlobalDrop();
bindFileLaunch();
bindHistoryKeys();
render();
followUpdates(preload());
