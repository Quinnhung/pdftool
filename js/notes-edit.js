import {state,toast,checkpoint,undo,redo} from './core.js';
import {icon} from './icons.js';
import {applyMatrix,invert} from './pdf-geometry.js';
import {FONT,LINE,noteColors,newId,canMove,noteMatrix,newMatrix,moveNote,MEMO,MEMO_INK,MEMO_SIZE,noteBox,mapBox,REDACT_PAD,layoutText,baseline,arrowHead,strike,noteLabel} from './notes.js';
import {foldRadicals} from './text-extract.js';
import {askSignature} from './sign.js';
import {FIELD_TOOLS,readNames,defaultRect,cellRect,makeField,copyField,snapPoint,convertFields,settingsHtml,applySettings,kindName} from './fields-edit.js';

// The 標註 tools of 檢視: the bar, drawing and typing on the pages, choosing and changing a note.
//
// `host` is what 檢視 lends: root, scroll, sheets[], pages() , frames[] ({view, W, H} of the pages
// that are drawn), frame(i) (the same, worked out when needed), current(), changed(), render().

// 遮蔽 stands apart from 方框: one takes the content away, the other only draws around it.
const SEP=['sep'];
const TOOLS=[['cur','cursor','選取'],['text','type','文字'],['hl','marker','螢光筆'],['ul','underline','底線'],['st','strike','刪除線'],['line','line','線條'],['arrow','arrow','箭頭'],['box','box','方框'],['memo','memo','便利貼'],['sign','sign','簽名／蓋章'],SEP,['redact','redact','遮蔽'],SEP,['fields','form','表單欄位']];
const DRAWN=new Set(['hl','ul','st','line','arrow','box','redact',...FIELD_TOOLS.slice(1).map(t=>t[0])]);
const SIZES=[8,9,10,11,12,14,16,18,20,24,28,32,40,48,60,72],WIDTH=2;
const SVG='http://www.w3.org/2000/svg';
// Kept for the next note, also after 完成.
const last={size:14,bold:false,color:{}};
const colorOf=type=>last.color[type]||noteColors(type)[0][1];

let e=null; // {host, tool (null while 標註 is closed), sel:{i,id}, draft:{i,note}, typing, press, touches}

export function attach(host){
  detach();
  const mine=e={host,tool:null,sel:null,draft:null,typing:null,press:null,over:null,card:null,design:false,inFile:false,touches:new Map(),off:[]};
  const on=(el,type,fn,opt)=>{el.addEventListener(type,fn,opt);mine.off.push(()=>el.removeEventListener(type,fn,opt))};
  on(host.scroll,'pointerdown',down,true);
  on(host.scroll,'click',click);
  on(host.scroll,'dblclick',ev=>{let n=e.tool==='cur'&&(hit(ev)||e.over);if(n?.note.type==='text'){ev.preventDefault();type(n.i,n.note)}else if(e.design&&(n=hit(ev)||e.over)){ev.preventDefault();openSettings(n.i,n.note.id)}});
  on(document,'pointermove',move);
  on(document,'pointerup',up);
  on(document,'pointercancel',cancel);
}
export function detach(){
  if(!e)return;
  finishTyping();
  const old=e;e=null;
  old.off.forEach(f=>f());old.bar?.remove();old.float?.remove();
}
export const isNoting=()=>!!e?.tool;
// Are fields being made (表單欄位), rather than 標註?
export const isDesigning=()=>!!e?.design;
export const finishTyping=()=>{commit();closeCard()};

const notesOf=i=>e.host.pages()[i].notes||[];
const chosen=()=>e.sel&&notesOf(e.sel.i).find(n=>n.id===e.sel.id)||null;
const phone=()=>matchMedia('(max-width:1023px)').matches;

// ---------- changing ----------
// `join`: part of the same step for 復原 (holding an arrow key).
function setNotes(i,list,{join=false}={}){
  const p=e.host.pages()[i];
  if(!join)checkpoint();
  if(list.length)p.notes=list;else delete p.notes;
  paint(i);showBar();e.host.changed();
}
const add=(i,note)=>setNotes(i,[...notesOf(i),note]);
const change=(i,id,edit,o)=>setNotes(i,notesOf(i).map(n=>n.id===id?edit(n):n),o);
function remove(){
  const n=chosen();if(!n)return;
  const {i,id}=e.sel;e.sel=null;
  setNotes(i,notesOf(i).filter(x=>x.id!==id));
  e.host.scroll.focus({preventScroll:true});
}
// Do the pages stay the same, so only 標註 and filled-in fields change?
const onlyMarks=snap=>{
  const how=docs=>docs.flatMap(d=>d.pages.map(p=>[p.id,p.rotation||0,p.mirror||'none',p.keep].join())).join('|');
  return !!snap?.length&&how(snap)===how(state.docs);
};
export function step(back){
  finishTyping();
  const stack=back?state.undo:state.redo;
  // Without the bar, changes made in 編輯 are not undone from here.
  if(!e.tool&&!onlyMarks(stack[stack.length-1]))return;
  // The first step is opening the file; that is not undone from here.
  if(!stack.length||(back&&!stack[stack.length-1].length))return toast(back?'沒有可以復原的操作':'沒有可以重做的操作');
  (back?undo:redo)(()=>e.host.render());
  if(e?.tool)showBar();
}

// ---------- opening, the bar ----------
export function open(){
  if(!e||e.tool)return;
  const {root}=e.host,bar=e.bar=document.createElement('div');
  bar.className='note-bar';
  bar.innerHTML=`<div class="note-tools" role="toolbar"></div>
    <div class="note-side"><div class="note-opts"></div></div>
    <div class="note-acts"><button class="btn btn-ghost btn-icon" type="button" data-act="undo" aria-label="復原（Ctrl+Z）" title="復原（Ctrl+Z）">${icon('undo')}</button><button class="btn btn-ghost btn-icon" type="button" data-act="redo" aria-label="重做（Ctrl+Shift+Z）" title="重做（Ctrl+Shift+Z）">${icon('redo')}</button><button class="btn btn-secondary" type="button" data-act="done">完成</button></div>`;
  e.float=document.createElement('div');e.float.className='note-float';e.float.hidden=true;
  e.opts=bar.querySelector('.note-opts');
  bar.onclick=onBar;e.opts.onclick=onOptions;
  // The buttons must not take the caret out of text that is being typed.
  const hold=ev=>{if(e?.typing&&ev.target.closest('.note-opts'))ev.preventDefault()};
  bar.onmousedown=hold;e.float.onmousedown=hold;
  root.prepend(bar);e.host.scroll.querySelector('.vw-pages').append(e.float);
  root.classList.add('noting');
  document.documentElement.classList.add('noting');
  setDesign(false);
}
// Switch between the tools for 標註 and those for 表單欄位.
function setDesign(on){
  finishTyping();
  e.design=on;e.inFile=false;
  e.host.root.classList.toggle('designing',on);
  const box=e.bar.querySelector('.note-tools');
  box.setAttribute('aria-label',on?'表單欄位工具':'標註工具');
  box.innerHTML=(on?`<button type="button" data-tool="notes" title="回到標註">${icon('chevLeft',16)}<span>標註</span></button><span class="vw-sep"></span>`:'')
    +(on?FIELD_TOOLS:TOOLS).map(([k,ic,label])=>k==='sep'?'<span class="vw-sep"></span>':`<button type="button" data-tool="${k}" ${k==='fields'?'':'aria-pressed="false"'} title="${label}">${icon(ic,16)}<span>${label}</span></button>`).join('');
  setTool('cur');
  e.host.designed();
  if(on){const mine=e;readNames().then(some=>{if(e===mine&&e.design){e.inFile=some;showBar()}})}
}
export function close(){
  if(!e?.tool)return;
  finishTyping();
  const designed=e.design;
  e.tool=null;e.sel=e.draft=e.press=null;e.design=false;
  e.bar.remove();e.float.remove();e.bar=e.float=e.opts=null;
  e.host.root.classList.remove('noting','designing');delete e.host.root.dataset.tool;
  document.documentElement.classList.remove('noting');
  paintAll();e.host.changed();
  if(designed)e.host.designed();
}
function setTool(t){
  finishTyping();
  e.tool=t;e.host.root.dataset.tool=t;
  if(t!=='cur')getSelection().removeAllRanges();
  const old=e.sel;e.sel=null;
  if(old)paint(old.i);
  paintAll();showBar();
}
function onBar(ev){
  const b=ev.target.closest('button');
  if(b?.dataset.act==='undo')step(true);
  else if(b?.dataset.act==='redo')step(false);
  else if(b?.dataset.act==='done')close();
  else if(b?.dataset.tool==='sign')sign();
  else if(b?.dataset.tool==='fields')setDesign(true);
  else if(b?.dataset.tool==='notes')setDesign(false);
  else if(b?.dataset.tool){
    setTool(b.dataset.tool);
    // From the keyboard there is no place to click: start in the middle of the page.
    if(b.dataset.tool==='text'&&!ev.detail)typeInMiddle();
    if(b.dataset.tool==='memo'&&!ev.detail)memoInMiddle();
    if(b.dataset.tool==='redact'){if(!ev.detail)redactInMiddle();redactTip()}
    if(b.dataset.tool.startsWith('f-')&&!ev.detail)fieldInMiddle(b.dataset.tool);
  }
}
// The settings of the chosen note, or of the next one: next to the note on a computer, in the bar otherwise.
function showBar(){
  if(!e?.bar)return;
  const n=e.typing?.note||chosen(),type=n?.type||(e.tool==='cur'||e.tool==='sign'?'':e.tool);
  e.bar.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tool===e.tool)));
  e.bar.querySelector('[data-act=undo]').disabled=!state.undo.length||!state.undo[state.undo.length-1].length;
  e.bar.querySelector('[data-act=redo]').disabled=!state.redo.length;
  const o=e.opts,had=o.contains(document.activeElement)?document.activeElement.dataset.k:'',color=n?.color||colorOf(type),size=n?.size||last.size,bold=n?n.bold:last.bold;
  const btn=(k,ic,label,extra='')=>`<button class="btn btn-ghost btn-icon" type="button" data-k="${k}" aria-label="${label}" title="${label}" ${extra}>${ic}</button>`;
  if(e.design)o.innerHTML=n?`<span class="note-what">${kindName(n)}</span>${btn('set',icon('gear',16),'設定（Enter）')}${btn('copy',icon('copy',16),'再放一個（Ctrl+D）')}${btn('del',icon('trash',16),'刪除（Delete）')}`
    :e.tool!=='cur'?'<span class="note-tip">在頁面上拖出範圍，或點一下放一個</span>'
    :e.inFile?'<button class="btn btn-secondary btn-sm" type="button" data-k="convert">修改檔案原有的欄位</button>':'<span class="note-tip">選一種欄位，再到頁面上放</span>';
  else o.innerHTML=(type==='redact'&&!n?'<span class="note-tip">拖出黑框蓋住內容，蓋大一點比較安全</span>':'')
    +(type&&type!=='sign'&&type!=='redact'?`<div class="note-colors" role="radiogroup" aria-label="顏色">${noteColors(type).map(([name,c])=>`<button type="button" role="radio" aria-checked="${c===color}" aria-label="${name}" title="${name}" data-k="c${c}" data-color="${c}" style="--c:${c}"></button>`).join('')}</div>`:'')
    +(type==='text'?`${btn('small',icon('minus',16),'字縮小')}<output class="tnum" aria-label="字級">${size}</output>${btn('big',icon('plus',16),'字放大')}${btn('bold','<b>B</b>','粗體',`aria-pressed="${!!bold}"`)}`:'')
    +(n&&!e.typing?`${n.type==='text'||n.type==='memo'?btn('edit',icon('pen',16),n.type==='memo'?'打開便利貼':'修改文字'):''}${btn('del',icon('trash',16),'刪除（Delete）')}`:'');
  // While fields are put down one after another, nothing may lie over the next place.
  const where=n&&!phone()&&!((e.design||e.tool==='redact')&&e.tool!=='cur')?e.float:e.bar.querySelector('.note-side');
  if(o.parentNode!==where){where.append(o)}
  e.float.hidden=where!==e.float;
  if(where===e.float)placeFloat(n);
  if(had)[...o.querySelectorAll('button')].find(b=>b.dataset.k===had)?.focus();
}
function placeFloat(n){
  const i=e.typing?.i??e.sel.i,sheet=e.host.sheets[i],f=e.host.frames[i];
  if(!f){e.float.hidden=true;return}
  const z=sheet.offsetWidth/f.W,[x,y,w,h]=mapBox(noteMatrix(n,f.view),noteBox(n)).map(v=>v*z),s=e.host.scroll,fw=e.float.offsetWidth,fh=e.float.offsetHeight;
  let top=sheet.offsetTop+y-fh-14;
  if(top<s.scrollTop+4)top=sheet.offsetTop+y+h+14;
  e.float.style.top=`${Math.max(4,top)}px`;
  e.float.style.left=`${Math.max(s.scrollLeft+8,Math.min(sheet.offsetLeft+x+w/2-fw/2,s.scrollLeft+s.clientWidth-fw-8))}px`;
}
function onOptions(ev){
  const b=ev.target.closest('button');if(!b)return;
  ev.stopPropagation();
  const k=b.dataset.k,n=e.typing?.note||chosen(),type=n?.type||e.tool;
  if(k==='del')return remove();
  if(k==='set')return openSettings(e.sel.i,n.id);
  if(k==='copy')return again();
  if(k==='convert')return convert();
  if(k==='edit')return editChosen();
  let edit;
  if(b.dataset.color){last.color[type]=b.dataset.color;edit={color:b.dataset.color}}
  else if(k==='bold'){last.bold=!(n?n.bold:last.bold);edit={bold:last.bold}}
  else{
    const now=n?.size||last.size,next=k==='big'?SIZES.find(s=>s>now):[...SIZES].reverse().find(s=>s<now);
    if(!next)return;
    last.size=next;edit={size:next};
  }
  if(e.typing){Object.assign(e.typing.note,edit);fitTyping();showBar()}
  else if(n)change(e.sel.i,n.id,x=>({...x,...edit}));
  else showBar();
}

// ---------- showing the notes of a page ----------
const el=(name,attrs,...kids)=>{const x=document.createElementNS(SVG,name);for(const [k,v] of Object.entries(attrs))x.setAttribute(k,v);x.append(...kids);return x};
function shape(n){
  if(n.type==='field'){
    const [x,y,w,h]=n.rect,look={fill:'#DBEAFE','fill-opacity':.85,stroke:'#2563EB','stroke-width':1,'stroke-dasharray':'3 2'},t=el('title',{},n.label),tick=n.kind==='check'||n.kind==='radio',size=Math.min(10,h*.62),room=Math.floor((w-(n.kind==='choice'?14:6))/size),s=(n.required?'＊':'')+n.label;
    const out=[t,n.kind==='radio'?el('ellipse',{cx:x+w/2,cy:y+h/2,rx:w/2,ry:h/2,...look}):el('rect',{x,y,width:w,height:h,...look})];
    if(!tick&&room>0)out.push(el('text',{x:x+3,y:y+(n.multi?size*1.2:h/2+size*.36),fill:'#1E3A8A','font-size':size,style:`font-family:${FONT.replace(/"/g,"'")}`},s.length>room?s.slice(0,Math.max(1,room-1))+'…':s));
    if(n.kind==='choice')out.push(el('path',{d:`M${x+w-11} ${y+h/2-2}l3.5 4 3.5-4`,fill:'none',stroke:'#1E3A8A'}));
    return out;
  }
  const color=n.color,stroke={fill:'none',stroke:color,'stroke-width':n.width,'stroke-linecap':'round','stroke-linejoin':'round'},grip={fill:'none',stroke:'transparent','stroke-width':14,class:'note-grip'};
  if(n.type==='hl')return n.rects.map(([x,y,width,height])=>el('rect',{x,y,width,height,fill:color}));
  if(n.rects)return n.rects.flatMap(r=>{const s=strike(n.type,r);return [el('rect',{x:r[0],y:r[1],width:r[2],height:r[3],fill:'transparent'}),el('rect',{x:r[0],y:s.y-s.width/2,width:r[2],height:s.width,fill:color})]});
  if(n.type==='box'){const [x,y,width,height]=n.rect,r={x,y,width,height};return [el('rect',{...r,...stroke}),el('rect',{...r,...grip})]}
  // As large as it will be in the download; the red line is only shown here.
  if(n.type==='redact'){const [x,y,w,h]=n.rect,p=REDACT_PAD;return [el('rect',{x:x-p,y:y-p,width:w+2*p,height:h+2*p,fill:'#000',stroke:'#DC2626','stroke-width':1.5})]}
  if(n.type==='sign'){const [x,y,width,height]=n.rect;return [el('rect',{x,y,width,height,fill:'transparent'}),el('image',{x,y,width,height,href:n.src,preserveAspectRatio:'none'})]}
  if(n.type==='memo'){
    const [x,y,w,h]=n.rect,d=pts=>'M'+pts.map(([a,b])=>`${x+a*w} ${y+b*h}`).join('L'),line={fill:'none',stroke:MEMO_INK,'stroke-width':w*.05};
    return [el('path',{d:d(MEMO.sheet)+'Z',fill:color,stroke:MEMO_INK,'stroke-width':w*.05}),...[MEMO.fold,...MEMO.lines].map(l=>el('path',{d:d(l),...line}))];
  }
  if(n.type==='text'){
    const [x,y,width,height]=noteBox(n);
    return [el('rect',{x,y,width,height,fill:'transparent'}),...layoutText(n).lines.map((s,i)=>el('text',{x:n.x,y:n.y+(i*LINE+baseline())*n.size,fill:color,'font-size':n.size,'font-weight':n.bold?700:400,style:`font-family:${FONT.replace(/"/g,"'")}`},s))];
  }
  const d=`M${n.a}L${n.b}`,[p,q]=n.type==='arrow'?arrowHead(n.a,n.b,n.width):[];
  return [el('path',{d:p?`${d}M${p}L${n.b}L${q}`:d,...stroke}),el('path',{d,...grip})];
}
export function paint(i){
  const sheet=e?.host.sheets[i],f=e?.host.frames[i];
  if(!sheet)return;
  const focused=sheet.querySelector('.vw-notes')?.contains(document.activeElement);
  sheet.querySelectorAll('.vw-notes,.note-ui').forEach(x=>{if(x!==e.typing?.box)x.remove()});
  if(!f)return;
  const draft=e.draft?.i===i?e.draft.note:null,list=notesOf(i).filter(n=>n.id!==draft?.id&&n.id!==(e.typing?.i===i&&e.typing.note.id));
  if(draft)list.push(draft);
  // The black lies over everything else, as in the download.
  list.sort((a,b)=>(a.type==='redact')-(b.type==='redact'));
  // Fields are inputs (forms-edit.js) unless they are being made.
  if(!e.design)for(let k=list.length-1;k>=0;k--)if(list[k].type==='field')list.splice(k,1);
  if(!list.length)return;
  const svg=el('svg',{class:'vw-notes',viewBox:`0 0 ${f.W} ${f.H}`,preserveAspectRatio:'none'});
  for(const n of list){
    const live=e.design?n.type==='field':e.tool==='cur'||(e.tool==='redact'&&n.type==='redact');
    const g=el('g',{class:`note note-${n.type}`,'data-id':n.id,transform:`matrix(${noteMatrix(n,f.view)})`,'aria-label':noteLabel(n),role:live||(n.type==='memo'&&!e.design)?'button':'img',...(live||(n.type==='memo'&&!e.tool)?{tabindex:0}:{})},...shape(n));
    if(live)g.addEventListener('focus',()=>{if(e.sel?.i!==i||e.sel.id!==n.id)select(i,n.id)});
    svg.append(g);
  }
  const ui=e.sel?.i===i&&selection(i,draft?.id===e.sel.id?draft:chosen(),f);
  if(e.typing?.i===i)e.typing.box.before(svg);else sheet.append(svg);
  if(ui)sheet.append(ui);
  if(focused&&e.sel?.i===i)svg.querySelector(`[data-id="${e.sel.id}"]`)?.focus({preventScroll:true});
}
function paintAll(){e.host.sheets.forEach((s,i)=>{if(e.host.frames[i]&&(s.querySelector('.vw-notes,.note-ui')||notesOf(i).length))paint(i)})}

// The frame around the chosen note, with the grips that change its size.
const GRIPS={field:['tl','tr','bl','br'],box:['tl','tr','bl','br'],sign:['tl','tr','bl','br'],redact:['tl','tr','bl','br'],line:['a','b'],arrow:['a','b'],text:['w']};
function gripPoint(n,k,[x,y,w,h]){
  if(k==='a'||k==='b')return n[k];
  if(k==='w')return [x+Math.max(w,Math.min(n.w,w)),y+h/2];
  return [k[1]==='l'?x:x+w,k[0]==='t'?y:y+h];
}
function selection(i,n,f){
  if(!n)return null;
  const D=noteMatrix(n,f.view),own=noteBox(n),[x,y,w,h]=mapBox(D,own),ui=document.createElement('div');
  ui.className='note-ui';
  if(!n.a)ui.innerHTML=`<span class="note-frame" style="left:${x-2}px;top:${y-2}px;width:${w+4}px;height:${h+4}px"></span>`;
  // A small box keeps its middle free to be dragged.
  const small=(n.type==='field'||n.type==='redact')&&Math.min(w,h)<20;
  for(const k of small?['br']:GRIPS[n.type]||[]){
    const [px,py]=applyMatrix(D,...gripPoint(n,k,own)).map(v=>small?v+5:v),s=document.createElement('span');
    s.className='note-grab';s.dataset.grip=k;s.style.left=`${px}px`;s.style.top=`${py}px`;
    ui.append(s);
  }
  return ui;
}
function select(i,id){
  const old=e.sel;
  e.sel=id?{i,id}:null;
  if(old&&old.i!==i)paint(old.i);
  if(id||old)paint(i??old.i);
  showBar();
}

// ---------- pointer ----------
const sheetAt=ev=>{const s=ev.target.closest?.('.vw-page');return s?+s.dataset.i:-1};
function hit(ev){
  const g=ev.target.closest?.('.note'),i=sheetAt(ev),note=g&&i>=0&&notesOf(i).find(n=>n.id===g.dataset.id);
  return note?{i,note}:null;
}
// A point of the screen on page i, in points as shown.
function pointOn(i,ev,inside=true){
  const r=e.host.sheets[i].getBoundingClientRect(),f=e.host.frames[i],x=(ev.clientX-r.left)/r.width*f.W,y=(ev.clientY-r.top)/r.height*f.H;
  return inside?[Math.max(0,Math.min(f.W,x)),Math.max(0,Math.min(f.H,y))]:[x,y];
}
function down(ev){
  if(e.card&&!e.card.el.contains(ev.target))closeCard();
  if(!e.tool)return;
  e.touches.set(ev.pointerId,[ev.clientX,ev.clientY]);
  if(e.touches.size>1&&DRAWN.has(e.tool)){cancelPress();return}
  if(ev.target.closest('.note-move')){
    // Text can be moved while it is being typed.
    ev.preventDefault();ev.stopPropagation();
    e.press={kind:'typing',i:e.typing.i,note:e.typing.note,from:pointOn(e.typing.i,ev,false)};return;
  }
  if(ev.button||ev.target.closest('.note-float,.note-card')||e.typing?.box.contains(ev.target))return;
  const grip=ev.target.closest('.note-grab'),on=hit(ev),i=sheetAt(ev);
  if(e.typing&&e.tool!=='text')commit();
  e.over=on;
  // While making fields or black boxes, one that is there can be taken hold of with the tool on.
  if(e.tool==='cur'||((e.design||e.tool==='redact')&&(grip||on))){
    if(grip){ev.preventDefault();ev.stopPropagation();const q=pointOn(e.sel.i,ev),n=chosen(),D=noteMatrix(n,e.host.frames[e.sel.i].view),c=applyMatrix(D,...gripPoint(n,grip.dataset.grip,noteBox(n)));e.press={kind:'grip',grip:grip.dataset.grip,i:e.sel.i,note:n,off:n.type==='field'?[c[0]-q[0],c[1]-q[1]]:[0,0]};return}
    if(!on){if(e.sel)select(e.sel.i,null);return}
    ev.stopPropagation();
    if(e.sel?.id!==on.note.id||e.sel.i!==on.i)select(on.i,on.note.id);
    if(canMove(on.note))e.press={kind:'move',i:on.i,note:on.note,from:pointOn(on.i,ev,false),x:ev.clientX,y:ev.clientY};
    return;
  }
  // Another way to look at the page starts only with 選取: here a press draws.
  ev.stopPropagation();
  // With 文字, text that is there can be dragged; a click without moving changes it.
  if(e.tool==='text'&&on?.note.type==='text'){e.press={kind:'move',i:on.i,note:on.note,from:pointOn(on.i,ev,false),x:ev.clientX,y:ev.clientY};return}
  if(!DRAWN.has(e.tool)||i<0||!e.host.frames[i])return;
  const at=pointOn(i,ev),base={id:newId(),type:e.tool,m:newMatrix(e.host.frames[i].view),color:colorOf(e.tool)};
  if(e.design){if(e.sel)select(e.sel.i,null);e.press={kind:'draw',i,at:snapPoint(at,null,e.host.pages()[i],e.host.frames[i]),base:{...base,type:'field',kind:'text',label:''}};return}
  if(e.tool==='redact'){if(e.sel)select(e.sel.i,null);delete base.color;e.press={kind:'draw',i,at,base};return}
  if(e.tool==='line'||e.tool==='arrow'||e.tool==='box'){e.press={kind:'draw',i,at,base:{...base,width:WIDTH}};return}
  const layer=e.host.sheets[i].querySelector('.textLayer'),near=layer&&nearestLetter(layer,ev.clientX,ev.clientY);
  if(near&&near.far<30)e.press={kind:'mark',i,layer,from:near,base};
  else if(e.tool==='hl')e.press={kind:'area',i,at,base};
  else toast(near?'請從文字上開始拖曳':'這一頁沒有文字可以畫線（可能是掃描檔），請改用「線條」或「螢光筆」');
}
function move(ev){
  if(!e?.tool)return;
  const was=e.touches.get(ev.pointerId);
  if(was)e.touches.set(ev.pointerId,[ev.clientX,ev.clientY]);
  // Two fingers move the page and make it larger or smaller while a drawing tool is on.
  if(e.touches.size>1){
    if(!was||!DRAWN.has(e.tool))return;
    e.host.scroll.scrollBy((was[0]-ev.clientX)/e.touches.size,(was[1]-ev.clientY)/e.touches.size);
    if(e.touches.size===2)pinch();
    return;
  }
  const p=e.press;
  if(!p)return;
  if(p.kind==='typing'){
    const [x,y]=pointOn(p.i,ev,false);
    e.typing.note=keepOn(p.i,p.note,x-p.from[0],y-p.from[1],{...p.note,...e.typing.note,m:p.note.m});fitTyping();placeFloat(e.typing.note);return;
  }
  const draft=note=>{e.draft=note&&{i:p.i,note};paint(p.i);if(note&&e.sel)placeFloat(note)};
  if(p.kind==='move'){
    if(!p.moved&&Math.hypot(ev.clientX-p.x,ev.clientY-p.y)<4)return;
    p.moved=true;
    const [x,y]=pointOn(p.i,ev,false);
    let to=keepOn(p.i,p.note,x-p.from[0],y-p.from[1]);
    if(e.design){
      const f=e.host.frames[p.i],b=mapBox(noteMatrix(to,f.view),to.rect),s=snapPoint(b,to.id,e.host.pages()[p.i],f);
      to=moveNote(to,f.view,s[0]-b[0],s[1]-b[1]);
    }
    return draft(to);
  }
  const at=pointOn(p.i,ev);
  if(p.kind==='grip')return draft(resize(p,[at[0]+p.off[0],at[1]+p.off[1]],ev.shiftKey));
  if(p.kind==='mark'){
    const to=nearestLetter(p.layer,ev.clientX,ev.clientY),m=to&&markBetween(p.layer,p.from,to,e.host.sheets[p.i],e.host.frames[p.i]);
    return draft(m?.rects.length?{...p.base,...m}:null);
  }
  const [x1,y1]=p.at,[x2,y2]=ev.shiftKey&&!BOXES.has(p.base.type)&&p.kind==='draw'?straight(p.at,at):p.base.type==='field'?snapPoint(at,null,e.host.pages()[p.i],e.host.frames[p.i],'end'):at;
  if(Math.hypot(x2-x1,y2-y1)<3)return draft(null);
  const rect=[Math.min(x1,x2),Math.min(y1,y2),Math.abs(x2-x1),Math.abs(y2-y1)];
  draft(p.kind==='area'?{...p.base,rects:[rect]}:BOXES.has(p.base.type)?{...p.base,rect}:{...p.base,a:[x1,y1],b:[x2,y2]});
}
const BOXES=new Set(['box','field','redact']);
// The distance of two fingers. Scrolling with both changes it a little; that is no zoom yet.
function pinch(){
  const [[x1,y1],[x2,y2]]=[...e.touches.values()],far=Math.max(1,Math.hypot(x2-x1,y2-y1));
  if(!e.apart){e.apart=far;e.zooming=false}
  if(!e.zooming&&Math.abs(far-e.apart)<24)return;
  if(e.zooming)e.host.zoom(far/e.apart,(y1+y2)/2);
  e.zooming=true;e.apart=far;
}
// Move a note; some of it always stays on the page.
function keepOn(i,n,dx,dy,as=n){
  const f=e.host.frames[i],[l,t,w,h]=mapBox(noteMatrix(n,f.view),noteBox(n)),keep=(d,a,size,max)=>Math.max(12-a-size,Math.min(max-12-a,d));
  return moveNote(as,f.view,keep(dx,l,w,f.W),keep(dy,t,h,f.H));
}
const straight=([x1,y1],[x2,y2])=>{const a=Math.round(Math.atan2(y2-y1,x2-x1)/(Math.PI/4))*Math.PI/4,l=Math.hypot(x2-x1,y2-y1);return [x1+Math.cos(a)*l,y1+Math.sin(a)*l]};
function resize(p,at,shift){
  const n=p.note,D=noteMatrix(n,e.host.frames[p.i].view),q=applyMatrix(invert(D),...at),k=p.grip;
  if(k==='a'||k==='b')return {...n,[k]:shift?straight(n[k==='a'?'b':'a'],q):q};
  if(k==='w')return {...n,w:Math.max(n.size*2,q[0]-n.x)};
  const [x,y,w,h]=n.rect,fx=k[1]==='l'?x+w:x,fy=k[0]==='t'?y+h:y;
  if(n.type==='sign'){
    const s=Math.max(.02,Math.max(Math.abs(q[0]-fx)/w,Math.abs(q[1]-fy)/h)),W=Math.max(12,w*s),H=W*h/w;
    return {...n,rect:[k[1]==='l'?fx-W:fx,k[0]==='t'?fy-H:fy,W,H]};
  }
  return {...n,rect:[Math.min(fx,q[0]),Math.min(fy,q[1]),Math.max(2,Math.abs(q[0]-fx)),Math.max(2,Math.abs(q[1]-fy))]};
}
function up(ev){
  if(!e)return;
  e.touches.delete(ev.pointerId);e.apart=0;
  const p=e.press,d=e.draft;
  e.press=e.draft=null;
  if(!p||p.kind==='typing')return;
  if(p.kind==='draw'&&p.base.type==='field'){
    // Too small to be meant as a size: one of the usual size, where the click was.
    const r=d?.note.rect;
    addField(p.i,e.tool,r&&r[2]>=6&&r[3]>=6?r:(e.tool==='f-check'||e.tool==='f-radio'?null:cellRect(e.tool,p.at,e.host.sheets[p.i],e.host.frames[p.i]))||defaultRect(e.tool,p.at,e.host.frames[p.i]));return;
  }
  // A click that did not move anything; the note is not drawn again, or the click would be lost.
  if(!d){if(p.kind==='move'){if(e.tool==='cur'&&p.note.type==='memo')openCard(p.i,p.note.id)}else paint(p.i);return}
  if(p.kind==='move')e.moved=Date.now();
  if(p.kind==='move'||p.kind==='grip')change(p.i,d.note.id,()=>d.note);
  else{add(p.i,d.note);if(d.note.type==='redact')select(p.i,d.note.id)}
}
function cancel(ev){if(!e)return;e.touches.delete(ev.pointerId);e.apart=0;cancelPress()}
function cancelPress(){const p=e.press;e.press=e.draft=null;if(p)paint(p.i)}
function click(ev){
  if(!e.tool){const n=hit(ev);if(n?.note.type==='memo')openCard(n.i,n.note.id);return}
  if(e.tool==='memo'&&!ev.target.closest('.note-card,.note-float')){
    const i=sheetAt(ev),on=hit(ev);
    if(on?.note.type==='memo')return openCard(on.i,on.note.id);
    if(i>=0&&e.host.frames[i])addMemo(i,...pointOn(i,ev));
    return;
  }
  // The end of a drag.
  if(Date.now()-(e.moved||0)<300)return;
  if(e.tool!=='text'||e.typing?.box.contains(ev.target)||ev.target.closest('.note-float'))return;
  commit();
  const on=hit(ev)||e.over,i=sheetAt(ev);
  if(on?.note.type==='text')return type(on.i,on.note);
  if(i<0||!e.host.frames[i])return;
  const [x,y]=pointOn(i,ev);
  // The first line sits where the click was.
  startText(i,x,y-last.size*LINE/2);
}

// ---------- marks on text ----------
// The letter closest to a point of the screen: {node, k, far (pixels)}.
function nearestLetter(layer,x,y){
  const away=b=>{const dy=y<b.top?b.top-y:y>b.bottom?y-b.bottom:0,dx=x<b.left?b.left-x:x>b.right?x-b.right:0;return [dy*1000+dx,Math.hypot(dx,dy)]};
  let node=null,score=Infinity,far=0;
  for(const s of layer.querySelectorAll('span')){
    const t=s.firstChild;
    if(t?.nodeType!==3||!t.data.trim())continue;
    const [d,f]=away(s.getBoundingClientRect());
    if(d<score){score=d;node=t;far=f}
  }
  if(!node)return null;
  const r=document.createRange();let k=0,best=Infinity;
  for(let i=0;i<node.length;i++){
    r.setStart(node,i);r.setEnd(node,i+1);
    const b=r.getBoundingClientRect(),d=Math.abs((b.left+b.right)/2-x)+Math.abs((b.top+b.bottom)/2-y)*.01;
    if(d<best){best=d;k=i}
  }
  return {node,k,far};
}
// Both letters and all text between them, as one rectangle for each line.
function markBetween(layer,a,b,sheet,f){
  const order=a.node===b.node?a.k-b.k:a.node.compareDocumentPosition(b.node)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1;
  if(order>0)[a,b]=[b,a];
  const box=sheet.getBoundingClientRect(),kx=f.W/box.width,ky=f.H/box.height,rects=[],range=document.createRange();
  range.setStart(a.node,a.k);range.setEnd(b.node,b.k+1);
  for(const s of layer.querySelectorAll('span')){
    const t=s.firstChild;
    if(t?.nodeType!==3||!t.data.trim()||!range.intersectsNode(t))continue;
    const part=document.createRange();
    part.setStart(t,t===a.node?a.k:0);part.setEnd(t,t===b.node?b.k+1:t.length);
    const r=part.getBoundingClientRect();
    if(r.width<.5||r.height<.5)continue;
    const x=(r.left-box.left)*kx,y=(r.top-box.top)*ky,w=r.width*kx,h=r.height*ky,line=rects[rects.length-1];
    // The same line goes on.
    if(line&&Math.min(line[1]+line[3],y+h)-Math.max(line[1],y)>.6*Math.min(line[3],h)&&x-line[0]-line[2]<h*1.5&&x>=line[0]-h){
      const l=Math.min(line[0],x),top=Math.min(line[1],y);
      line.splice(0,4,l,top,Math.max(line[0]+line[2],x+w)-l,Math.max(line[1]+line[3],y+h)-top);
    }else rects.push([x,y,w,h]);
  }
  return {rects,text:foldRadicals(range.toString())};
}

// ---------- typing ----------
const K=4; // the box is laid out four times as large and scaled back: phones zoom in on small type
function startText(i,x,y){
  const f=e.host.frames[i],w=Math.max(last.size*4,f.W-x-10);
  type(i,{id:newId(),type:'text',m:newMatrix(f.view),x:Math.min(x,f.W-last.size),y:Math.max(0,Math.min(y,f.H-last.size*LINE)),w,size:last.size,bold:last.bold,color:colorOf('text'),text:''},true);
}
async function typeInMiddle(){
  const mine=e,i=e.host.current(),f=await e.host.frame(i);
  if(e!==mine||!f||e.tool!=='text')return;
  const s=e.host.scroll.getBoundingClientRect(),p=pointOn(i,{clientX:s.left+s.width/2,clientY:s.top+s.height/2});
  startText(i,Math.max(20,p[0]-100),p[1]);
}
function type(i,note,fresh=false){
  commit();
  const box=document.createElement('div'),t=document.createElement('textarea'),old=e.sel;
  box.className='note-ui note-typing';
  t.setAttribute('aria-label','標註文字');t.spellcheck=false;t.defaultValue=note.text;t.rows=1;
  const grab=document.createElement('span');grab.className='note-move';grab.title='拖曳移動';grab.innerHTML=icon('move',14);
  box.append(t,grab);
  e.sel=null;
  e.typing={i,note:{...note},fresh,box,t};
  if(old&&old.i!==i)paint(old.i);
  e.host.sheets[i].append(box);
  paint(i);
  t.oninput=()=>{e.typing.note.text=t.value;fitTyping();placeFloat(e.typing.note)};
  t.onkeydown=ev=>{if(ev.key==='Escape'&&!ev.isComposing){ev.preventDefault();ev.stopPropagation();const id=commit();setTool('cur');if(id)select(i,id)}};
  // Leaving with Tab.
  t.onblur=ev=>{if(ev.relatedTarget&&!e?.bar?.contains(ev.relatedTarget)&&!e?.float?.contains(ev.relatedTarget)&&e?.typing?.t===t)commit()};
  fitTyping();showBar();
  t.focus({preventScroll:true});t.setSelectionRange(t.value.length,t.value.length);
}
function fitTyping(){
  const {note:n,t,i}=e.typing,D=noteMatrix(n,e.host.frames[i].view),made=layoutText(n);
  t.style.cssText=`transform:matrix(${[...D.slice(0,4).map(v=>v/K),...applyMatrix(D,n.x,n.y)]});width:${Math.min(n.w+1,Math.max(made.width+n.size*1.5,n.size*4))*K}px;font:${n.bold?700:400} ${n.size*K}px/${LINE} ${FONT};color:${n.color}`;
  t.style.height='0';t.style.height=`${t.scrollHeight}px`;
  const [gx,gy]=applyMatrix(D,n.x,n.y+t.scrollHeight/K),g=e.typing.box.querySelector('.note-move');
  g.style.left=`${gx}px`;g.style.top=`${gy}px`;
}
// Put what was typed on the page. Returns the id of the note, if one is left.
function commit(){
  const w=e?.typing;
  if(!w)return null;
  e.typing=null;
  const note={...w.note,text:foldRadicals(w.t.value).replace(/\r/g,'').replace(/\s+$/,'')},before=notesOf(w.i).find(n=>n.id===note.id);
  w.box.remove();
  if(!note.text.trim()){if(before)setNotes(w.i,notesOf(w.i).filter(n=>n!==before));else paint(w.i)}
  else if(!before)add(w.i,note);
  else if(JSON.stringify(before)!==JSON.stringify(note))change(w.i,note.id,()=>note);
  else paint(w.i);
  if(e.bar)showBar();
  return note.text.trim()?note.id:null;
}
function editChosen(){const n=chosen();if(n?.type==='field')openSettings(e.sel.i,n.id);else if(n?.type==='text')type(e.sel.i,n);else if(n?.type==='memo')openCard(e.sel.i,n.id)}

// ---------- 表單欄位 ----------
function addField(i,tool,rect){
  const n=makeField(tool,rect,e.host.pages()[i],e.host.sheets[i],e.host.frames[i]);
  add(i,n);select(i,n.id);
  // A list is of no use without its choices.
  if(n.kind==='choice')openSettings(i,n.id,true);
}
async function fieldInMiddle(tool){
  const mine=e,i=e.host.current(),f=await e.host.frame(i);
  if(e!==mine||!f||e.tool!==tool)return;
  const s=e.host.scroll.getBoundingClientRect();
  addField(i,tool,defaultRect(tool,pointOn(i,{clientX:s.left+s.width/2,clientY:s.top+s.height/2}),f));
}
function again(){
  const n=chosen(),i=e.sel?.i;
  if(n?.type!=='field')return;
  const c=copyField(n,e.host.pages()[i],e.host.sheets[i],e.host.frames[i]);
  add(i,c);select(i,c.id);
}
async function convert(){
  const mine=e;
  if(!await convertFields()||e!==mine)return;
  e.inFile=false;
  paintAll();e.host.designed();showBar();e.host.changed();
  toast('檔案原有的欄位現在可以移動、修改和刪除');
}
function openSettings(i,id,fresh=false){
  closeCard();
  const n=notesOf(i).find(x=>x.id===id),f=e.host.frames[i];
  if(!n||!f)return;
  const card=makeCard(i,mapBox(noteMatrix(n,f.view),n.rect),'#2563EB',settingsHtml(n),false,'欄位設定');
  // A new list and its choices are one step for 復原.
  e.card={el:card,settings:{n,fresh}};
  card.addEventListener('keydown',ev=>{if(ev.key==='Enter'&&ev.target.matches('input')&&!ev.isComposing){ev.preventDefault();closeCard();e.host.scroll.focus({preventScroll:true})}});
  const first=card.querySelector(n.kind==='choice'&&fresh?'textarea':'input');first.focus({preventScroll:true});first.select();
}

// ---------- 便利貼 ----------
function addMemo(i,x,y){
  const f=e.host.frames[i],s=MEMO_SIZE,at=(v,max)=>Math.max(0,Math.min(max-s,v-s/2));
  const note={id:newId(),type:'memo',m:newMatrix(f.view),rect:[at(x,f.W),at(y,f.H),s,s],color:colorOf('memo'),text:''};
  add(i,note);openCard(i,note.id,true);
}
// ---------- 遮蔽 ----------
async function redactInMiddle(){
  const mine=e,i=e.host.current(),f=await e.host.frame(i);
  if(e!==mine||!f||e.tool!=='redact')return;
  const s=e.host.scroll.getBoundingClientRect(),[x,y]=pointOn(i,{clientX:s.left+s.width/2,clientY:s.top+s.height/2}),w=Math.min(120,f.W),h=Math.min(24,f.H),n={id:newId(),type:'redact',m:newMatrix(f.view),rect:[Math.max(0,Math.min(f.W-w,x-w/2)),Math.max(0,Math.min(f.H-h,y-h/2)),w,h]};
  add(i,n);select(i,n.id);
}
// The first time only.
const TIP='qpdf-redact-tip';
function redactTip(){
  try{if(localStorage.getItem(TIP))return;localStorage.setItem(TIP,'1')}catch{if(tipped)return}
  tipped=true;
  toast('下載後，這一頁會變成影像，文字不能搜尋和複製。原檔不會改變。');
}
let tipped=false;
async function memoInMiddle(){
  const mine=e,i=e.host.current(),f=await e.host.frame(i);
  if(e!==mine||!f||e.tool!=='memo')return;
  const s=e.host.scroll.getBoundingClientRect();
  addMemo(i,...pointOn(i,{clientX:s.left+s.width/2,clientY:s.top+s.height/2}));
}
function openCard(i,id,fresh=false){
  closeCard();
  const n=notesOf(i).find(x=>x.id===id),f=e.host.frames[i];
  if(!n||!f)return;
  const card=makeCard(i,mapBox(noteMatrix(n,f.view),n.rect),n.color,`<textarea aria-label="便利貼內容" placeholder="寫下註解…"></textarea>`,true),t=card.querySelector('textarea');
  t.defaultValue=n.text;
  e.card={el:card,i,id,fresh,t};
  card.querySelector('[data-card=del]').onclick=()=>{const c=e.card;e.card=null;c.el.remove();if(fresh)state.undo.pop();setNotes(i,notesOf(i).filter(x=>x.id!==id),{join:fresh});e.host.scroll.focus({preventScroll:true})};
  t.focus({preventScroll:true});
}
// The text of a 便利貼 that was already in the file. `box` in points of the page as shown.
export function showCard(i,box,text){
  closeCard();
  const card=makeCard(i,box,'#FDE047','<p tabindex="0"></p>',false),p=card.querySelector('p');
  p.textContent=text;e.card={el:card};p.focus({preventScroll:true});
}
function makeCard(i,[x,y,w],color,body,own,title='便利貼'){
  const sheet=e.host.sheets[i],s=e.host.scroll,z=sheet.offsetWidth/e.host.frames[i].W,card=document.createElement('div');
  card.className=`note-card${own||title==='便利貼'?'':' for-field'}`;card.setAttribute('role','dialog');card.setAttribute('aria-label',title);card.style.setProperty('--c',color);
  card.innerHTML=`<header><b>${title}</b>${own?`<button class="btn btn-ghost btn-icon" type="button" data-card="del" aria-label="刪除便利貼" title="刪除">${icon('trash',15)}</button>`:''}<button class="btn btn-ghost btn-icon" type="button" data-card="x" aria-label="關閉${title}" title="關閉">${icon('x',15)}</button></header>${body}`;
  card.querySelector('[data-card=x]').onclick=()=>{closeCard();s.focus({preventScroll:true})};
  card.onkeydown=ev=>{if(ev.key==='Escape'&&!ev.isComposing){ev.preventDefault();ev.stopPropagation();closeCard();s.focus({preventScroll:true})}};
  s.querySelector('.vw-pages').append(card);
  const W=card.offsetWidth,H=card.offsetHeight,right=sheet.offsetLeft+(x+w)*z+8,left=sheet.offsetLeft+x*z-W-8,max=s.scrollLeft+s.clientWidth-W-8;
  card.style.left=`${Math.max(s.scrollLeft+8,right<=max?right:left>s.scrollLeft?left:max)}px`;
  card.style.top=`${Math.max(s.scrollTop+8,Math.min(sheet.offsetTop+y*z,s.scrollTop+s.clientHeight-H-8))}px`;
  return card;
}
function closeCard(){
  const c=e?.card;
  if(!c)return;
  e.card=null;
  if(c.settings&&applySettings(c.el,c.settings.n,c.settings)){paintAll();showBar();e.host.changed()}
  c.el.remove();
  if(!c.t)return;
  const text=foldRadicals(c.t.value).trim(),n=notesOf(c.i).find(x=>x.id===c.id);
  if(!n)return;
  // An empty new one leaves nothing behind, also not in 復原.
  if(c.fresh&&!text){state.undo.pop();setNotes(c.i,notesOf(c.i).filter(x=>x!==n),{join:true})}
  else if(text!==n.text)change(c.i,c.id,x=>({...x,text}),{join:c.fresh});
}

// ---------- the list in the side panel ----------
// Every note of the document in reading order: [{i, id, type, text}].
export function listNotes(pages,frames){
  return pages.flatMap((p,i)=>(p.notes||[]).filter(n=>n.type!=='field').map(n=>{
    const b=frames[i]?mapBox(noteMatrix(n,frames[i].view),noteBox(n)):null;
    return {i,id:n.id,type:n.type,text:(n.text||'').replace(/\s+/g,' ').trim(),color:n.color,box:b,y:b?b[1]:0};
  }).sort((a,b)=>a.y-b.y));
}
// Point out a note after the page has been brought on screen.
export async function show(i,id){
  const mine=e;
  for(let t=0;t<60;t++){
    const g=e.host.sheets[i].querySelector(`.note[data-id="${id}"]`);
    if(g){
      const n=notesOf(i).find(x=>x.id===id);
      if(e.tool==='cur')select(i,id);
      if(n?.type==='memo')openCard(i,id);
      else{g.classList.add('note-flash');setTimeout(()=>g.classList.remove('note-flash'),1600)}
      return;
    }
    await new Promise(r=>setTimeout(r,50));
    if(e!==mine)return;
  }
}

// ---------- 簽名／蓋章 ----------
async function sign(){
  setTool('cur');
  const mine=e,got=await askSignature();
  if(!got||e!==mine||!e.tool)return;
  const i=e.host.current(),f=await e.host.frame(i);
  if(e!==mine||!f)return;
  const s=e.host.scroll.getBoundingClientRect(),[cx,cy]=pointOn(i,{clientX:s.left+s.width/2,clientY:s.top+s.height/2});
  let w=Math.min(150,f.W*.35),h=w*got.h/got.w;
  if(h>f.H*.25){h=f.H*.25;w=h*got.w/got.h}
  const note={id:newId(),type:'sign',m:newMatrix(f.view),rect:[Math.max(0,Math.min(f.W-w,cx-w/2)),Math.max(0,Math.min(f.H-h,cy-h/2)),w,h],src:got.src};
  add(i,note);select(i,note.id);
  toast('已放到頁面上，可以拖曳位置、拉角落改大小');
}

// ---------- keyboard ----------
let nudged=0;
export function onNoteKey(ev){
  if(!e)return false;
  const mod=ev.ctrlKey||ev.metaKey,k=ev.key.toLowerCase(),n=chosen();
  if(!e.tool){
    if(mod&&!ev.altKey&&(k==='z'||k==='y')){step(k==='z'&&!ev.shiftKey);return true}
    const g=(k==='enter'||k===' ')&&ev.target.closest?.('.note-memo');
    if(!g)return false;
    openCard(+g.closest('.vw-page').dataset.i,g.dataset.id);return true;
  }
  if(mod&&!ev.altKey&&(k==='z'||k==='y')){step(k==='z'&&!ev.shiftKey);return true}
  if(mod&&!ev.altKey&&k==='d'&&n?.type==='field'){again();return true}
  if(mod||ev.altKey)return false;
  if(k==='escape'){
    if(e.press)cancelPress();
    else if(e.sel){const {i}=e.sel;select(i,null);e.host.scroll.focus({preventScroll:true})}
    else if(e.tool!=='cur')setTool('cur');
    else return false;
    return true;
  }
  if(!n)return false;
  if(k==='delete'||k==='backspace'){remove();return true}
  // Buttons of the bar keep their own keys.
  if(ev.target.closest?.('button'))return false;
  if((k==='enter'||k==='f2')&&(n.type==='text'||n.type==='memo'||n.type==='field')){editChosen();return true}
  const d={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,-1],arrowdown:[0,1]}[k];
  if(d&&canMove(n)){
    const by=ev.shiftKey?10:1,now=Date.now(),f=e.host.frames[e.sel.i];
    if(!f)return false;
    change(e.sel.i,n.id,x=>moveNote(x,f.view,d[0]*by,d[1]*by),{join:now-nudged<800});
    nudged=now;return true;
  }
  return false;
}
// The page is about to be emptied because it is far off screen.
export function leavePage(i){if(e?.typing?.i===i)commit()}
export function refit(){if(e?.tool&&!e.float.hidden){const n=e.typing?.note||chosen();if(n)placeFloat(n)}}
