import {state,toast,humanError} from './core.js';
import {keptPages,opsApply,runExport} from './pipeline.js';
import {photoOptions} from './photo.js';
import {opProblem,OP_LABELS} from './ops.js';
import {saveFile} from './save-file.js';
import {notesStamp} from './notes.js';
import {uncoveredCopies} from './redact.js';

// What 檢視 and 整理頁面 share about the open document: how its pages look with the 加工, whether
// it differs from the files that were opened, and the download itself.

export const isPhoto=file=>file?.type!=='application/pdf';
const sig=s=>JSON.stringify(s,(k,v)=>k==='imageBytes'?(v?v.length:0):v);
export const activeOps=()=>state.opsOrder.filter(t=>state.ops[t]?.on&&!opProblem(t,state.ops[t].settings));

// Changes whenever the pages would look different after 加工. '' = they look like the files themselves.
// `photos`: photos always need the processed copy (整理頁面 can draw them from the file instead).
export function lookKey({photos=false}={}){
  const kept=keptPages(state.docs);
  if(!kept.length)return '';
  const applies=opsApply(state.output.fmt),on=applies?activeOps().filter(t=>t!=='meta'):[];
  // Of the photo options only the page choice changes how pages look.
  const photoPage=photoOptions(state.output).page,hasPhotos=kept.some(p=>isPhoto(p.file)),onPaper=applies&&photoPage==='a4'&&hasPhotos;
  if(!on.length&&!onPaper&&!(photos&&hasPhotos))return '';
  return JSON.stringify([state.output.normalize!==false,photoPage,kept.map(p=>[p.id,p.rotation||0,p.mirror||'none']),on.map(t=>[t,sig(state.ops[t].settings)])]);
}

// The document as it would be downloaded, for comparing.
function contentKey(){
  return JSON.stringify([state.output,state.docs.map(d=>d.pages.map(p=>[p.id,p.rotation||0,p.mirror||'none',p.keep,notesStamp(p)])),activeOps().map(t=>[t,sig(state.ops[t].settings)])]);
}
// Every page of every file, in its own order and untouched, no 標註, nothing filled in and no 加工, and the
// files in the order they were added: nothing to download yet.
const added=d=>Number(d.pages[0]?.id.slice(1));
function untouched(){
  return !activeOps().length&&state.docs.every((d,k)=>(!k||added(d)>added(state.docs[k-1]))&&d.pages.length===d.count&&d.pages.every((p,i)=>
    p.file===d.file&&p.sourceIndex===i&&p.keep&&!p.notes?.length&&!p.fill&&!p.mine&&!(p.rotation%360)&&(!p.mirror||p.mirror==='none')));
}
export const hasUnsavedChanges=()=>!!state.docs.length&&!untouched()&&state.savedKey!==contentKey();

let exporting=false;
export const isExporting=()=>exporting;

// Closing the window, or loading the page again, asks first while something would be lost: changes that
// were not downloaded, files put together in 編輯, a download that is still being made, or text that is
// being typed on the page. The words of the question are the browser's own.
const typing=()=>[...document.querySelectorAll('.note-typing textarea,.note-card :is(textarea,input)')].some(t=>t.value.trim()!==t.defaultValue.trim());
const together=()=>state.view==='edit'&&state.docs.length>1&&state.savedKey!==contentKey();
const wouldBeLost=()=>!!state.docs.length&&(exporting||hasUnsavedChanges()||together()||typing());
globalThis.addEventListener?.('beforeunload',e=>{if(wouldBeLost()){e.preventDefault();e.returnValue=true}}); // returnValue: Edge and Chrome before 119

// A page with a black box that is also there without one (copied before it was drawn, or the file was
// opened twice): ask, because the download would show what the box hides.
function askCopies(at){
  return new Promise(resolve=>{
    const d=document.createElement('dialog');
    d.className='dialog';d.setAttribute('aria-labelledby','copiesTitle');
    d.innerHTML=`<div class="dialog-body"><h3 id="copiesTitle">有相同的頁面沒有遮蔽</h3><p>第 ${at.map(i=>i+1).join('、')} 頁和遮蔽過的頁面是同一頁，但是沒有黑框，內容會照原樣輸出。</p></div><form method="dialog" class="dialog-foot"><button class="btn btn-secondary" value="go">照樣下載</button><button class="btn btn-primary" value="">先不下載</button></form>`;
    d.addEventListener('close',()=>{d.remove();resolve(d.returnValue==='go')},{once:true});
    document.body.append(d);d.showModal();
    d.querySelector('.btn-primary').focus();
  });
}

// Produce the chosen output and download it. Problems are shown as a message.
export async function exportDocument({onProgress,onStart}={}){
  if(exporting)return;
  const blocked=state.opsOrder.filter(t=>state.ops[t]?.on&&opProblem(t,state.ops[t].settings));
  if(blocked.length&&opsApply(state.output.fmt)){toast(`「${OP_LABELS[blocked[0]]}」${opProblem(blocked[0],state.ops[blocked[0]].settings)}，請先編輯或關掉它`,{kind:'error'});return}
  const copies=uncoveredCopies(keptPages(state.docs));
  if(copies.length&&!await askCopies(copies))return;
  if(exporting)return;
  exporting=true;onStart?.();
  const key=contentKey();
  try{
    const res=await runExport(state.docs,state.output,state.ops,{onProgress});
    const taken=new Set(state.docs.flatMap(d=>d.pages.map(p=>p.file.name.toLowerCase())));
    const saved=await saveFile(res.blob,res.name,{taken:[...taken]});
    if(!saved){toast('已取消，檔案沒有儲存');return}
    state.savedKey=key;
    toast([`${saved.downloaded?res.message:res.message.replace('已下載','已儲存')}：${saved.name}`,...res.notes].join('。'));
  }catch(e){console.error(e);toast(humanError(e),{kind:'error'})}
  finally{exporting=false}
}
