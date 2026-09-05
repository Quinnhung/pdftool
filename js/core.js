export const $=s=>document.querySelector(s); export const $$=s=>[...document.querySelectorAll(s)];
export const state={tool:'organize',docs:[],selected:new Set(),seq:0,undo:[],redo:[],last:null};
export const cache=new Map();
export function esc(s){return String(s).replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c]))}
export function toast(s){const e=$('#status');if(e){$('#statusText').textContent=s;e.classList.remove('hidden');clearTimeout(e._t);e._t=setTimeout(()=>e.classList.add('hidden'),2400)}}
export function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000)}
export function pick(multiple,accept,cb){const i=document.createElement('input');i.type='file';i.multiple=multiple;i.accept=accept;i.onchange=()=>cb([...i.files]);i.click()}
export function bindDrop(id,cb,accept='application/pdf,image/jpeg,image/png',multiple=true){const e=$('#'+id);if(!e)return;['dragenter','dragover'].forEach(t=>e.addEventListener(t,x=>{x.preventDefault();x.stopPropagation();e.classList.add('drag')}));['dragleave','drop'].forEach(t=>e.addEventListener(t,x=>{x.preventDefault();x.stopPropagation();e.classList.remove('drag')}));e.addEventListener('drop',x=>{const files=[...x.dataTransfer.files];cb(multiple?files:files.slice(0,1))});e.addEventListener('click',()=>pick(multiple,accept,cb))}
export async function getPDF(file){if(!window.pdfjsLib)throw Error('PDF.js 尚未載入');const k=file.name+'|'+file.size+'|'+file.lastModified;if(!cache.has(k))cache.set(k,pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise);return cache.get(k)}
export function prunePDFCache(){const active=new Set();state.docs.forEach(d=>d.pages.forEach(p=>{if(p.file?.type==='application/pdf')active.add(p.file.name+'|'+p.file.size+'|'+p.file.lastModified)}));for(const [k,promise] of cache){if(!active.has(k)){cache.delete(k);Promise.resolve(promise).then(doc=>doc?.destroy?.()).catch(()=>{})}}}
export function flat(){const a=[];state.docs.forEach((d,di)=>d.pages.forEach((p,pi)=>a.push({d,di,p,pi})));return a}
function snap(){return state.docs.map(d=>({file:d.file,name:d.name,pages:d.pages.map(p=>({...p}))}))}
export function checkpoint(){state.undo.push(snap());if(state.undo.length>30)state.undo.shift();state.redo=[]}
export function restore(s,render){state.docs=s.map(d=>({file:d.file,name:d.name,pages:d.pages.map(p=>({...p}))}));state.selected.clear();prunePDFCache();render()}
export function undo(render){if(!state.undo.length)return toast('沒有可復原的操作');state.redo.push(snap());restore(state.undo.pop(),render)}
export function redo(render){if(!state.redo.length)return toast('沒有可重做的操作');state.undo.push(snap());restore(state.redo.pop(),render)}
export async function readFiles(files){const good=files.filter(f=>/^(application\/pdf|image\/(jpeg|png))$/.test(f.type));if(!good.length)throw Error('請選擇 PDF、JPG 或 PNG');return Promise.all(good.map(async f=>{const n=f.type==='application/pdf'?(await getPDF(f)).numPages:1;return {file:f,name:f.name.replace(/\.[^.]+$/,''),pages:Array.from({length:n},(_,i)=>({id:'p'+(++state.seq),file:f,sourceIndex:i,rotation:0,keep:true}))}}))}
