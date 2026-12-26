import {state,toast,checkpoint,esc} from './core.js';
import {newId,newMatrix,mapBox,noteMatrix} from './notes.js';
import {pageFields} from './forms.js';
import {foldRadicals} from './text-extract.js';

// 表單欄位: making the fields of a form. A field is a note of type 'field' (see notes.js) with the
// properties forms.js reads from a file, so it is drawn, moved, copied and undone like any 標註.
// This file knows what a new field is like, finds its name on the page, and holds its settings.

export const FIELD_TOOLS=[['cur','cursor','選取'],['f-text','type','文字欄'],['f-multi','lines','多行文字'],['f-check','checkbox','勾選框'],['f-radio','radio','單選'],['f-choice','select','下拉選單']];
const DEFAULT={'f-text':[150,20],'f-multi':[260,70],'f-check':[13,13],'f-radio':[13,13],'f-choice':[120,20]};
const KIND={text:'文字欄',check:'勾選框',radio:'單選',choice:'下拉選單'};
const INK='#334155';
export const FONT_SIZES=[0,8,9,10,11,12,14,16,18];
const last={size:12,border:false};

const allPages=()=>state.docs.flatMap(d=>d.pages);
const isField=n=>n.type==='field';
export const kindName=n=>n.multi?'多行文字':KIND[n.kind];

// ---------- names ----------
// Names in the files themselves, read when the tools are opened.
let fileNames=new Set();
export async function readNames(){
  const names=new Set();let some=false;
  for(const p of allPages())for(const f of p.mine?[]:await pageFields(p.file,p.sourceIndex)){names.add(f.name);some=true}
  fileNames=names;
  return some;
}
// Every field has its own name: two with the same one would share what is filled in.
function uniqueName(label,{except=null,radio=false}={}){
  const base=label.replace(/[.\s]+/g,' ').trim()||'欄位',used=new Set(fileNames);
  for(const p of allPages())for(const n of p.notes||[])if(isField(n)&&n.id!==except&&!(radio&&n.kind==='radio'))used.add(n.name);
  let name=base;
  for(let k=2;used.has(name);k++)name=`${base} ${k}`;
  return name;
}

// The words printed next to a field: left of (else above) a line to fill in, right of a box to tick.
export function guessLabel(sheet,frame,[l,t,w,h],kind){
  const layer=sheet.querySelector('.textLayer'),r0=sheet.getBoundingClientRect();
  if(!layer)return '';
  const k=frame.W/r0.width,range=document.createRange(),tick=kind==='check'||kind==='radio',parts=[];
  for(const s of layer.querySelectorAll('span')){
    const node=s.firstChild;
    if(node?.nodeType!==3||!node.data.trim())continue;
    const b=s.getBoundingClientRect(),box=(q,text)=>({x:(q.left-r0.left)*k,y:(q.top-r0.top)*k,r:(q.right-r0.left)*k,b:(q.bottom-r0.top)*k,text}),whole=box(b,node.data);
    if(whole.b<t-24||whole.y>t+h+4)continue;
    // A line such as 姓名：＿＿＿ is one piece of text; only what is beside the field counts.
    if(whole.x<l+w&&whole.r>l&&whole.b>t&&whole.y<t+h){
      for(let i=0;i<node.length;i++){range.setStart(node,i);range.setEnd(node,i+1);const c=box(range.getBoundingClientRect(),node.data[i]);if(c.r<=l+3||c.x>=l+w-3)parts.push(c)}
    }else parts.push(whole);
  }
  const read=(list,from,dir)=>{
    // Pieces that follow each other closely are one label.
    const out=[];let edge=from,first=true;
    for(const p of list){
      const gap=dir<0?edge-p.r:p.x-edge,size=p.b-p.y;
      if(first?gap>200:gap>size*.9)break;
      if(!/[^\s_＿…‥.．：:]/.test(p.text)&&!first&&out.length&&/[_＿]/.test(p.text))break;
      if(dir<0)out.unshift(p.text);else out.push(p.text);
      edge=dir<0?p.x:p.r;first=false;
    }
    return out.join('');
  };
  // On the line of the field; beside a tall one, the first line that has something.
  const beside=p=>tick?p.x>=l+w-3:p.r<=l+4,level=h<34?t+h/2:Math.min(...parts.filter(p=>beside(p)&&p.b>t+2&&p.y<t+h-2&&Math.abs(tick?p.x-l-w:l-p.r)<200).map(p=>(p.y+p.b)/2));
  const line=parts.filter(p=>p.y<level+2&&p.b>level-2),clean=s=>foldRadicals(s).replace(/^[\s_＿:：□■○●◯☐☑]+/,'').split(/[□■○●◯☐☑_＿]|\s{2,}/)[0].replace(/[\s:：.．…*＊]+$/,'').trim().slice(0,30);
  let found=tick?clean(read(line.filter(p=>p.x>=l+w-3).sort((a,b)=>a.x-b.x),l+w,1)):clean(read(line.filter(p=>p.r<=l+4).sort((a,b)=>b.r-a.r),l,-1));
  if(!found&&!tick){
    const above=parts.filter(p=>p.b<=t+3&&p.b>t-20&&p.x>=l-20&&p.x<l+w).sort((a,b)=>b.b-a.b||a.x-b.x);
    if(above[0])found=clean(read(above.filter(p=>Math.abs(p.b-above[0].b)<3).sort((a,b)=>a.x-b.x),above[0].x,1));
  }
  return found;
}

// ---------- making ----------
const boxOf=(n,f)=>mapBox(noteMatrix(n,f.view),n.rect);
export const defaultRect=(tool,[x,y],f)=>{
  const [w,h]=DEFAULT[tool],small=w<20;
  return [Math.max(0,Math.min(f.W-w,small?x-w/2:x)),Math.max(0,Math.min(f.H-h,y-(tool==='f-multi'?0:h/2))),w,h];
};
// What is printed around a point, read from the drawn page: `dark(x, y)` in canvas pixels.
function printedAround(sheet,frame,[x,y],[w,h]){
  const c=sheet.querySelector('canvas');
  // A mirrored page is turned over by the style sheet; its picture does not match the screen.
  if(!c||c.style.transform)return null;
  const k=c.width/frame.W,x0=Math.max(0,Math.floor((x-w/2)*k)),y0=Math.max(0,Math.floor((y-h/2)*k)),W=Math.min(c.width-x0,Math.ceil(w*k)),H=Math.min(c.height-y0,Math.ceil(h*k));
  if(W<4||H<4)return null;
  const part=document.createElement('canvas');
  part.width=W;part.height=H;
  const g=part.getContext('2d',{willReadFrequently:true});g.drawImage(c,-x0,-y0);
  const d=g.getImageData(0,0,W,H).data;
  return {k,x0,y0,W,H,px:Math.round(x*k)-x0,py:Math.round(y*k)-y0,dark:(i,j)=>{const o=(j*W+i)*4;return d[o+3]>99&&d[o]*.3+d[o+1]*.59+d[o+2]*.11<190}};
}
// A small box or circle that is printed under a new one to tick: the new one takes its place.
function printedBox(sheet,frame,[l,t,w,h]){
  const p=printedAround(sheet,frame,[l+w/2,t+h/2],[60,60]);
  if(!p)return null;
  const {W,H,k,px,py,dark}=p,seen=new Uint8Array(W*H);
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    if(seen[j*W+i]||!dark(i,j))continue;
    const stack=[[i,j]];let a=i,b=j,c=i,e=j;
    seen[j*W+i]=1;
    while(stack.length){
      const [u,v]=stack.pop();
      a=Math.min(a,u);c=Math.max(c,u);b=Math.min(b,v);e=Math.max(e,v);
      for(let q=-1;q<2;q++)for(let r=-1;r<2;r++){const m=u+q,n=v+r;if(m>=0&&n>=0&&m<W&&n<H&&!seen[n*W+m]&&dark(m,n)){seen[n*W+m]=1;stack.push([m,n])}}
    }
    const bw=(c-a+1)/k,bh=(e-b+1)/k,near=3*k;
    if(bw<6||bh<6||bw>26||bh>26||bw/bh>1.35||bh/bw>1.35||px<a-near||px>c+near||py<b-near||py>e+near)continue;
    // Only an outline counts: a letter has something in the middle.
    let ink=0,all=0;for(let v=Math.round(b+(e-b)*.35);v<=b+(e-b)*.65;v++)for(let u=Math.round(a+(c-a)*.35);u<=a+(c-a)*.65;u++){all++;if(dark(u,v))ink++}
    if(ink<=all*.05)return [(p.x0+a)/k-.5,(p.y0+b)/k-.5,bw+1,bh+1];
  }
  return null;
}
// A click inside a cell of a table: the field fills the cell, up to what is printed around the click.
export function cellRect(tool,point,sheet,frame){
  const p=printedAround(sheet,frame,point,[1100,500]);
  if(!p||p.px<0||p.py<0||p.px>=p.W||p.py>=p.H)return null;
  const {W,H,k,px,py,dark}=p,band=Math.round(3*k),row=(i)=>{for(let j=Math.max(0,py-band);j<=Math.min(H-1,py+band);j++)if(dark(i,j))return true;return false},col=j=>{for(let i=Math.max(0,px-band);i<=Math.min(W-1,px+band);i++)if(dark(i,j))return true;return false};
  let l=px,r=px,t=py,b=py;
  while(l>=0&&!row(l))l--;while(r<W&&!row(r))r++;while(t>=0&&!col(t))t--;while(b<H&&!col(b))b++;
  if(l<0||r>=W||t<0||b>=H)return null;
  const w=(r-l)/k-4,h=(b-t)/k-3;
  if(w<20||h<10||h>(tool==='f-multi'?400:60))return null;
  return [(p.x0+l)/k+2.5,(p.y0+t)/k+2,w,h];
}
export function makeField(tool,rect,page,sheet,f){
  const kind={'f-text':'text','f-multi':'text','f-check':'check','f-radio':'radio','f-choice':'choice'}[tool],tick=kind==='check'||kind==='radio';
  const printed=tick&&printedBox(sheet,f,rect);
  if(printed)rect=printed;
  const n={id:newId(),type:'field',m:newMatrix(f.view),rect,kind,value:tick?'Off':'',readOnly:false,required:false,multi:tool==='f-multi',maxLen:0,comb:false,password:false,align:0,
    size:last.size,color:'#000000',bg:'',cover:!!printed,border:tick||last.border?INK:'',line:1,on:kind==='check'?'Yes':'',options:[],many:false,combo:kind==='choice',custom:false};
  return named(n,guessLabel(sheet,f,rect,kind),page,f);
}
function named(n,label,page,f){
  if(n.kind!=='radio'){n.label=label||`${kindName(n)} ${allPages().reduce((k,p)=>k+(p.notes||[]).filter(x=>isField(x)&&kindName(x)===kindName(n)).length,1)}`;n.name=uniqueName(n.label,{except:n.id});return n}
  // Round buttons in one row or column are answers to the same question.
  const [x,y]=boxOf(n,f),near=(page.notes||[]).filter(o=>isField(o)&&o.kind==='radio'&&o.id!==n.id).map(o=>({o,b:boxOf(o,f)})).filter(({b})=>Math.abs(b[1]-y)<8||(Math.abs(b[0]-x)<8&&Math.abs(b[1]-y)<45)).sort((p,q)=>Math.hypot(p.b[0]-x,p.b[1]-y)-Math.hypot(q.b[0]-x,q.b[1]-y))[0]?.o;
  let count=1;for(const p of allPages())for(const o of p.notes||[])if(isField(o)&&o.kind==='radio')count=Math.max(count,(+/^單選題 (\d+)$/.exec(o.group||'')?.[1]||0)+1);
  n.group=near?near.group:`單選題 ${count}`;n.name=near?near.name:uniqueName(n.group);
  const mates=allPages().flatMap(p=>(p.notes||[]).filter(o=>isField(o)&&o.name===n.name&&o.kind==='radio'&&o.id!==n.id));
  n.on=String(mates.reduce((k,o)=>Math.max(k,/^\d+$/.test(o.on)?+o.on+1:0),0));
  n.option=label||`選項 ${new Set(mates.map(o=>o.on)).size+1}`;
  n.label=`${n.group}：${n.option}`;n.required=!!near?.required;
  return n;
}
// The same field again, below (or right of a round button in a row).
export function copyField(n,page,sheet,f){
  const [x,y,w,h]=n.rect,row=n.kind==='radio'&&(page.notes||[]).some(o=>o.id!==n.id&&o.name===n.name&&Math.abs(boxOf(o,f)[1]-boxOf(n,f)[1])<8);
  const c={...n,id:newId(),rect:row?[x+w+50,y,w,h]:[x,y+h+8,w,h]},b=boxOf(c,f);
  if(b[1]+b[3]>f.H-4||b[0]+b[2]>f.W-4)c.rect=[x+12,y+12,w,h];
  return named(c,guessLabel(sheet,f,boxOf(c,f),c.kind),page,f);
}
// Edges close to those of another field line up with it.
export function snapPoint([x,y],id,page,f,edge='start'){
  const near=(v,list)=>{let best=v,d=3.01;for(const u of list)if(Math.abs(u-v)<d){d=Math.abs(u-v);best=u}return best},boxes=(page.notes||[]).filter(n=>isField(n)&&n.id!==id).map(n=>boxOf(n,f));
  return edge==='start'?[near(x,boxes.map(b=>b[0])),near(y,boxes.map(b=>b[1]))]:[near(x,boxes.map(b=>b[0]+b[2])),near(y,boxes.map(b=>b[1]+b[3]))];
}

// ---------- fields that are in the file ----------
export async function convertFields(){
  const made=[];
  for(const p of allPages())if(!p.mine){const list=await pageFields(p.file,p.sourceIndex);if(list.length)made.push([p,list])}
  if(!made.length)return false;
  checkpoint();
  for(const [p,list] of made){
    p.mine=true;
    p.notes=[...(p.notes||[]),...list.map(({w,h,...f})=>({...f,id:newId(),type:'field',rect:[0,0,w,h],...(f.kind==='radio'?{group:f.label.split('：')[0],option:f.label.split('：').slice(1).join('：')||f.on}:{})}))];
  }
  return true;
}

// ---------- settings ----------
export function settingsHtml(n){
  const text=(k,label,v)=>`<label class="fs-row"><span>${label}</span><input class="input" data-set="${k}" value="${esc(v)}" autocomplete="off"></label>`,check=(k,label,on)=>`<label class="check"><input type="checkbox" data-set="${k}"${on?' checked':''}> ${label}</label>`,tick=n.kind==='check'||n.kind==='radio';
  return `<div class="field-set">${n.kind==='radio'?text('group','題目',n.group)+text('option','這個選項',n.option):text('label','名稱',n.label)}
    ${n.kind==='choice'?`<label class="fs-row"><span>選項（一行一個）</span><textarea class="input" data-set="options" rows="4">${esc(n.options.map(o=>o.displayValue).join('\n'))}</textarea></label>`:''}
    ${tick?'':`<label class="fs-row"><span>字級</span><select class="input" data-set="size">${[...new Set([...FONT_SIZES,n.size])].sort((a,b)=>a-b).map(s=>`<option value="${s}"${s===n.size?' selected':''}>${s||'自動'}</option>`).join('')}</select></label>`}
    ${n.kind==='text'?check('multi','可以輸入多行',n.multi):''}${check('border','畫出外框',!!n.border)}${check('required','必填',n.required)}
    <p class="hint">名稱會在填寫時顯示，也是資料的欄位名稱。</p></div>`;
}
// Take over the settings. Returns true when something changed; the caller draws the pages again.
export function applySettings(card,n,{fresh=false}={}){
  const get=k=>card.querySelector(`[data-set="${k}"]`),was=JSON.stringify(n),c={...n};
  const words=(k,old)=>foldRadicals(get(k)?.value||'').replace(/\s+/g,' ').trim()||old;
  if(get('size'))c.size=+get('size').value;
  if(get('multi'))c.multi=get('multi').checked;
  if(!!n.border!==get('border').checked)c.border=get('border').checked?INK:'';
  c.required=get('required').checked;
  if(get('options')){
    const lines=[...new Set(foldRadicals(get('options').value).split('\n').map(s=>s.trim()).filter(Boolean))];
    c.options=lines.map(s=>n.options.find(o=>o.displayValue===s)||{exportValue:s,displayValue:s});
  }
  if(n.kind==='radio'){c.group=words('group',n.group);c.option=words('option',n.option);c.label=`${c.group}：${c.option}`;if(c.group!==n.group)c.name=uniqueName(c.group,{except:n.id})}
  else{c.label=words('label',n.label);if(c.label!==n.label)c.name=uniqueName(c.label,{except:n.id})}
  if(c.kind==='text'||c.kind==='choice'){last.size=c.size;last.border=!!c.border}
  if(JSON.stringify(c)===was)return false;
  if(!fresh)checkpoint();
  const files=new Map();
  for(const p of allPages()){
    if(p.notes?.some(o=>isField(o)&&(o.id===n.id||(n.kind==='radio'&&o.kind==='radio'&&o.name===n.name))))p.notes=p.notes.map(o=>
      o.id===n.id?{...c,m:o.m,rect:o.rect}
      // The question and 必填 belong to all of its round buttons.
      :n.kind==='radio'&&isField(o)&&o.kind==='radio'&&o.name===n.name?{...o,group:c.group,name:c.name,required:c.required,label:`${c.group}：${o.option}`}:o);
    // What is filled in already moves along with the name.
    if(c.name!==n.name&&p.fill&&Object.hasOwn(p.fill,n.name)){
      if(!files.has(p.fill)){const {[n.name]:v,...rest}=p.fill;files.set(p.fill,{...rest,[c.name]:v})}
      p.fill=files.get(p.fill);
    }
  }
  if(c.kind==='choice'&&!c.options.length)toast('這個下拉選單還沒有選項');
  return true;
}
