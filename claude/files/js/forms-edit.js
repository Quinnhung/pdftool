import {state,toast,checkpoint,esc} from './core.js';
import {multiply} from './pdf-geometry.js';
import {FONT,LINE} from './notes.js';
import {emptyValue,fieldValue,isOn,layoutField,fieldsOf} from './forms.js';

// Filling in the fields of a PDF form in 檢視: real inputs over the pages, and a bar that says so.
// `host` is the one of notes-edit.js, plus reveal(i, top, bottom): bring a part of page i on screen.

let e=null; // {host, bar, session (the input being typed in), timer}
const K=4;  // as for typed notes: laid out larger and scaled back, so phones do not zoom in

export function attach(host){
  detach();
  const mine=e={host,bar:null,session:null,timer:0,off:[]};
  const on=(type,fn)=>{host.scroll.addEventListener(type,fn);mine.off.push(()=>host.scroll.removeEventListener(type,fn))};
  on('input',ev=>{const w=wired(ev.target);if(w)edited(w,ev.target)});
  on('focusin',()=>{e.session=null});
  on('keydown',key);
  look();
}
export function detach(){
  if(!e)return;
  const old=e;e=null;
  clearTimeout(old.timer);old.off.forEach(f=>f());old.bar?.remove();
}
// While fields are being made, those are shown by notes-edit.js.
const field=i=>fieldsOf(e.host.pages()[i],{own:!e.host.designing()});
const wired=el=>el.closest?.('.vw-field')?.wired;

// ---------- the bar ----------
export async function look(){
  if(!e)return;
  const mine=e,turn=e.turn={};
  for(let i=0;i<mine.host.pages().length;i++){
    const list=await field(i);
    if(e!==mine||mine.turn!==turn)return;
    if(list.some(f=>!f.readOnly)){if(!e.bar)showBar();return}
  }
  // The last field was taken out again.
  mine.bar?.remove();mine.bar=null;mine.host.root.classList.remove('has-form');
}
function showBar(){
  const bar=e.bar=document.createElement('div');
  bar.className='form-bar';bar.setAttribute('role','region');bar.setAttribute('aria-label','填寫表單');
  bar.innerHTML=`<p><b>這份 PDF 有可以填寫的欄位</b><span>（藍底），點一下就能填，按 Tab 到下一個。</span></p><button class="btn btn-ghost btn-sm" type="button" data-form="clear">清除填寫內容</button><button class="btn btn-secondary btn-sm" type="button" data-form="next">下一個欄位</button>`;
  bar.querySelector('[data-form=clear]').onclick=clear;
  bar.querySelector('[data-form=next]').onclick=()=>go(1);
  // The caret stays where it is, so the next field is the one after it.
  bar.onmousedown=ev=>{if(ev.target.closest('[data-form=next]'))ev.preventDefault()};
  e.host.root.prepend(bar);e.host.root.classList.add('has-form');
}

// ---------- the fields of a page ----------
export async function paint(i){
  const mine=e,list=await field(i);
  if(e!==mine)return;
  const sheet=e.host.sheets[i],f=e.host.frames[i],old=sheet.querySelector('.vw-fields');
  if(!f||!sheet.querySelector('.vw-text')){old?.remove();return}
  if(!list.length){old?.remove();return}
  const page=e.host.pages()[i],box=document.createElement('div'),had=old?.contains(document.activeElement)?wired(document.activeElement)?.f.id:null;
  box.className='vw-fields';
  for(const x of list)box.append(input(i,x,fieldValue(page,x),f));
  old?.remove();
  const above=sheet.querySelector('.vw-notes');
  if(above)above.before(box);else sheet.append(box);
  if(had)box.querySelector(`[data-f="${had}"]`)?.focus({preventScroll:true});
}
function input(i,f,value,frame){
  const wrap=document.createElement('div'),type=f.kind;let el;
  wrap.className=`vw-field is-${type}`;
  if(f.readOnly)wrap.classList.add('fixed');
  if(f.required){wrap.classList.add('must')}
  const m=multiply(frame.view,f.m);
  wrap.style.cssText=`width:${f.w*K}px;height:${f.h*K}px;transform:matrix(${[m[0]/K,m[1]/K,m[2]/K,m[3]/K,m[4],m[5]]})`;
  if(type==='text')el=document.createElement(f.multi?'textarea':'input');
  else if(type==='choice'&&!f.custom){
    el=document.createElement('select');
    if(!f.combo){el.size=2;el.multiple=f.many}
    const known=f.options.some(o=>o.exportValue===value)||f.many;
    el.innerHTML=(known?'':'<option value=""></option>')+f.options.map(o=>`<option value="${esc(o.exportValue)}">${esc(o.displayValue)}</option>`).join('');
  }else el=document.createElement('input');
  if(type==='check'||type==='radio'){el.type=type==='check'?'checkbox':'radio';if(type==='radio')el.name=`form-${i}-${f.name}`}
  else if(f.password)el.type='password';
  if(type==='choice'&&f.custom){
    const id=`opts-${i}-${f.id}`,d=document.createElement('datalist');
    d.id=id;d.innerHTML=f.options.map(o=>`<option value="${esc(o.displayValue)}"></option>`).join('');el.setAttribute('list',id);wrap.append(d);
  }
  el.dataset.f=f.id;el.setAttribute('aria-label',f.label);el.title=f.required?`${f.label}（必填）`:f.label;if(f.required)el.required=true;
  el.autocomplete='off';el.spellcheck=false;
  if(f.maxLen&&type==='text')el.maxLength=f.maxLen;
  if(f.readOnly){if(type==='text')el.readOnly=true;else el.disabled=true}
  wrap.wired={i,f};wrap.append(el);
  put(el,f,value);
  return wrap;
}
// Show a value in its input, with the size it has in the download.
function put(el,f,value){
  if(f.kind==='check'||f.kind==='radio'){el.checked=isOn(f,value);return}
  if(el.multiple)[...el.options].forEach(o=>{o.selected=value.includes(o.value)});
  else{const v=f.kind==='choice'&&f.custom?f.options.find(o=>o.exportValue===value)?.displayValue??value:String(value);if(el.value!==v)el.value=v}
  const made=layoutField(f,value),pad=(2+(f.line||0))*K;
  el.style.cssText=`font:400 ${made.size*K}px/${LINE} ${FONT};color:${f.color};text-align:${['left','center','right'][f.align]||'left'};padding:${el.tagName==='TEXTAREA'?`${Math.min(2*K,pad)}px ${pad}px`:`0 ${pad}px`}`;
  if(made.cell)el.style.letterSpacing=`${Math.max(0,made.cell-made.size*.56)*K}px`;
}
function read(el,f){
  if(f.kind==='check'||f.kind==='radio')return el.checked?f.on:'Off';
  if(el.multiple)return [...el.selectedOptions].map(o=>o.value);
  if(f.kind==='choice'&&f.custom)return f.options.find(o=>o.displayValue===el.value)?.exportValue??el.value;
  return el.value;
}

// ---------- changing ----------
function edited({i,f},el){
  const value=read(el,f),text=f.kind==='text'||f.custom;
  // Typing in one field is one step for 復原.
  if(!text||e.session!==el)checkpoint();
  e.session=text?el:null;
  const file=e.host.pages()[i].file,fill={...e.host.pages()[i].fill};
  if(String(value)===String(f.value))delete fill[f.name];else fill[f.name]=value;
  store(file,fill);
  sync(el);
  if(text)put(el,f,value);
  e.host.typed();
  clearTimeout(e.timer);e.timer=setTimeout(()=>e?.host.changed(),500);
}
function store(file,fill){
  const some=Object.keys(fill).length>0;
  for(const d of state.docs)for(const p of d.pages)if(p.file===file){if(some)p.fill=fill;else delete p.fill}
}
// Bring all inputs in line with the values; `except` is the one being used.
export function sync(except){
  if(!e)return;
  for(const w of e.host.scroll.querySelectorAll('.vw-field')){
    const el=w.querySelector('input,textarea,select');
    if(el!==except)put(el,w.wired.f,fieldValue(e.host.pages()[w.wired.i],w.wired.f));
  }
}
async function clear(){
  const mine=e,made=new Map();
  for(let i=0;i<mine.host.pages().length;i++){
    const list=await field(i);
    if(e!==mine)return;
    const p=mine.host.pages()[i];
    if(!made.has(p.file))made.set(p.file,{...p.fill});
    const fill=made.get(p.file);
    for(const f of list)if(!f.readOnly){const v=emptyValue(f);if(String(v)===String(f.value))delete fill[f.name];else fill[f.name]=v}
  }
  checkpoint();e.session=null;
  for(const [file,fill] of made)store(file,fill);
  sync();e.host.changed();
  e.host.scroll.focus({preventScroll:true});
  toast('已清除填寫的內容，按 Ctrl+Z 可以復原');
}

// ---------- from field to field ----------
function key(ev){
  const w=wired(ev.target);
  if(!w)return;
  if(ev.key==='Escape'&&!ev.isComposing){ev.preventDefault();ev.stopPropagation();e.host.scroll.focus({preventScroll:true})}
  else if(ev.key==='Tab'&&!ev.altKey&&!ev.ctrlKey&&!ev.metaKey){
    // Fields further on may not be on screen yet, so the browser cannot find them.
    if(isLast(w,ev.shiftKey?-1:1))return;
    ev.preventDefault();go(ev.shiftKey?-1:1,w);
  }
}
const stops=(list,page)=>{
  // One stop for a group of round buttons: the chosen one, else the first.
  const groups=new Map();
  for(const f of list)if(f.kind==='radio'&&!f.readOnly&&(!groups.has(f.name)||isOn(f,fieldValue(page,f))))groups.set(f.name,f.id);
  return list.filter(f=>!f.readOnly&&(f.kind!=='radio'||groups.get(f.name)===f.id));
};
let ends={};
function isLast(w,dir){const at=`${w.i}|${w.f.kind==='radio'?w.f.name:w.f.id}`;return ends.host===e.host&&at===(dir>0?ends.last:ends.first)}
async function go(dir,from=wired(document.activeElement)){
  const mine=e,pages=mine.host.pages(),n=pages.length,mark=(i,f)=>`${i}|${f.kind==='radio'?f.name:f.id}`;
  let i=from?from.i:mine.host.current(),k=-1;
  if(from){
    const list=stops(await field(i),pages[i]);
    k=list.findIndex(f=>mark(i,f)===mark(i,from.f))+dir;
    if(list[k])return focus(i,list[k]);
    i+=dir;
  }
  for(let tried=0;tried<n&&(from?i>=0&&i<n:true);tried++,i+=dir){
    const at=from?i:(i+n)%n,list=stops(await field(at),pages[at]);
    if(e!==mine)return;
    if(list.length)return focus(at,dir>0?list[0]:list[list.length-1]);
  }
  if(from){
    // Remember the end, so the next Tab leaves the form.
    if(ends.host!==mine.host)ends={host:mine.host};
    ends[dir>0?'last':'first']=mark(from.i,from.f);
    if(dir>0)toast('這是最後一個欄位');
  }
}
async function focus(i,f){
  const mine=e,frame=await mine.host.frame(i);
  if(e!==mine||!frame)return;
  const m=multiply(frame.view,f.m),ys=[m[5],m[5]+m[1]*f.w,m[5]+m[3]*f.h,m[5]+m[1]*f.w+m[3]*f.h];
  mine.host.reveal(i,Math.min(...ys)/frame.H,Math.max(...ys)/frame.H);
  for(let t=0;t<60;t++){
    const el=mine.host.sheets[i].querySelector(`.vw-fields [data-f="${f.id}"]`);
    if(e!==mine)return;
    if(el){el.focus({preventScroll:true});if(el.select&&f.kind==='text')el.select();return}
    await new Promise(r=>setTimeout(r,50));
  }
}
