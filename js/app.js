import {$,$$,state,toast,undo,redo,readFiles,esc,getPDF} from './core.js';
import {renderOrganize} from './organize.js';
import {renderSplit} from './split.js';
import {renderImage} from './image.js';
import {renderText} from './text.js';
import {renderWatermark} from './watermark.js';
import {renderPageNum} from './pagenum.js';
import {renderCompress} from './compress.js';
import {renderSize} from './size.js';
import {renderMarkdown} from './markdown.js';
import {renderMetadata} from './metadata.js';
import {renderExtractImages} from './extract-images.js';
import {renderCrop} from './crop.js';
if(window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
const tools={organize:renderOrganize,split:renderSplit,compress:renderCompress,size:renderSize,image:renderImage,text:renderText,watermark:renderWatermark,pagenum:renderPageNum,markdown:renderMarkdown,metadata:renderMetadata,extractImages:renderExtractImages,crop:renderCrop};
export function render(){
 $$('.tool').forEach(b=>b.classList.toggle('active',b.dataset.tool===state.tool));
 const fn=tools[state.tool];
 if(!fn){$('#panel').innerHTML='<div class="rounded-xl border border-amber-200 bg-amber-50 p-5 text-amber-800">找不到此工具，請重新整理頁面。</div>';return}
 try{fn({render,addFiles,undo:()=>undo(render),redo:()=>redo(render),toast,esc,getPDF})}
 catch(e){console.error(e);$('#panel').innerHTML=`<div class="rounded-xl border border-red-200 bg-red-50 p-5 text-red-700"><b>工具初始化失敗</b><p class="mt-2 text-sm">${esc(e.message)}</p><button id="reload" class="mt-3 rounded-lg bg-red-600 px-4 py-2 text-white" type="button">重新整理</button></div>`;$('#reload').onclick=()=>location.reload()}
}
async function addFiles(files){try{const docs=await readFiles(files);state.undo.push(state.docs.map(d=>({file:d.file,name:d.name,pages:d.pages.map(p=>({...p}))})));state.redo=[];state.docs.push(...docs);render();toast('已加入 '+docs.length+' 個檔案')}catch(e){toast('讀取失敗：'+e.message)}}
$$('.tool').forEach(b=>b.addEventListener('click',()=>{state.tool=b.dataset.tool;state.selected.clear();render()}));
$('#theme').onclick=()=>document.documentElement.classList.toggle('dark');
render();
