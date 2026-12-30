import {isRedacted} from './notes.js';
import {applyMatrix,multiply} from './pdf-geometry.js';
import {CHECK,fieldValue,isChanged,isForm,isOn,layoutField,ownFields,pageFields} from './forms.js';
import {emptyPage,trimLooks} from './redact-pdf.js';
import {hiddenFonts,hiddenText,nums,rgb,sheetMatrix,textPicture} from './notes-pdf.js';

// The fields of a form in the finished PDF.
//
// Copying pages leaves the form itself behind (it belongs to the file, not to a page), and turned
// or combined pages lose their fields altogether. So the fields are taken off the pages before
// they are copied (takeFields) and made again at the end, where each page went (addForms). They
// can be filled in again in any program.

const name=s=>PDFLib.PDFName.of(s);
const FIELD=['FT','Ff','V','DV','DA','Q','MaxLen','Opt','TI','I','TU','TM'];   // all but the first few can come from a parent
const WIDGET=['MK','BS','Border','H','F','AP','AS','DA','Q','A','AA','OC'];

export function formOf(doc){
  const form=doc.catalog.lookup(name('AcroForm'));
  if(!(form instanceof PDFLib.PDFDict))return null;
  const list=form.lookup(name('Fields'));
  return list instanceof PDFLib.PDFArray&&list.size()?form:null;
}
const up=d=>{const p=d.lookup(name('Parent'));return p instanceof PDFLib.PDFDict?p:null};
function chain(d){const out=[];for(let k=0;d&&k<50;k++){out.push(d);d=up(d)}return out}
const own=(d,key)=>chain(d).find(x=>x.has(name(key)))?.get(name(key));

// The fields on a page: {ref, dict}. Signature fields stay on the page as a picture.
function widgets(page){
  const annots=page.node.Annots(),out=[];
  if(!annots)return out;
  for(let i=0;i<annots.size();i++){
    const ref=annots.get(i),dict=annots.lookup(i);
    if(dict instanceof PDFLib.PDFDict&&dict.get(name('Subtype'))===name('Widget')&&own(dict,'FT')!==name('Sig')&&own(dict,'FT'))out.push({ref,dict});
  }
  return out;
}
export function takeFields(doc,indices){
  if(!formOf(doc))return;
  for(const i of new Set(indices)){
    const page=doc.getPage(i),gone=new Set(widgets(page).map(w=>w.dict)),annots=page.node.Annots();
    for(let k=(annots?.size()||0)-1;k>=0;k--)if(gone.has(annots.lookup(k)))annots.remove(k);
  }
}

const docs=new WeakMap();
async function formDoc(file){
  if(!docs.has(file))docs.set(file,(async()=>{
    if(!await isForm(file))return null;
    // Files with a password cannot be read this way: their pages become pictures, fields included.
    try{const d=await PDFLib.PDFDocument.load(await file.arrayBuffer(),{updateMetadata:false});return formOf(d)?d:null}catch{return null}
  })());
  return docs.get(file);
}
export async function hasForms(places){
  if(places.some(p=>ownFields(p.page).length))return true;
  for(const f of new Set(places.map(p=>p.page.file)))if(await formDoc(f))return true;
  return false;
}
// Filled in, but the fields cannot be kept.
export async function lostFields(pages){
  for(const p of pages)if(p.fill&&!p.mine&&(await pageFields(p.file,p.sourceIndex)).length&&!await formDoc(p.file))return true;
  return false;
}

function textName(d){
  const parts=chain(d).map(x=>x.lookup(name('T'))).filter(t=>t instanceof PDFLib.PDFString||t instanceof PDFLib.PDFHexString).map(t=>t.decodeText());
  return parts.reverse().join('.');
}

// The names of the fields on a page, those nothing is shown of included.
export async function fieldNames(file,index){
  const doc=await formDoc(file);
  return doc?widgets(doc.getPage(index)).map(w=>textName(w.dict)).filter(Boolean):[];
}

// The form of a file that has a black box on some page. Copying a field copies whatever it leads to,
// so everything that can lead to a hidden value is cut first, in a copy of its own.
const plainDocs=new WeakMap(),PLAIN=['URI','JavaScript','Named'];
function plainForm(file,hidden){
  if(!plainDocs.has(hidden))plainDocs.set(hidden,(async()=>{
    if(!await formDoc(file))return null;
    const d=await PDFLib.PDFDocument.load(await file.arrayBuffer(),{updateMetadata:false}),done=new Map(),list=formOf(d).lookup(name('DR'));
    // Actions can name other fields.
    const plain=a=>a instanceof PDFLib.PDFDict&&PLAIN.some(s=>a.lookup(name('S'))===name(s))&&!a.has(name('Next'));
    d.getPages().forEach((page,i)=>{
      if(hidden.pages.has(i)){emptyPage(page);return}
      for(const {dict} of widgets(page)){
        const secret=hidden.names.has(textName(dict));
        for(const x of chain(dict)){
          if(x.has(name('A'))&&!plain(x.lookup(name('A'))))x.delete(name('A'));
          const more=x.lookup(name('AA'));
          if(more instanceof PDFLib.PDFDict)for(const k of more.keys())if(!plain(more.lookup(k)))more.delete(k);
          if(secret)for(const k of ['V','DV','I','RV'])x.delete(name(k));
        }
        if(secret&&own(dict,'FT')!==name('Btn')){dict.delete(name('AP'));continue}
        try{trimLooks(dict,d.context,done)}catch(e){console.warn(e);dict.delete(name('AP'))}
      }
    });
    // Of the list all fields share only the fonts are needed; the rest could come from any page.
    if(list instanceof PDFLib.PDFDict)for(const k of list.keys())if(k!==name('Font')&&k!==name('Encoding'))list.delete(k);
    return d;
  })());
  return plainDocs.get(hidden);
}

// `values`: false keeps what the file had (檢視 shows what is filled in by itself).
export async function addForms(pdf,places,{values=true}={}){
  const L=PDFLib,ctx=pdf.context,sheets=pdf.getPages(),fonts=hiddenFonts(pdf),fields=new Map(),taken=new Map();
  // Two files can use the same name for different fields.
  const nameFor=(full,file)=>{let to=full;for(let k=2;taken.has(to)&&taken.get(to)!==file;k++)to=`${full}_${k}`;taken.set(to,file);return to};
  let form=null;
  for(const p of places){
    const sheet=sheets[p.sheet],doc=await(values&&p.page.hidden?plainForm(p.page.file,p.page.hidden):formDoc(p.page.file));
    // Pages with a black box have no fields any more; what they showed is in the picture.
    if(!sheet||(values&&isRedacted(p.page)))continue;
    const {matrix:toPage,view}=sheetMatrix(sheet,p),M=multiply(toPage,view),scale=Math.sqrt(Math.abs(M[0]*M[3]-M[1]*M[2])),turn=[M[0]/scale,M[1]/scale,M[2]/scale,M[3]/scale,0,0],clip=p.clip||[0,0,p.width,p.height];
    if(doc){
    const copier=copierFor(doc,ctx),source=formOf(doc),list=await pageFields(p.page.file,p.page.sourceIndex);
    form??=ctx.obj({Fields:[]});
    // Fonts the fields name; the first file wins when two use the same name.
    for(const key of ['DR','DA','Q'])if(source.has(name(key))){
      const got=source.lookup(name(key)),mine=form.lookup(name(key));
      if(!mine)form.set(name(key),copier.copy(got));
      else if(key==='DR'){
        const from=got.lookup(name('Font')),to=mine.lookup(name('Font'));
        if(from instanceof L.PDFDict){if(to instanceof L.PDFDict){for(const [k,v] of from.entries())if(!to.has(k))to.set(k,copier.copy(v))}else mine.set(name('Font'),copier.copy(from))}
      }
    }
    const turned=Math.abs(turn[0]-1)>.001||Math.abs(turn[3]-1)>.001;
    for(const {ref,dict} of widgets(doc.getPage(p.page.sourceIndex))){
      const r=dict.lookup(name('Rect'));
      if(!(r instanceof L.PDFArray)||r.size()!==4)continue;
      const c=[0,1,2,3].map(i=>r.lookup(i).asNumber()),a=applyMatrix(M,c[0],c[1]),b=applyMatrix(M,c[2],c[3]);
      const [mx,my]=applyMatrix(view,(c[0]+c[2])/2,(c[1]+c[3])/2);
      // Cropped away.
      if(mx<clip[0]||my<clip[1]||mx>clip[0]+clip[2]||my>clip[1]+clip[3])continue;
      const full=textName(dict)||`field${ref.objectNumber||''}`,info=ref instanceof L.PDFRef?list.find(f=>parseInt(f.id,10)===ref.objectNumber):null;
      // These are notes of the page now, see below.
      if(p.page.mine&&info)continue;
      const to=nameFor(full,p.page.file);

      const w=ctx.obj({Type:'Annot',Subtype:'Widget',Rect:[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])],P:sheet.ref});
      for(const k of WIDGET)if(dict.has(name(k)))w.set(name(k),copier.copy(dict.get(name(k))));
      if(!fields.has(to)){
        const f=ctx.obj({});
        for(const k of FIELD){const v=own(dict,k);if(v!==undefined)f.set(name(k),copier.copy(v))}
        const holder=chain(dict).find(x=>x.has(name('T')));
        if(holder&&holder!==dict&&holder.has(name('AA')))f.set(name('AA'),copier.copy(holder.get(name('AA'))));
        fields.set(to,{f,widgets:[]});
      }
      const field=fields.get(to);
      if(turned){
        // The appearance and the direction of the text turn with the page.
        const mk=w.lookup(name('MK')),k=Math.round(Math.atan2(turn[1],turn[0])/(Math.PI/2))*90,made=mk instanceof L.PDFDict?mk.clone(ctx):ctx.obj({}),old=made.lookup(name('R'));
        made.set(name('R'),L.PDFNumber.of((((old instanceof L.PDFNumber?old.asNumber():0)+k)%360+360)%360));
        w.set(name('MK'),made);
        turnLooks(ctx,w,turn);
      }
      const da=w.lookup(name('DA'))||field.f.lookup(name('DA'))||form.lookup(name('DA'));
      if(Math.abs(scale-1)>.01&&da?.decodeText)w.set(name('DA'),L.PDFString.of(da.decodeText().replace(/([\d.]+)(\s+Tf)/,(_,n,t)=>+(n*scale).toFixed(2)+t)));
      if(values&&info&&isChanged(p.page,info))fill(pdf,w,field.f,info,fieldValue(p.page,info),turn,fonts);
      const wref=ctx.register(w);
      field.widgets.push({w,ref:wref});
      sheet.node.addAnnot(wref);
    }
    }

    // ---- fields made here ----
    for(const info of values?ownFields(p.page):[]){
      const T=multiply(M,info.m),q=[[0,0],[info.w,0],[0,info.h],[info.w,info.h]].map(c=>applyMatrix(T,...c)),xs=q.map(c=>c[0]),ys=q.map(c=>c[1]);
      const [mx,my]=applyMatrix(multiply(view,info.m),info.w/2,info.h/2);
      if(mx<clip[0]||my<clip[1]||mx>clip[0]+clip[2]||my>clip[1]+clip[3])continue;
      form??=ctx.obj({Fields:[]});
      baseFonts(ctx,form);
      const to=nameFor(info.name,p.page.file),text=s=>L.PDFHexString.fromText(s),tick=info.kind==='check'||info.kind==='radio',size=+(info.size*scale).toFixed(2);
      if(!fields.has(to)){
        const flags=(info.readOnly?1:0)|(info.required?2:0)|(info.kind==='text'?(info.multi?1<<12:0)|(info.password?1<<13:0)|(info.comb?1<<24:0):info.kind==='radio'?1<<14|1<<15:info.kind==='choice'?(info.combo?1<<17:0)|(info.custom?1<<18:0)|(info.many?1<<21:0):0);
        const f=ctx.obj({FT:info.kind==='text'?'Tx':info.kind==='choice'?'Ch':'Btn',Ff:flags,TU:text(info.kind==='radio'?info.group||info.name:info.label)});
        if(!tick)f.set(name('DA'),L.PDFString.of(`/Helv ${size} Tf ${nums(...rgb(info.color))} rg`));
        if(info.align)f.set(name('Q'),L.PDFNumber.of(info.align));
        if(info.maxLen)f.set(name('MaxLen'),L.PDFNumber.of(info.maxLen));
        if(info.kind==='choice')f.set(name('Opt'),ctx.obj(info.options.map(o=>o.exportValue===o.displayValue?text(o.displayValue):[text(o.exportValue),text(o.displayValue)])));
        fields.set(to,{f,widgets:[]});
      }
      const field=fields.get(to),angle=((Math.round(Math.atan2(T[1],T[0])/(Math.PI/2))*90)%360+360)%360,mk={};
      if(angle)mk.R=angle;
      if(info.border)mk.BC=rgb(info.border);
      if(info.bg)mk.BG=rgb(info.bg);
      if(info.kind==='check')mk.CA=L.PDFString.of('4');
      if(info.kind==='radio')mk.CA=L.PDFString.of('l');
      const w=ctx.obj({Type:'Annot',Subtype:'Widget',Rect:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)],P:sheet.ref,F:4,MK:mk,BS:{W:info.border?info.line*scale:0,S:'S'},TU:text(info.label)});
      if(tick)w.set(name('DA'),L.PDFString.of(`/ZaDb 0 Tf ${nums(...rgb(info.color))} rg`));
      // Names of states are kept plain; the label says what they mean.
      const state=/^[\w-]+$/.test(info.on)&&info.on!=='Off'?info.on:`c${[...info.on].map(c=>c.charCodeAt(0).toString(36)).join('')}`;
      fill(pdf,w,field.f,{...info,state},fieldValue(p.page,info),turn,fonts);
      const ref=ctx.register(w);
      field.widgets.push({w,ref});
      sheet.node.addAnnot(ref);
    }
  }
  if(!fields.size)return;

  // Names with dots are a tree: 申請人.姓名 is 姓名 inside 申請人.
  const nodes=new Map(),top=form.lookup(name('Fields'));
  const parent=path=>{
    if(!path.length)return {ref:null,kids:top};
    const key=path.join('.');
    if(!nodes.has(key)){
      const above=parent(path.slice(0,-1)),kids=ctx.obj([]),d=ctx.obj({T:L.PDFHexString.fromText(path[path.length-1])}),ref=ctx.register(d);
      d.set(name('Kids'),kids);if(above.ref)d.set(name('Parent'),above.ref);
      above.kids.push(ref);nodes.set(key,{ref,kids});
    }
    return nodes.get(key);
  };
  for(const [full,{f,widgets:list}] of fields){
    const path=full.split('.'),above=parent(path.slice(0,-1)),one=list.length===1?list[0]:null;
    const ref=one?one.ref:ctx.nextRef(),d=one?one.w:f;
    if(one)for(const [k,v] of f.entries())if(!d.has(k))d.set(k,v);
    d.set(name('T'),L.PDFHexString.fromText(path[path.length-1]));
    if(above.ref)d.set(name('Parent'),above.ref);
    if(!one){
      d.set(name('Kids'),ctx.obj(list.map(x=>x.ref)));
      list.forEach(x=>x.w.set(name('Parent'),ref));
      ctx.assign(ref,d);
    }
    above.kids.push(ref);
  }
  fonts.finish();
  pdf.catalog.set(name('AcroForm'),ctx.register(form));
}
// The two fonts every PDF program has, for typing into fields made here.
function baseFonts(ctx,form){
  const L=PDFLib,dict=(d,key)=>{let v=d.lookup(name(key));if(!(v instanceof L.PDFDict)){v=ctx.obj({});d.set(name(key),v)}return v},font=dict(dict(form,'DR'),'Font');
  if(!font.has(name('Helv')))font.set(name('Helv'),ctx.register(ctx.obj({Type:'Font',Subtype:'Type1',BaseFont:'Helvetica',Encoding:'WinAnsiEncoding'})));
  if(!font.has(name('ZaDb')))font.set(name('ZaDb'),ctx.register(ctx.obj({Type:'Font',Subtype:'Type1',BaseFont:'ZapfDingbats'})));
  if(!form.has(name('DA')))form.set(name('DA'),L.PDFString.of('/Helv 0 Tf 0 g'));
}
const copiers=new WeakMap();
function copierFor(doc,ctx){
  if(!copiers.has(ctx))copiers.set(ctx,new Map());
  const m=copiers.get(ctx);
  if(!m.has(doc))m.set(doc,PDFLib.PDFObjectCopier.for(doc.context,ctx));
  return m.get(doc);
}

function turnLooks(ctx,w,turn){
  const L=PDFLib,ap=w.lookup(name('AP'));
  if(!(ap instanceof L.PDFDict))return;
  const one=v=>{
    const s=ctx.lookup(v);
    if(!(s instanceof L.PDFRawStream||s instanceof L.PDFContentStream))return v;
    const dict=s.dict.clone(ctx),m=dict.lookup(name('Matrix')),old=m instanceof L.PDFArray&&m.size()===6?[0,1,2,3,4,5].map(i=>m.lookup(i).asNumber()):[1,0,0,1,0,0];
    dict.set(name('Matrix'),ctx.obj(multiply(turn,old)));
    return ctx.register(L.PDFRawStream.of(dict,s instanceof L.PDFRawStream?s.contents:s.getContents()));
  };
  const made=ap.clone(ctx);
  for(const [k,v] of ap.entries()){
    const d=ctx.lookup(v);
    if(d instanceof L.PDFDict){const states=d.clone(ctx);for(const [s,x] of d.entries())states.set(s,one(x));made.set(k,states)}
    else made.set(k,one(v));
  }
  w.set(name('AP'),made);
}

// Put a new value in a field and draw how it looks.
function fill(pdf,w,f,info,value,turn,fonts){
  const L=PDFLib,ctx=pdf.context,dict=(more={})=>{
    // The field's own directions, seen in the page: its text may run sideways.
    const u=[info.m[0],info.m[1]],v=[-info.m[2],-info.m[3]];
    return {Type:'XObject',Subtype:'Form',BBox:[0,0,info.w,info.h],Matrix:multiply(turn,[u[0],u[1],v[0],v[1],0,0]),...more};
  };
  const box=()=>{
    const out=[],l=info.line||0,ring=info.kind==='radio'?ellipse(info.w/2,info.h/2,info.w/2-l/2,info.h/2-l/2):`${nums(l/2,l/2,info.w-l,info.h-l)} re`;
    if(info.cover)out.push(`1 g ${nums(0,0,info.w,info.h)} re f`);
    if(info.bg)out.push(`${nums(...rgb(info.bg))} rg ${ring} f`);
    if(info.border&&l)out.push(`${nums(...rgb(info.border))} RG ${nums(l)} w ${ring} S`);
    return out;
  };
  if(info.kind==='check'||info.kind==='radio'){
    const on=isOn(info,value),ap=w.lookup(name('AP')),looks=ap instanceof L.PDFDict?ap.lookup(name('N')):null;
    let state=looks instanceof L.PDFDict?looks.keys().find(k=>k!==name('Off')):null;
    if(!state){
      // No picture of the box in the file: draw one.
      state=name(info.state||(/^[\w-]+$/.test(info.on)?info.on:'Yes'));
      const color=nums(...rgb(info.color)),mark=info.kind==='radio'?`${color} rg ${ellipse(info.w/2,info.h/2,info.w*.25,info.h*.25)} f`:`${color} RG ${nums(Math.max(1,Math.min(info.w,info.h)*.13))} w ${CHECK.map(([x,y],i)=>`${nums(x*info.w,(1-y)*info.h)} ${i?'l':'m'}`).join(' ')} S`;
      const N=ctx.obj({Off:ctx.register(ctx.stream(box().join('\n'),dict()))});
      N.set(state,ctx.register(ctx.stream([...box(),mark].join('\n'),dict())));
      w.set(name('AP'),ctx.obj({N}));
    }
    w.set(name('AS'),on?state:name('Off'));
    if(on)f.set(name('V'),state);else if(value==='Off')f.set(name('V'),name('Off'));
    return;
  }
  const text=s=>L.PDFHexString.fromText(s);
  f.set(name('V'),Array.isArray(value)?ctx.obj(value.map(text)):text(String(value)));
  for(const k of ['I','RV'])f.delete(name(k));
  const D=[1,0,0,-1,0,info.h],XObject={},Font={},parts=[];
  layoutField(info,value).parts.forEach((p,i)=>{
    const {image,box:b}=textPicture(pdf,p);
    XObject[`T${i}`]=image;
    parts.push(`q ${nums(...multiply(D,[b[2],0,0,-b[3],b[0],b[1]+b[3]]))} cm /T${i} Do Q`,hiddenText(p,D,fonts,font=>{Font[font.name]=font.ref;return font.name}));
  });
  const N=ctx.register(ctx.stream([...box(),'/Tx BMC','q',`${nums(0,0,info.w,info.h)} re W n`,...parts,'Q','EMC'].join('\n'),dict({Resources:{XObject,Font}})));
  w.set(name('AP'),ctx.obj({N}));
}
function ellipse(x,y,a,b){
  const k=.5523,c=(...v)=>nums(...v);
  return `${c(x+a,y)} m ${c(x+a,y+b*k,x+a*k,y+b,x,y+b)} c ${c(x-a*k,y+b,x-a,y+b*k,x-a,y)} c ${c(x-a,y-b*k,x-a*k,y-b,x,y-b)} c ${c(x+a*k,y-b,x+a,y-b*k,x+a,y)} c h`;
}
