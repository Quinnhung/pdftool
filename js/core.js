export const $=s=>document.querySelector(s);
export const $$=s=>[...document.querySelectorAll(s)];

// Output choices (輸出). Kept here so the home screen's shortcuts can set them before the
// workspace module has loaded.
export const OUTPUT_DEFAULTS={
  fmt:'pdf',layout:1,orientation:'auto',gap:8,margin:12,normalize:true,size:'orig',
  splitMethod:'every',splitN:1,splitRanges:'',imgFmt:'jpg',imgDpi:150,textFmt:'txt'
};

export const state={
  docs:[],selected:new Set(),seq:0,undo:[],redo:[],last:null,
  output:{...OUTPUT_DEFAULTS},
  ops:{},          // type -> {on, settings}
  opsOrder:[],     // the order 加工 were added in, for the list
  pendingAddOp:false
};
export const cache=new Map();

export function esc(s){return String(s).replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c]))}

// Messages people can act on instead of library errors in English.
export function humanError(e){
  const m=String(e?.message||e||'');
  if(/[\u4e00-\u9fff]/.test(m))return m;
  if(/Invalid PDF|Invalid XRef|InvalidPDF|No PDF header|Failed to parse|is not a PDF|Expected .*PDF|Invalid object ref/i.test(m))return '檔案損壞或不是 PDF，無法讀取';
  if(/fake worker|Setting up fake worker|Failed to fetch dynamically imported module|Importing a module script failed/i.test(m))return 'PDF 引擎載入失敗，請重新整理頁面再試一次';
  if(/encrypted|password/i.test(m))return '這份 PDF 有密碼保護，無法直接讀取';
  if(/memory|allocation|Array buffer allocation/i.test(m))return '檔案太大，瀏覽器記憶體不夠；請分批處理';
  return m?`處理失敗：${m}`:'處理失敗，請再試一次';
}

// Short message at the top of the screen. While a dialog is open the message is shown inside it
// (a modal dialog sits above everything else on the page).
export function toast(s){
  const e=$('#status');
  if(!e)return;
  const host=document.querySelector('dialog[open]')||document.body;
  if(e.parentElement!==host){
    host.append(e);
    if(host!==document.body)host.addEventListener('close',()=>{document.body.append(e)},{once:true});
  }
  $('#statusText').textContent=s;
  e.classList.add('show');
  clearTimeout(e._t);
  e._t=setTimeout(()=>e.classList.remove('show'),Math.min(9000,3200+String(s).length*60));
  if(!e._bound){e._bound=true;e.addEventListener('click',()=>{clearTimeout(e._t);e.classList.remove('show')})}
}

export function download(blob,name){
  const u=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(u),1000);
}

export function pick(multiple,accept,cb){
  const i=document.createElement('input');
  i.type='file';i.multiple=multiple;i.accept=accept;
  i.onchange=()=>cb([...i.files]);
  i.click();
}

export function setToolBusy(button,busy,label='處理中…'){
  if(!button)return;
  if(busy){
    if(!button.dataset.idleLabel)button.dataset.idleLabel=button.textContent.trim();
    button.disabled=true;button.setAttribute('aria-busy','true');button.textContent=label;
  }else{
    button.disabled=false;button.removeAttribute('aria-busy');
    if(button.dataset.idleLabel){button.textContent=button.dataset.idleLabel;delete button.dataset.idleLabel}
  }
}

// Keep a button busy until its own (async) click handler has really finished.
export function bindActionState(button,label='處理中…'){
  if(!button||button.dataset.actionStateBound)return;
  button.dataset.actionStateBound='1';
  const handler=button.onclick;
  if(typeof handler!=='function')return;
  button.onclick=async function(event){
    if(button.getAttribute('aria-busy')==='true')return;
    setToolBusy(button,true,label);
    try{return await handler.call(this,event)}finally{setToolBusy(button,false)}
  };
}

// pdf.js 6 frees a document through its loading task (PDFDocumentProxy.destroy was removed).
const loadingTasks=new WeakMap();
// Run-time assets pdf.js 6 fetches (copied to ./pdfjs/ by vite.config.js).
function pdfAssetOptions(){
  const page=globalThis.document?.baseURI;
  if(!page)return {};
  const base=new URL('./pdfjs/',page).href;
  return {cMapUrl:base+'cmaps/',cMapPacked:true,standardFontDataUrl:base+'standard_fonts/',wasmUrl:base+'wasm/',iccUrl:base+'iccs/'};
}
// Passwords typed in this session, tried first so a file is not asked for twice (thumbnails, then export).
const knownPasswords=[];
export function askPassword(name,retry=false){return new Promise(resolve=>{
  const d=document.createElement('dialog');
  d.className='dialog';
  d.innerHTML=`<form method="dialog"><div class="dialog-body"><h3>此 PDF 需要密碼</h3><p class="hint" data-name></p><p class="hint hint-warn" data-retry hidden>密碼不正確，請再試一次。</p><label class="field">密碼<input class="input" type="password" autocomplete="off" aria-label="PDF 密碼"></label><p class="hint">密碼只在這台裝置上用來開啟檔案，不會上傳。加密檔案輸出時，會以影像方式產生頁面。</p></div><div class="dialog-foot"><button value="cancel" class="btn btn-secondary">取消</button><button value="ok" class="btn btn-primary">開啟</button></div></form>`;
  d.querySelector('[data-name]').textContent=name||'加密 PDF';
  d.querySelector('[data-retry]').hidden=!retry;
  const input=d.querySelector('input');
  d.addEventListener('close',()=>{const ok=d.returnValue==='ok'&&input.value;d.remove();resolve(ok?input.value:null)},{once:true});
  document.body.append(d);d.showModal();input.focus();
})}
export async function openPdf(data,{name}={}){
  const task=window.pdfjsLib.getDocument({data,...pdfAssetOptions()});
  let tried=0,cancelled=false;
  task.onPassword=(update,reason)=>{
    if(tried<knownPasswords.length)return update(knownPasswords[tried++]);
    const retry=reason===window.pdfjsLib.PasswordResponses?.INCORRECT_PASSWORD&&tried>0;
    askPassword(name,retry).then(pw=>{
      if(pw==null){cancelled=true;task.destroy();return}
      if(!knownPasswords.includes(pw))knownPasswords.push(pw);
      tried=knownPasswords.length;update(pw);
    });
  };
  try{const doc=await task.promise;loadingTasks.set(doc,task);return doc}
  catch(e){if(cancelled)throw new Error('已取消：此 PDF 需要密碼才能開啟');throw e}
}
export function closePdf(doc){
  if(!doc)return;
  const task=loadingTasks.get(doc);loadingTasks.delete(doc);
  Promise.resolve(task?task.destroy():doc.destroy?.()).catch(()=>{});
}
export async function getPDF(file){
  if(!window.pdfjsLib)throw new Error('PDF 引擎尚未載入');
  const k=file.name+'|'+file.size+'|'+file.lastModified;
  if(!cache.has(k))cache.set(k,openPdf(new Uint8Array(await file.arrayBuffer()),{name:file.name}).catch(e=>{cache.delete(k);throw e}));
  return cache.get(k);
}
export function prunePDFCache(){
  const active=new Set();
  state.docs.forEach(d=>d.pages.forEach(p=>{if(p.file?.type==='application/pdf')active.add(p.file.name+'|'+p.file.size+'|'+p.file.lastModified)}));
  for(const [k,promise] of cache){if(!active.has(k)){cache.delete(k);Promise.resolve(promise).then(closePdf).catch(()=>{})}}
}
export function flat(){const a=[];state.docs.forEach((d,di)=>d.pages.forEach((p,pi)=>a.push({d,di,p,pi})));return a}
function snap(){return state.docs.map(d=>({file:d.file,name:d.name,pages:d.pages.map(p=>({...p}))}))}
export function checkpoint(){state.undo.push(snap());if(state.undo.length>30)state.undo.shift();state.redo=[]}
export function restore(s,render){
  state.docs=s.map(d=>({file:d.file,name:d.name,pages:d.pages.map(p=>({...p}))}));
  state.selected.clear();prunePDFCache();render();
}
export function undo(render){if(!state.undo.length)return toast('沒有可以復原的操作');state.redo.push(snap());restore(state.undo.pop(),render)}
export function redo(render){if(!state.redo.length)return toast('沒有可以重做的操作');state.undo.push(snap());restore(state.redo.pop(),render)}
export async function readFiles(files){
  const good=files.filter(f=>/^(application\/pdf|image\/(jpeg|png))$/.test(f.type));
  if(!good.length)throw new Error('請選擇 PDF、JPG 或 PNG');
  return Promise.all(good.map(async f=>{
    const n=f.type==='application/pdf'?(await getPDF(f)).numPages:1;
    return {file:f,name:f.name.replace(/\.[^.]+$/,''),pages:Array.from({length:n},(_,i)=>({id:'p'+(++state.seq),file:f,sourceIndex:i,rotation:0,mirror:'none',keep:true}))};
  }));
}
