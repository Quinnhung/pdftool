import {$,$$,state,toast,undo,redo,readFiles,esc,getPDF,bindActionState} from './core.js';

// V3.0.4: keep the application shell lightweight. Vendor engines are loaded
// only when a tool actually needs them; feature modules remain dynamic imports.
let pdfEnginePromise;
let sortablePromise;
let zipPromise;
async function loadPdfEngine(){
  return (pdfEnginePromise ??= import('../src/pdf-engine.js').then(({loadPdfEngine})=>loadPdfEngine()));
}
async function loadSortable(){
  return (sortablePromise ??= import('../src/utility-vendor.js').then(({loadSortable})=>loadSortable()));
}
// PDF → 圖片 and 圖片擷取 build ZIP files with the JSZip global.
async function loadJSZip(){
  return (zipPromise ??= import('../src/utility-vendor.js').then(({loadJSZip})=>loadJSZip()));
}

const toolLoaders={
 organize:()=>Promise.all([import('./organize.js'),import('./organize-export-fix.js'),import('./organize-ux.js')]).then(([base,fix,ux])=>ux.wrapOrganize(fix.wrapOrganize(base.renderOrganize))), split:()=>import('./split.js').then(m=>m.renderSplit), image:()=>import('./image.js').then(m=>m.renderImage), text:()=>import('./text.js').then(m=>m.renderText), pagenum:()=>import('./pagenum.js').then(m=>m.renderPageNum), compress:()=>import('./compress.js').then(m=>m.renderCompress), size:()=>import('./size.js').then(m=>m.renderSize), markdown:()=>import('./markdown.js').then(m=>m.renderMarkdown), metadata:()=>import('./metadata.js').then(m=>m.renderMetadata), extractImages:()=>import('./extract-images.js').then(m=>m.renderExtractImages), crop:()=>import('./crop.js').then(m=>m.renderCrop), watermark:()=>import('./watermark-v285.js').then(m=>m.renderWatermark)
};
const toolCache=new Map(),toolLoading=new Map();
async function prepareTool(name){
  await loadPdfEngine();
  if(name==='organize')await loadSortable();
  if(name==='image'||name==='extractImages')await loadJSZip();
}
async function getTool(name){if(toolCache.has(name))return toolCache.get(name);const loader=toolLoaders[name];if(!loader)return null;if(!toolLoading.has(name))toolLoading.set(name,loader().then(fn=>{toolCache.set(name,fn);toolLoading.delete(name);return fn}).catch(e=>{toolLoading.delete(name);throw e}));return toolLoading.get(name)}

function applyToolShell(name){
  const panel=$('#panel');
  if(!panel||name==='organize')return;
  panel.classList.add('tool-shell');
  const title=panel.querySelector(':scope > h2');
  const desc=title?.nextElementSibling;
  if(title)title.classList.add('tool-title');
  if(desc?.tagName==='P')desc.classList.add('tool-description');
  panel.querySelectorAll('.drop').forEach(el=>el.classList.add('tool-drop'));
  panel.querySelectorAll('input,select,textarea').forEach(el=>el.classList.add('tool-control'));
  const buttons=[...panel.querySelectorAll('button')].filter(b=>!b.classList.contains('mini'));
  const primary=buttons.at(-1);
  if(primary){primary.classList.add('tool-primary');bindActionState(primary)}
  panel.querySelectorAll('#cropGoCurrent,#cropGoAll').forEach(b=>bindActionState(b));
}

// Which tool the panel currently shows; switching shows a loading state instead of the previous tool.
let renderedTool=null;
export async function render(){const toolName=state.tool;$$('.tool').forEach(b=>b.classList.toggle('active',b.dataset.tool===toolName));if(renderedTool!==toolName){renderedTool=null;const panel=$('#panel');if(panel){panel.classList.remove('tool-shell');panel.innerHTML='<div class="flex items-center gap-3 p-8 text-sm text-slate-500 dark:text-slate-400" role="status" aria-busy="true"><span class="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600"></span>載入工具中…</div>'}}let fn;try{await prepareTool(toolName);fn=await getTool(toolName)}catch(e){console.error(e);$('#panel').innerHTML=`<div class="rounded-xl border border-red-200 bg-red-50 p-5 text-red-700"><b>此工具載入失敗</b><p class="mt-2 text-sm">${esc(e.message)}</p><p class="mt-2 text-xs">其他 PDF 工具仍可繼續使用。</p><button id="reload" class="mt-3 rounded-lg bg-red-600 px-4 py-2 text-white" type="button">重新整理</button></div>`;$('#reload').onclick=()=>location.reload();return}if(state.tool!==toolName)return;if(!fn){$('#panel').innerHTML='<div class="rounded-xl border border-amber-200 bg-amber-50 p-5 text-amber-800">找不到此工具，請重新整理頁面。</div>';return}renderedTool=toolName;try{fn({render,addFiles,undo:()=>undo(render),redo:()=>redo(render),toast,esc,getPDF});applyToolShell(toolName)}catch(e){console.error(e);$('#panel').innerHTML=`<div class="rounded-xl border border-red-200 bg-red-50 p-5 text-red-700"><b>工具初始化失敗</b><p class="mt-2 text-sm">${esc(e.message)}</p><button id="reload" class="mt-3 rounded-lg bg-red-600 px-4 py-2 text-white" type="button">重新整理</button></div>`;$('#reload').onclick=()=>location.reload()}}
async function addFiles(files){try{await loadPdfEngine();const docs=await readFiles(files);state.undo.push(state.docs.map(d=>({file:d.file,name:d.name,pages:d.pages.map(p=>({...p}))})));state.redo=[];state.docs.push(...docs);render();toast('已加入 '+docs.length+' 個檔案')}catch(e){toast('讀取失敗：'+e.message)}}
$$('.tool').forEach(b=>b.addEventListener('click',()=>{state.tool=b.dataset.tool;state.selected.clear();render()}));$('#theme').onclick=()=>document.documentElement.classList.toggle('dark');render();
