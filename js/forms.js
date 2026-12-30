import {getPDF} from './core.js';
import {applyMatrix,invert,multiply} from './pdf-geometry.js';
import {LINE,drawText,layoutText,measureText,drawNotes} from './notes.js';

// Fields of a PDF form: where they are, what is in them, and how a value is laid out.
//
// What the user fills in is kept as `page.fill`: {field name: value}, the same map on every page
// of a file, replaced (never changed in place) by each edit, so undo works as for 標註. Values are
// strings; a list with several choices has an array. 'Off' is an empty box. A field that is not in
// the map still has the value it had in the file.

export const isForm=async file=>{
  if(file?.type!=='application/pdf')return false;
  try{return !!(await(await getPDF(file)).getMetadata()).info?.IsAcroFormPresent}catch{return false}
};

const cache=new WeakMap();   // file → page index → promise of its fields
export function pageFields(file,index){
  if(file?.type!=='application/pdf')return Promise.resolve([]);
  if(!cache.has(file))cache.set(file,new Map());
  const pages=cache.get(file);
  if(!pages.has(index))pages.set(index,readFields(file,index).catch(e=>{console.warn(e);pages.delete(index);return []}));
  return pages.get(index);
}
const hex=c=>c&&c.length===3?'#'+[...c].map(v=>Math.round(v).toString(16).padStart(2,'0')).join(''):'';
async function readFields(file,index){
  if(!await isForm(file))return [];
  const page=await(await getPDF(file)).getPage(index+1),buttons=[],out=Object.assign([],{buttons});
  for(const a of await page.getAnnotations()){
    if(a.subtype!=='Widget'||a.hidden||(a.annotationFlags&(2|32))||!/^\d+R/.test(a.id))continue;
    if(a.pushButton){const [x1,y1,x2,y2]=a.rect;buttons.push({id:a.id,m:[1,0,0,-1,x1,y2],w:x2-x1,h:y2-y1});continue}
    const kind=a.fieldType==='Tx'?'text':a.fieldType==='Ch'?'choice':a.fieldType==='Btn'&&a.checkBox?'check':a.fieldType==='Btn'&&a.radioButton?'radio':'';
    // Buttons and signature fields cannot be filled in here.
    if(!kind||!a.fieldName)continue;
    const [x1,y1,x2,y2]=a.rect,rot=((a.rotation||0)%360+360)%360,W=x2-x1,H=y2-y1,look=a.defaultAppearanceData||{};
    if(W<1||H<1)continue;
    // From the field's own corner (points, x right and y down as its text runs) to the page.
    const m={0:[1,0,0,-1,x1,y2],90:[0,1,1,0,x1,y1],180:[-1,0,0,1,x2,y1],270:[0,-1,-1,0,x2,y2]}[rot]||[1,0,0,-1,x1,y2];
    out.push({id:a.id,name:a.fieldName,kind,m,w:rot%180?H:W,h:rot%180?W:H,value:valueOf(kind,a),readOnly:!!a.readOnly,required:!!a.required,label:labelOf(kind,a),
      multi:!!a.multiLine,maxLen:a.maxLen||0,comb:!!a.comb,password:!!a.password,align:a.textAlignment||0,size:look.fontSize||0,color:hex(look.fontColor)||'#000000',
      bg:hex(a.backgroundColor),border:hex(a.borderColor),line:a.borderColor?a.borderStyle?.width??1:0,
      on:kind==='check'?a.exportValue:kind==='radio'?a.buttonValue:'',options:a.options||[],many:!!a.multiSelect,combo:!!a.combo,custom:kind==='choice'&&!!a.combo&&!!(a.fieldFlags&(1<<18))});
  }
  return out;
}
// A round button is named after its group and its own choice.
function labelOf(kind,a){
  const base=a.alternativeText||a.fieldName;
  if(kind!=='radio'||base.includes('：'))return base;
  let own=String(a.buttonValue??'');
  // Some programs write Chinese choices as UTF-8, which arrives one byte at a time.
  try{own=new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(own,c=>{if(c.charCodeAt(0)>255)throw 0;return c.charCodeAt(0)}))}catch{}
  return !own||base.includes(own)?base:`${base}：${own}`;
}
function valueOf(kind,a){
  const v=a.fieldValue;
  if(kind==='choice')return a.multiSelect?[].concat(v??[]):String([].concat(v??'')[0]??'');
  if(kind==='text')return v==null?'':String(v);
  return v==null||v===''?'Off':String(v);
}
// Fields made here (fields-edit.js) are notes of the page; `page.mine`: those of the file were
// turned into notes as well, so they can be moved and changed.
export function fieldOf(n){
  // In points of the source page, also when the page was shown larger or smaller.
  const s=Math.hypot(n.m[0],n.m[1])||1,[x,y,w,h]=n.rect,at=multiply(n.m,[1,0,0,1,x,y]),{rect:_,type:__,...rest}=n;
  return {...rest,m:[at[0]/s,at[1]/s,at[2]/s,at[3]/s,at[4],at[5]],w:w*s,h:h*s,size:n.size*s,line:n.border?n.line*s:0,own:true};
}
export function ownFields(page){
  const list=(page.notes||[]).filter(n=>n.type==='field');
  if(!list.length)return list;
  // In reading order, for Tab here and in other programs.
  const back=invert(list[0].m),spot=n=>applyMatrix(multiply(back,n.m),n.rect[0],n.rect[1]+n.rect[3]/2),at=new Map(list.map(n=>[n,spot(n)]));
  return [...list].sort((a,b)=>{const [p,q]=[at.get(a),at.get(b)];return Math.abs(p[1]-q[1])>6?p[1]-q[1]:p[0]-q[0]}).map(fieldOf);
}
export async function fieldsOf(page,{own=true}={}){
  const file=await pageFields(page.file,page.sourceIndex);
  return Object.assign([...(page.mine?[]:file),...(own?ownFields(page):[])],{buttons:file.buttons||[]});
}
// `page.hidden`: fields that a black box on another page of the file empties (redact.js).
export const fieldValue=(page,f)=>page.hidden?.names.has(f.name)?emptyValue(f):page.fill&&Object.hasOwn(page.fill,f.name)?page.fill[f.name]:f.value;
export const isChanged=(page,f)=>!!page.hidden?.names.has(f.name)||(!!page.fill&&Object.hasOwn(page.fill,f.name)&&String(page.fill[f.name])!==String(f.value));
export const emptyValue=f=>f.kind==='text'||f.kind==='choice'?(f.many?[]:''):'Off';
export const isOn=(f,value)=>value!=='Off'&&value===f.on;
// What a choice shows for its value.
export const shownText=(f,value)=>f.kind!=='choice'?String(value):[].concat(value).map(x=>f.options.find(o=>o.exportValue===x)?.displayValue??x).join('\n');

// How a value sits in its field: the font size and one piece of text for each line (see drawText).
export function layoutField(f,value,measure=measureText){
  const text=f.password?'•'.repeat(String(value).length):shownText(f,value).replace(/\r\n?/g,'\n'),pad=2+(f.line||0),room=Math.max(4,f.w-2*pad),several=f.multi||(f.kind==='choice'&&!f.combo);
  const start=f.size||(several?12:Math.min(16,Math.max(4,f.h*.7)));
  let size=start,made;
  for(;;){
    made=layoutText({text:several?text:text.replace(/\n/g,' '),size,w:several?room:0},measure);
    // Text that does not fit is made smaller, so nothing is cut off on paper.
    if(size<=4||((f.comb&&f.maxLen)||(made.width<=room+.01&&(!several||made.lines.length*size*LINE<=f.h-2))))break;
    size=Math.max(4,size-(size>12?1:.5));
  }
  const top=several?Math.min(2,pad):(f.h-size*LINE)/2,base={type:'text',size,bold:false,color:f.color,w:0};
  if(f.comb&&f.maxLen){
    const cell=f.w/f.maxLen;
    return {size,cell,parts:[...text].slice(0,f.maxLen).map((c,i)=>({...base,text:c,x:cell*(i+.5)-measure(c,false)*size/2,y:top}))};
  }
  return {size,parts:made.lines.map((s,i)=>({...base,text:s,x:pad+(f.align?(room-measure(s,false)*size)/(f.align===1?2:1):0),y:top+i*size*LINE})).filter(p=>p.text.trim())};
}

export const CHECK=[[.2,.55],[.42,.76],[.8,.26]];  // the check mark, as parts of the field's width and height

// Draw the fields of a page with what is in them; `view` as for drawNotes.
export async function drawFields(g,page,view,o){
  for(const f of await fieldsOf(page,o)){
    const value=fieldValue(page,f);
    g.save();g.transform(...multiply(view,f.m));
    // Hides the box that is printed under it.
    if(f.cover){g.fillStyle='#fff';g.fillRect(0,0,f.w,f.h)}
    g.beginPath();
    if(f.kind==='radio')g.ellipse(f.w/2,f.h/2,f.w/2-f.line/2,f.h/2-f.line/2,0,0,7);else g.rect(f.line/2,f.line/2,f.w-f.line,f.h-f.line);
    if(f.bg){g.fillStyle=f.bg;g.fill()}
    if(f.border&&f.line){g.strokeStyle=f.border;g.lineWidth=f.line;g.stroke()}
    g.fillStyle=g.strokeStyle=f.color;
    if(f.kind==='check'){
      if(isOn(f,value)){g.beginPath();CHECK.forEach(([x,y],i)=>g[i?'lineTo':'moveTo'](x*f.w,y*f.h));g.lineWidth=Math.max(1,Math.min(f.w,f.h)*.13);g.stroke()}
    }else if(f.kind==='radio'){
      if(isOn(f,value)){g.beginPath();g.ellipse(f.w/2,f.h/2,f.w*.25,f.h*.25,0,0,7);g.fill()}
    }else{
      g.beginPath();g.rect(0,0,f.w,f.h);g.clip();
      for(const p of layoutField(f,value).parts)drawText(g,p);
    }
    g.restore();
  }
}

// Pictures of a page (thumbnails, print) follow what was filled in. PDF.js draws the fields as they
// are in the file; once something is changed it leaves them out and they are drawn here.
//
// Boxes and buttons come from PDF.js as pictures of their own (annotationCanvasMap); without the
// map every box would be drawn ticked.
const drawnHere=page=>!!(page.fill||page.mine||page.hidden?.names.size||page.notes?.some(n=>n.type==='field'));
export const fieldMode=(page,without=drawnHere(page))=>without?{annotationMode:2,annotationCanvasMap:new Map()}:{annotationMode:1};
// Buttons are not fields to fill in, so they are put back.
export async function drawButtons(g,page,view,mode){
  for(const b of (await pageFields(page.file,page.sourceIndex)).buttons||[]){
    const c=mode.annotationCanvasMap?.get(b.id);
    if(!c?.width)continue;
    g.save();g.transform(...multiply(view,b.m));g.drawImage(c,0,0,b.w,b.h);g.restore();
  }
}
// `mode`: what fieldMode gave for this drawing.
export async function drawMarks(g,page,view,mode){
  if(!page)return;
  if(drawnHere(page)){await drawButtons(g,page,view,mode);await drawFields(g,page,view)}
  await drawNotes(g,page.notes,view);
}
