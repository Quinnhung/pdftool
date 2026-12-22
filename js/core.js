export const $=s=>document.querySelector(s); export const $$=s=>[...document.querySelectorAll(s)];
export const state={tool:'organize',docs:[],selected:new Set(),seq:0,undo:[],redo:[],last:null};
export const cache=new Map();
export function esc(s){return String(s).replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c]))}
export function toast(s){const e=$('#status');if(e){$('#statusText').textContent=s;e.classList.remove('hidden');clearTimeout(e._t);e._t=setTimeout(()=>e.classList.add('hidden'),2400)}}
export function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000)}
export function pick(multiple,accept,cb){const i=document.createElement('input');i.type='file';i.multiple=multiple;i.accept=accept;i.onchange=()=>cb([...i.files]);i.click()}

// Shared upload/drop-zone UI: keep every tool's file picker wording consistent.
function dropCopy(accept){
  const types=String(accept).split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
  const hasImage=types.some(x=>x==='image/*'||x==='image/jpeg'||x==='image/png'||x.endsWith('.jpg')||x.endsWith('.jpeg')||x.endsWith('.png'));
  const pdfOnly=types.includes('application/pdf')&&!hasImage;
  return {
    title: pdfOnly ? '拖放 PDF 到這裡' : hasImage && types.includes('application/pdf') ? '拖放 PDF 到這裡' : '拖放檔案到這裡',
    hint: '或點擊選擇檔案',
    format: hasImage && types.includes('application/pdf') ? '支援 PDF、PNG / JPG' : hasImage ? '支援 PNG / JPG' : pdfOnly ? '僅支援 PDF' : ''
  };
}
function normalizeDropUI(e,accept){
  const copy=dropCopy(accept);
  e.dataset.accept=accept;
  e.innerHTML=`<div class="text-3xl" aria-hidden="true">📄</div><b class="drop-label">${copy.title}</b><div class="mt-1 text-xs text-slate-500">${copy.hint}</div>${copy.format?`<div class="mt-1 text-xs text-slate-400">${copy.format}</div>`:''}`;
}
export function setDropFileState(id,file,accept='application/pdf'){
  const e=$('#'+id);if(!e)return;
  const types=String(accept).split(',').map(x=>x.trim().toLowerCase());
  const hasImage=types.some(x=>x==='image/*'||x==='image/jpeg'||x==='image/png'||x.endsWith('.jpg')||x.endsWith('.jpeg')||x.endsWith('.png'));
  const isPdf=String(file?.type).toLowerCase()==='application/pdf';
  e.classList.add('has-file');
  e.innerHTML=`<div class="text-3xl" aria-hidden="true">${isPdf?'📄':'🖼️'}</div><b class="drop-file-name" title="${esc(file?.name||'')}">${esc(file?.name||'')}</b><div class="mt-1 text-xs text-slate-500">${isPdf?'已選擇 PDF':hasImage?'已選擇圖片':'已選擇檔案'}</div><div class="mt-1 text-xs text-blue-600">點擊可重新選擇</div>`;
}
export function setToolBusy(button,busy,label='處理中…'){
  if(!button)return;
  if(busy){
    if(!button.dataset.idleLabel)button.dataset.idleLabel=button.textContent.trim();
    button.disabled=true;
    button.setAttribute('aria-busy','true');
    button.textContent=label;
  }else{
    button.disabled=false;
    button.removeAttribute('aria-busy');
    if(button.dataset.idleLabel)button.textContent=button.dataset.idleLabel;
  }
}
export function bindActionState(button,label='處理中…'){
  if(!button||button.dataset.actionStateBound)return;
  button.dataset.actionStateBound='1';
  const handler=button.onclick;
  if(typeof handler==='function'){
    // Stay busy until the tool's own (async) handler has really finished.
    button.onclick=async function(event){
      if(button.getAttribute('aria-busy')==='true')return;
      setToolBusy(button,true,label);
      try{return await handler.call(this,event)}finally{setToolBusy(button,false)}
    };
    return;
  }
  // Fallback for buttons wired with addEventListener: release on the next status message.
  button.addEventListener('click',()=>{
    if(button.disabled)return;
    setToolBusy(button,true,label);
    const status=$('#status');
    let done=false;
    const finish=()=>{if(done)return;done=true;setToolBusy(button,false);obs?.disconnect()};
    const obs=status?new MutationObserver(finish):null;
    obs?.observe(status,{attributes:true,childList:true,subtree:true,characterData:true});
    setTimeout(finish,45000);
  },true);
}
export function bindDrop(id,cb,accept='application/pdf,image/jpeg,image/png',multiple=true){
  const e=$('#'+id);if(!e)return;
  normalizeDropUI(e,accept);
  const accepted=String(accept).split(',').map(x=>x.trim()).filter(Boolean),valid=f=>accepted.some(a=>a.endsWith('/*')?f.type.startsWith(a.slice(0,-1)):a.startsWith('.')?f.name.toLowerCase().endsWith(a.toLowerCase()):f.type===a);
  const handleFiles=files=>{const good=files.filter(valid);if(files.length&&!good.length)return toast('檔案格式不符合此工具需求');if(good.length&&!multiple)setDropFileState(id,good[0],accept);cb(multiple?good:good.slice(0,1))};
  ['dragenter','dragover'].forEach(t=>e.addEventListener(t,x=>{x.preventDefault();x.stopPropagation();e.classList.add('drag')}));
  ['dragleave','drop'].forEach(t=>e.addEventListener(t,x=>{x.preventDefault();x.stopPropagation();e.classList.remove('drag')}));
  e.addEventListener('drop',x=>handleFiles([...x.dataTransfer.files]));
  e.addEventListener('click',()=>pick(multiple,accept,handleFiles))
}
// pdf.js 6 frees a document through its loading task (PDFDocumentProxy.destroy was removed).
const loadingTasks=new WeakMap();
// Run-time assets pdf.js 6 fetches (copied to ./pdfjs/ by vite.config.js).
function pdfAssetOptions(){const page=globalThis.document?.baseURI;if(!page)return{};const base=new URL('./pdfjs/',page).href;return{cMapUrl:base+'cmaps/',cMapPacked:true,standardFontDataUrl:base+'standard_fonts/',wasmUrl:base+'wasm/',iccUrl:base+'iccs/'}}
// Passwords typed in this session, tried first so a file is not asked for twice (thumbnails, then export).
const knownPasswords=[];
export function askPassword(name,retry=false){return new Promise(resolve=>{
  const d=document.createElement('dialog');
  d.className='w-[min(92vw,26rem)] rounded-2xl border bg-white p-5 text-slate-800 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
  d.innerHTML=`<form method="dialog"><h3 class="text-lg font-bold">此 PDF 需要密碼</h3><p class="mt-1 break-all text-sm text-slate-500 dark:text-slate-400"></p><p class="mt-2 hidden text-sm text-red-600" data-retry>密碼不正確，請再試一次。</p><input type="password" autocomplete="off" class="mt-3 w-full rounded-lg border p-2.5 dark:border-slate-600 dark:bg-slate-950" aria-label="PDF 密碼"><p class="mt-2 text-xs text-slate-500 dark:text-slate-400">密碼只在這台裝置上用來開啟檔案，不會上傳。</p><div class="mt-4 flex justify-end gap-2"><button value="cancel" class="rounded-lg border px-4 py-2 dark:border-slate-600">取消</button><button value="ok" class="rounded-lg bg-blue-600 px-4 py-2 text-white">開啟</button></div></form>`;
  d.querySelector('p').textContent=name||'加密 PDF';
  d.querySelector('[data-retry]').classList.toggle('hidden',!retry);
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
    askPassword(name,retry).then(pw=>{if(pw==null){cancelled=true;task.destroy();return}if(!knownPasswords.includes(pw))knownPasswords.push(pw);tried=knownPasswords.length;update(pw)});
  };
  try{const doc=await task.promise;loadingTasks.set(doc,task);return doc}
  catch(e){if(cancelled)throw Error('已取消：此 PDF 需要密碼才能開啟');throw e}
}
export function closePdf(doc){if(!doc)return;const task=loadingTasks.get(doc);loadingTasks.delete(doc);Promise.resolve(task?task.destroy():doc.destroy?.()).catch(()=>{})}
export async function getPDF(file){if(!window.pdfjsLib)throw Error('PDF.js 尚未載入');const k=file.name+'|'+file.size+'|'+file.lastModified;if(!cache.has(k))cache.set(k,openPdf(new Uint8Array(await file.arrayBuffer()),{name:file.name}).catch(e=>{cache.delete(k);throw e}));return cache.get(k)}
export function prunePDFCache(){const active=new Set();state.docs.forEach(d=>d.pages.forEach(p=>{if(p.file?.type==='application/pdf')active.add(p.file.name+'|'+p.file.size+'|'+p.file.lastModified)}));for(const [k,promise] of cache){if(!active.has(k)){cache.delete(k);Promise.resolve(promise).then(closePdf).catch(()=>{})}}}
export function flat(){const a=[];state.docs.forEach((d,di)=>d.pages.forEach((p,pi)=>a.push({d,di,p,pi})));return a}
function snap(){return state.docs.map(d=>({file:d.file,name:d.name,pages:d.pages.map(p=>({...p}))}))}
export function checkpoint(){state.undo.push(snap());if(state.undo.length>30)state.undo.shift();state.redo=[]}
export function restore(s,render){state.docs=s.map(d=>({file:d.file,name:d.name,pages:d.pages.map(p=>({...p}))}));state.selected.clear();prunePDFCache();render()}
export function undo(render){if(!state.undo.length)return toast('沒有可復原的操作');state.redo.push(snap());restore(state.undo.pop(),render)}
export function redo(render){if(!state.redo.length)return toast('沒有可重做的操作');state.undo.push(snap());restore(state.redo.pop(),render)}
export async function readFiles(files){const good=files.filter(f=>/^(application\/pdf|image\/(jpeg|png))$/.test(f.type));if(!good.length)throw Error('請選擇 PDF、JPG 或 PNG');return Promise.all(good.map(async f=>{const n=f.type==='application/pdf'?(await getPDF(f)).numPages:1;return {file:f,name:f.name.replace(/\.[^.]+$/,''),pages:Array.from({length:n},(_,i)=>({id:'p'+(++state.seq),file:f,sourceIndex:i,rotation:0,keep:true}))}}))}