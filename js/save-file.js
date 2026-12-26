import {download} from './core.js';

// Saving the result. Chrome and Edge on a computer ask for the folder and the name; everywhere
// else (Firefox, Safari, phones) the browser's own download is used.

export const canPick=()=>typeof window.showSaveFilePicker==='function';

// A single file gets a name of its own, so the original in the same folder is not replaced by
// accident: 規章.pdf → 規章_修改.pdf → 規章_修改2.pdf
export function suggestName(name,taken=[]){
  if(!taken.includes(name.toLowerCase()))return name;
  const [,base,ext]=name.match(/^(.*?)(\.[^.]+)?$/),m=base.match(/^(.*_修改)(\d*)$/);
  return suggestName((m?m[1]+(Number(m[2]||1)+1):base+'_修改')+(ext||''),taken);
}

// Where the first opened file is (only known when it was opened from Windows).
let home=null;
export const setHome=handle=>{home=handle};

const extension=name=>(name.match(/\.[a-z0-9]+$/i)||['.pdf'])[0].toLowerCase();
const KINDS={'.pdf':'PDF 文件','.zip':'ZIP 壓縮檔','.xlsx':'Excel 活頁簿','.txt':'文字檔','.md':'Markdown','.jpg':'JPG 圖片','.png':'PNG 圖片','.webp':'WebP 圖片'};

async function ask(name,blob){
  const ext=extension(name),options={id:'qpdf-output',suggestedName:name,types:[{description:KINDS[ext]||'檔案',accept:{[blob.type.split(';')[0]||'application/octet-stream']:[ext]}}]};
  if(home){
    try{return await window.showSaveFilePicker({...options,startIn:home})}
    catch(e){if(e.name==='AbortError'||e.name==='SecurityError')throw e}
  }
  return window.showSaveFilePicker(options);
}

// The browser only opens its window shortly after a click. When making the file took longer, a
// small dialog asks for that click.
function askAgain(name,blob){return new Promise((resolve,reject)=>{
  const d=document.createElement('dialog');
  d.className='dialog';d.setAttribute('aria-labelledby','saveTitle');
  d.innerHTML='<div class="dialog-body"><h3 id="saveTitle">檔案準備好了</h3><p></p></div><div class="dialog-foot"><button class="btn btn-secondary" type="button" data-cancel>取消</button><button class="btn btn-primary" type="button" data-save>選擇儲存位置</button></div>';
  d.querySelector('p').textContent=name;
  let done=false;
  const finish=(f,v)=>{done=true;d.close();f(v)};
  d.addEventListener('close',()=>{d.remove();if(!done)resolve(null)});
  d.querySelector('[data-cancel]').onclick=()=>d.close();
  d.querySelector('[data-save]').onclick=()=>ask(name,blob).then(h=>finish(resolve,h),e=>e.name==='AbortError'?d.close():finish(reject,e));
  document.body.append(d);d.showModal();d.querySelector('[data-save]').focus();
})}

// → {name} once saved, {name, downloaded:true} for a plain download, or null when cancelled.
export async function saveFile(blob,name,{taken=[]}={}){
  if(!canPick()){download(blob,name);return {name,downloaded:true}}
  const wanted=suggestName(name,taken);let handle;
  try{
    handle=await ask(wanted,blob).catch(e=>{if(e.name==='SecurityError')return askAgain(wanted,blob);throw e});
  }catch(e){
    if(e.name==='AbortError')return null;
    // The window is not allowed here (company rules, for example).
    console.warn(e);download(blob,name);return {name,downloaded:true};
  }
  if(!handle)return null;
  try{
    const w=await handle.createWritable();
    await w.write(blob);await w.close();
  }catch(e){
    console.error(e);
    throw new Error(`無法存成「${handle.name}」：檔案可能正被其他程式開啟，或資料夾不允許寫入。請換個名稱或位置再試一次`);
  }
  return {name:handle.name};
}
