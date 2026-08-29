import {$,$$,state,toast,undo,redo,readFiles,esc,getPDF} from './core.js';
import {renderOrganize} from './organize.js';
import {renderSplit} from './split.js';
import {renderImage} from './image.js';
import {renderText} from './text.js';
import {renderPageNum} from './pagenum.js';
import {renderCompress} from './compress.js';
import {renderSize} from './size.js';
import {renderMarkdown} from './markdown.js';
import {renderMetadata} from './metadata.js';
import {renderExtractImages} from './extract-images.js';
import {renderCrop} from './crop.js';
// V3.0: workerSrc is configured by src/main.js from the pinned local pdfjs-dist package.
// Keep the legacy CDN fallback only for direct loading of js/app.js outside the Vite build.
if(window.pdfjsLib && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
  pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}
const tools={organize:renderOrganize,split:renderSplit,compress:renderCompress,size:renderSize,image:renderImage,text:renderText,watermark:null,pagenum:renderPageNum,markdown:renderMarkdown,metadata:renderMetadata,extractImages:renderExtractImages,crop:renderCrop};
let watermarkLoading=null;
async function getTool(name){
  if(name!=='watermark') return tools[name];
  if(tools.watermark) return tools.watermark;
  if(!watermarkLoading) watermarkLoading=import('./watermark-v285.js').then(m=>{tools.watermark=m.renderWatermark;return m.renderWatermark}).catch(e=>{watermarkLoading=null;throw e});
  return watermarkLoading;
}
export async function render(){
 const toolName=state.tool;
 $$('.tool').forEach(b=>b.classList.toggle('active',b.dataset.tool===toolName));
 let fn;
 try{fn=await getTool(toolName)}catch(e){console.error(e);$('#panel').innerHTML=`<div class="rounded-xl border border-red-200 bg-red-50 p-5 text-red-700"><b>此工具載入失敗</b><p class="mt-2 text-sm">${esc(e.message)}</p><p class="mt-2 text-xs">其他 PDF 工具仍可繼續使用。</p></div>`;return}
 if(state.tool!==toolName)return;
 if(!fn){$('#panel').innerHTML='<div class="rounded-xl border border-amber-200 bg-amber-50 p-5 text-amber-800">找不到此工具，請重新整理頁面。</div>';return}
 try{fn({render,addFiles,undo:()=>undo(render),redo:()=>redo(render),toast,esc,getPDF})}
 catch(e){console.error(e);$('#panel').innerHTML=`<div class="rounded-xl border border-red-200 bg-red-50 p-5 text-red-700"><b>工具初始化失敗</b><p class="mt-2 text-sm">${esc(e.message)}</p><button id="reload" class="mt-3 rounded-lg bg-red-600 px-4 py-2 text-white" type="button">重新整理</button></div>`;$('#reload').onclick=()=>location.reload()}
}
async function addFiles(files){try{const docs=await readFiles(files);state.undo.push(state.docs.map(d=>({file:d.file,name:d.name,pages:d.pages.map(p=>({...p}))})));state.redo=[];state.docs.push(...docs);render();toast('已加入 '+docs.length+' 個檔案')}catch(e){toast('讀取失敗：'+e.message)}}
$$('.tool').forEach(b=>b.addEventListener('click',()=>{state.tool=b.dataset.tool;state.selected.clear();render()}));
$('#theme').onclick=()=>document.documentElement.classList.toggle('dark');
render();
