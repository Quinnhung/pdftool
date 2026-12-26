import {$,state,toast,pick,humanError,checkpoint,readFiles,undo,redo,OUTPUT_DEFAULTS,setReportContext} from './core.js';
import {icon} from './icons.js';

// App shell: home screen, theme, help, drag-and-drop and loading the workspace on demand.
// The PDF engines and the workspace code load only once a file is opened.
export const APP_VERSION='V4.9.0';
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
    app.innerHTML=`<div class="boot-error" role="alert"><b>工作台載入失敗</b><p>${humanError(e)}</p><button id="reload" class="btn btn-primary" type="button">重新整理</button></div>`;
    $('#reload').onclick=()=>location.reload();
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
    <button id="compare" class="task-wide" type="button"><span class="task-icon">${icon('compare')}</span><span><b>比較兩份 PDF <em>新</em></b><small>放進舊版和新版，標出文字改了哪裡，還能存成 Excel 差異清單</small></span>${icon('chevRight')}</button>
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
  const parts=[];
  // In 檢視 the first file is already on screen; a message would only cover it.
  if(docs.length&&!(reading&&!failed.length))parts.push(`已加入 ${docs.length} 個檔案`);
  if(failed.length)parts.push(`無法讀取：${failed.join('、')}`);
  if(skipped)parts.push(`略過 ${skipped} 個不支援的檔案`);
  if(parts.length)toast(parts.join('；'),{kind:failed.length?'error':'info'});
}

function openHelp(){
  const d=document.createElement('dialog');
  d.className='dialog';
  d.setAttribute('aria-labelledby','helpTitle');
  d.innerHTML=`<div class="dialog-body">
    <h3 id="helpTitle">怎麼使用</h3>
    <ol><li><b>放進來</b>：拖放或選擇 PDF、JPG、PNG，可以一次加入多個。手機拍的照片會自動轉正。</li><li><b>整理頁面</b>：點選頁面後可以旋轉、刪除、排除；拖曳可以調整順序。</li><li><b>加工</b>：需要時加上頁碼、浮水印、頁面尺寸、裁切或清除文件資訊，可以隨時關掉；浮水印和裁切範圍可以直接在預覽上拖曳。縮圖會顯示加工後的樣子。</li><li><b>輸出</b>：選擇 PDF、拆成多個 PDF、圖片、文字或內嵌圖片，然後下載。有照片時可以選頁面大小和畫質，預設會移除拍攝地點等隱藏資訊。</li></ol>
    <p class="hint">手機和平板上，「加工」和「輸出」在畫面底部，點一下會從下方打開。</p>
    <h3>檢視和編輯</h3>
    <p>畫面上方可以切換。「檢視」連續看整份文件，看到的就是加工後的樣子，可以選取和複製文字、搜尋、看目錄、點連結和列印；「編輯」整理頁面、加工和輸出。兩邊是同一份文件，切換時會停在同一頁。</p>
    <h3>標註</h3>
    <p>在「檢視」按「標註」，可以打字、用螢光筆、底線和刪除線、畫線條、箭頭和方框，貼便利貼，或放上簽名和印章。用「選取」點一下標註，可以拖曳、改顏色或刪除；打字時按住文字下方的藍色按鈕也可以拖曳。側邊欄的「標註」會列出全部標註，點一下就跳過去。頁面之後旋轉、排序或複製，標註會跟著走。</p>
    <p>下載後，螢光筆類、線條、方框和便利貼可以在別的 PDF 軟體裡再改；文字和簽名會固定在頁面上。簽名只有勾選「記住」才會留在這台裝置，不會上傳；圖片簽名不等於有法律效力的電子簽章。</p>
    <h3>填寫表單</h3>
    <p>PDF 本身有欄位的話，在「檢視」會出現藍底欄位，點一下就能填，按 <kbd>Tab</kbd> 到下一個。下載後欄位還在，之後可以再改。沒有欄位的表單，可以用「標註」的「文字」填寫，或照下面的方法加上欄位。自動加總這類計算不會執行；有密碼保護的表單，填好的內容會固定在頁面上。</p>
    <h3>製作表單</h3>
    <p>打開一般的 PDF，在「檢視」按「標註」，再按「表單欄位」。選文字欄、勾選框、單選或下拉選單，在頁面上拖出範圍；在表格的格子裡點一下，欄位會自動貼滿那一格。名稱會從旁邊的文字帶入，選取欄位後按「設定」可以修改。下載後，其他人用 Edge、Chrome 或 Acrobat Reader 就能填寫。要改以前做好的表單，按「修改檔案原有的欄位」。</p>
    <h3>比較兩份 PDF</h3>
    <p>在首頁按「比較兩份 PDF」，放進舊版和新版，會逐字比較並列出修改、新增和刪除的地方；點一處，兩邊會一起捲到那裡。可以下載成 Excel 差異清單。頁首、頁尾、頁碼、空白、全形半形和英文大小寫預設不算差異，可以在「比較設定」改。只比較文字，圖片、版面和掃描檔無法比較。</p>
    <h3>儲存</h3>
    <p>電腦版的 Edge 和 Chrome 下載時會詢問要存到哪裡、用什麼檔名；其他瀏覽器會存到「下載」資料夾。PDF 原本的目錄和連結會保留，指向已刪除頁面的會移除。</p>
    <h3>快速鍵</h3>
    <ul><li><kbd>Delete</kbd> 刪除選取的頁面</li><li><kbd>Ctrl</kbd> + <kbd>Z</kbd> 復原，<kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd> 重做</li><li><kbd>Ctrl</kbd> + <kbd>A</kbd> 全選，<kbd>Esc</kbd> 取消選取</li><li><kbd>Shift</kbd> + 點選：一次選取連續的頁面</li><li>檢視時：<kbd>←</kbd> <kbd>→</kbd> 換頁，<kbd>Ctrl</kbd> + <kbd>+</kbd> / <kbd>-</kbd> 縮放（或按住 <kbd>Ctrl</kbd> 滾動滑鼠），<kbd>Ctrl</kbd> + <kbd>0</kbd> 恢復原本大小</li><li>檢視時：<kbd>Ctrl</kbd> + <kbd>F</kbd> 搜尋，<kbd>Ctrl</kbd> + <kbd>P</kbd> 列印，<kbd>Ctrl</kbd> + <kbd>A</kbd> 再按 <kbd>Ctrl</kbd> + <kbd>C</kbd> 複製全部文字</li><li>標註時：<kbd>Ctrl</kbd> + <kbd>Z</kbd> 復原，方向鍵移動選取的標註，<kbd>Delete</kbd> 刪除，<kbd>Esc</kbd> 回到「選取」</li></ul>
    <h3>裝成電腦的 App</h3>
    <ul><li><b>安裝</b>：用電腦版 Edge 或 Chrome 開啟本站，按網址列右邊的安裝圖示。</li><li><b>直接開 PDF</b>：在 PDF 檔上按右鍵，從「開啟檔案」選擇「Qu's PDF 工作台」；第一次會問是否開啟，請按「開啟」或「允許」。檔案會先用「檢視」打開，要改再按「編輯」。每次開啟都是新的視窗，不會混進正在編輯的文件。</li><li><b>更新</b>：App 和網站是同一個版本，網站更新後 App 會自動跟著更新。</li></ul>
    <p class="hint">檔案只在這台裝置上處理，不會上傳。開過一次後，沒有網路也能使用。</p>
    <p class="hint">Qu's PDF 工作台 ${APP_VERSION}</p>
  </div><form method="dialog" class="dialog-foot"><button class="btn btn-primary">知道了</button></form>`;
  d.addEventListener('close',()=>d.remove(),{once:true});
  document.body.append(d);d.showModal();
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
// and every chunk the workspace needs has been fetched (and cached by the service worker) for offline use.
function preload(){
  const go=()=>{
    Promise.all([
      loadWorkspace(),loadViewer(),loadSortable(),loadCompare().then(m=>m.warm()),
      import('../src/utility-vendor.js').then(m=>m.loadJSZip()),
      loadPdfEngine().then(()=>{const src=window.pdfjsLib?.GlobalWorkerOptions?.workerSrc;return src?fetch(src).catch(()=>{}):null})
    ]).catch(()=>{});
  };
  if('requestIdleCallback'in window)requestIdleCallback(go,{timeout:2500});else setTimeout(go,1200);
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
preload();
