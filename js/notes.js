import {applyMatrix,invert,multiply} from './pdf-geometry.js';

// 標註: text, highlights, lines, boxes and signatures put on a page while reading.
//
// They live on the page they were made on (`page.notes`), so sorting, copying, deleting and undo
// take them along. A list is never changed in place: every edit puts a new list on the page.
//
// A note is drawn in its own coordinates: points, y down, as the page was shown when the note was
// made. `m` takes those to the source page (PDF coordinates, or the photo's own box). A "view"
// matrix takes the source page to a page as shown (points, y down); view ∘ m places the note.
//
//   {type:'hl'|'ul'|'st', rects:[[x,y,w,h]…], color, text}     螢光筆 / 底線 / 刪除線
//   {type:'line'|'arrow', a:[x,y], b:[x,y], color, width}
//   {type:'box', rect:[x,y,w,h], color, width}
//   {type:'text', x, y, w, size, bold, color, text}            w: where long lines wrap
//   {type:'memo', rect:[x,y,w,h], color, text}             便利貼: an icon, the text shows when opened
//   {type:'field', rect:[x,y,w,h], kind, name, label, …}   表單欄位 made here (fields-edit.js, forms.js)
//   {type:'sign', rect:[x,y,w,h], src}                         a PNG as a data: address
//   {type:'redact', rect:[x,y,w,h]}                            遮蔽: burned into the page, see redact.js

export const NOTE_NAMES={text:'文字',hl:'螢光筆',ul:'底線',st:'刪除線',line:'線條',arrow:'箭頭',box:'方框',memo:'便利貼',field:'表單欄位',sign:'簽名／蓋章',redact:'遮蔽'};
export const MARKER_COLORS=[['黃','#FDE047'],['綠','#86EFAC'],['藍','#93C5FD'],['粉紅','#F9A8D4'],['橘','#FDBA74']];
export const INK_COLORS=[['紅','#DC2626'],['藍','#1D4ED8'],['黑','#0F172A'],['綠','#15803D']];
export const noteColors=type=>type==='hl'||type==='memo'?MARKER_COLORS:INK_COLORS;
export const FONT='"Noto Sans TC","Microsoft JhengHei","PingFang TC","Noto Sans CJK TC",system-ui,sans-serif';
export const LINE=1.4;           // line height of typed text, in font sizes

let seq=0;
export const newId=()=>'n'+(++seq);
export const isMark=n=>n.type==='hl'||n.type==='ul'||n.type==='st';
export const canMove=n=>!isMark(n);
export const isRedacted=page=>!!page.notes?.some(n=>n.type==='redact');

// Changes when the notes of a page change; undo brings the earlier value back.
const stamps=new WeakMap();let nextStamp=0;
export function notesStamp(page){
  const of=x=>{if(!stamps.has(x))stamps.set(x,++nextStamp);return stamps.get(x)},notes=page.notes?.length?of(page.notes):0;
  // What was filled in on a form counts as well (forms.js).
  return page.fill||page.mine?`${notes}/${page.fill?of(page.fill):''}/${page.mine?1:0}`:notes;
}

// ---------- geometry ----------
// From the source page to the page as shown with y down, for a place of the pipeline (y up).
export const viewOfPlace=p=>multiply([1,0,0,-1,0,p.height],p.matrix);
export const noteMatrix=(note,view)=>multiply(view,note.m);
export const newMatrix=view=>invert(view);

// Move by (dx, dy) as seen on the page.
export function moveNote(note,view,dx,dy){
  const inv=invert(view),d=[inv[0]*dx+inv[2]*dy,inv[1]*dx+inv[3]*dy];
  return {...note,m:multiply([1,0,0,1,d[0],d[1]],note.m)};
}

export function arrowHead([ax,ay],[bx,by],width){
  const len=Math.hypot(bx-ax,by-ay)||1,size=Math.min(len,8+width*3),a=Math.atan2(by-ay,bx-ax),at=t=>[bx-size*Math.cos(a+t),by-size*Math.sin(a+t)];
  return [at(.5),at(-.5)];
}

// The line of 底線 / 刪除線 in one marked piece of text: {y, width}.
export const strike=(type,[,y,,h])=>({y:y+h*(type==='ul'?.98:.55),width:Math.max(.8,h*.075)});

// Box around the note in its own coordinates.
export function noteBox(n,measure){
  if(n.rect)return n.rect;
  if(n.type==='text'){const t=layoutText(n,measure);return [n.x,n.y,Math.max(t.width,n.size*.5),t.lines.length*n.size*LINE]}
  if(n.rects){
    const x=Math.min(...n.rects.map(r=>r[0])),y=Math.min(...n.rects.map(r=>r[1]));
    return [x,y,Math.max(...n.rects.map(r=>r[0]+r[2]))-x,Math.max(...n.rects.map(r=>r[1]+r[3]))-y];
  }
  const [a,b]=[n.a,n.b],pad=n.width/2;
  return [Math.min(a[0],b[0])-pad,Math.min(a[1],b[1])-pad,Math.abs(a[0]-b[0])+2*pad,Math.abs(a[1]-b[1])+2*pad];
}
export function mapBox(D,[x,y,w,h]){
  const p=[[x,y],[x+w,y],[x,y+h],[x+w,y+h]].map(([a,b])=>applyMatrix(D,a,b)),xs=p.map(q=>q[0]),ys=p.map(q=>q[1]),l=Math.min(...xs),t=Math.min(...ys);
  return [l,t,Math.max(...xs)-l,Math.max(...ys)-t];
}

// 遮蔽: the black is a little larger than the box that was drawn (points), so that no edge of a
// letter shows, and it ends on whole pixels. `view` holds the scale of the canvas.
export const REDACT_PAD=2;
export function blackBox(n,view){
  const [x,y,w,h]=mapBox(noteMatrix(n,view),n.rect),pad=REDACT_PAD*Math.sqrt(Math.abs(view[0]*view[3]-view[1]*view[2])),l=Math.floor(x-pad),t=Math.floor(y-pad);
  return [l,t,Math.ceil(x+w+pad)-l,Math.ceil(y+h+pad)-t];
}
function drawBlack(g,n,view){
  g.save();
  g.globalAlpha=1;g.globalCompositeOperation='source-over';g.fillStyle='#000000';
  g.fillRect(...blackBox(n,view));
  g.restore();
}

// The icon of a 便利貼: a sheet with a folded corner and lines, as parts of its size.
export const MEMO={sheet:[[.08,.08],[.92,.08],[.92,.64],[.64,.92],[.08,.92]],fold:[[.92,.64],[.64,.64],[.64,.92]],lines:[[[.26,.32],[.74,.32]],[[.26,.5],[.74,.5]]]};
export const MEMO_SIZE=20,MEMO_INK='#475569';

// ---------- text ----------
let pen=null;
// Width of `s` at font size 1, and where the baseline is in a line (in font sizes).
export function measureText(s,bold){
  pen??=document.createElement('canvas').getContext('2d');
  pen.font=`${bold?700:400} 100px ${FONT}`;
  return pen.measureText(s).width/100;
}
let base=null;
export function baseline(){
  if(base===null){measureText('');const m=pen.measureText('字');base=LINE/2+((m.fontBoundingBoxAscent??88)-(m.fontBoundingBoxDescent??24))/200}
  return base;
}
// What stays together on a line: a word, or one character with the brackets and marks around it.
const PIECES=/[「『（《【〈“]*(?:[A-Za-z0-9\u00C0-\u024F.,:;!?'"()%/&@#_+=-]+|[\s\S])[，。、；：！？）」』》】〉”…]*/gu;
// Break text into the lines that are shown: Chinese anywhere, other scripts between words.
export function layoutText(n,measure=measureText){
  const max=(n.w||Infinity)/n.size,width=s=>measure(s,n.bold),lines=[];
  for(const part of n.text.split('\n')){
    let line='';
    for(const piece of part.match(PIECES)||[]){
      if(!line||width(line+piece)<=max){
        if(line||width(piece)<=max){line+=piece;continue}
      }else if(piece===' '){line+=piece;continue}
      if(line){lines.push(line.trimEnd());line=''}
      // One word longer than the whole line.
      for(const c of piece){if(line&&width(line+c)>max){lines.push(line);line=''}line+=c}
    }
    lines.push(line);
  }
  return {lines,width:Math.max(0,...lines.map(width))*n.size};
}

// ---------- drawing on a canvas (thumbnails, print, and typed text for the PDF) ----------
const pictures=new Map();
export function loadPicture(src){
  if(!pictures.has(src))pictures.set(src,new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>{pictures.delete(src);reject(new Error('無法讀取簽名圖片'))};i.src=src}));
  return pictures.get(src);
}
export function drawText(g,n){
  const t=layoutText(n);
  g.fillStyle=n.color;g.font=`${n.bold?700:400} ${n.size}px ${FONT}`;g.textBaseline='alphabetic';
  t.lines.forEach((s,i)=>g.fillText(s,n.x,n.y+(i*LINE+baseline())*n.size));
}
// `view` here also holds the scale of the canvas.
export async function drawNotes(g,notes,view){
  const black=[];
  for(const n of notes||[]){
    // Over everything else on the page.
    if(n.type==='redact'){black.push(n);continue}
    // Fields are drawn with what is filled in (forms.js).
    if(n.type==='field')continue;
    const picture=n.type==='sign'?await loadPicture(n.src).catch(()=>null):null;
    g.save();
    g.transform(...noteMatrix(n,view));
    g.strokeStyle=g.fillStyle=n.color||'#000';g.lineWidth=n.width||1;g.lineCap='round';g.lineJoin='round';
    if(n.type==='hl'){g.globalCompositeOperation='multiply';for(const r of n.rects)g.fillRect(...r)}
    else if(n.rects)for(const r of n.rects){const s=strike(n.type,r);g.fillRect(r[0],s.y-s.width/2,r[2],s.width)}
    else if(n.type==='box')g.strokeRect(...n.rect);
    else if(n.type==='sign'){if(picture)g.drawImage(picture,...n.rect)}
    else if(n.type==='text')drawText(g,n);
    else if(n.type==='memo'){
      const [x,y,w,h]=n.rect,path=(pts)=>{g.beginPath();pts.forEach(([a,b],i)=>g[i?'lineTo':'moveTo'](x+a*w,y+b*h))};
      path(MEMO.sheet);g.closePath();g.fill();g.strokeStyle=MEMO_INK;g.lineWidth=w*.05;g.stroke();
      for(const l of [MEMO.fold,...MEMO.lines]){path(l);g.stroke()}
    }
    else{
      g.beginPath();g.moveTo(...n.a);g.lineTo(...n.b);
      if(n.type==='arrow'){const [p,q]=arrowHead(n.a,n.b,n.width);g.moveTo(...p);g.lineTo(...n.b);g.lineTo(...q)}
      g.stroke();
    }
    g.restore();
  }
  for(const n of black)drawBlack(g,n,view);
}

// What a screen reader says, and what the note is called in messages.
export function noteLabel(n){
  const s=(n.text||n.label||'').replace(/\s+/g,' ').trim();
  return NOTE_NAMES[n.type]+(s?`：${s.length>40?s.slice(0,40)+'…':s}`:'');
}
