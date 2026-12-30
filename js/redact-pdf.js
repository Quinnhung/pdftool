// What a page with a black box could leave behind through the other pages of its file.
//
// Pages of a PDF often share one list of fonts and pictures. Copying page 3 then also copies the
// picture that is only shown on page 2, unseen but still in the file. So before pages are copied, the
// lists are cut down to what each page really draws, and the pages that are not copied are emptied.
// When a page cannot be read well enough for that, prunePage throws and the page becomes a picture too.

const name=s=>PDFLib.PDFName.of(s);
const KINDS=['XObject','Font','Pattern','Shading','ExtGState','ColorSpace','Properties'];
const PAGE_KEYS=new Set(['Type','Parent','Resources','Contents','MediaBox','CropBox','BleedBox','TrimBox','ArtBox','Rotate','UserUnit','Annots','Group','Tabs']);
const isDict=o=>o instanceof PDFLib.PDFDict,isStream=o=>o instanceof PDFLib.PDFStream;

function decoded(stream){
  if(stream instanceof PDFLib.PDFRawStream)return PDFLib.decodePDFRawStream(stream).decode();
  if(stream.getUnencodedContents)return stream.getUnencodedContents();
  throw new Error('unreadable stream');
}

// ---------- reading what is drawn ----------
const SPACE=new Set([0,9,10,12,13,32]),DELIMITER=new Set([...'()<>[]{}/%'].map(c=>c.charCodeAt(0)));
const plain=s=>s.replace(/#([0-9A-Fa-f]{2})/g,(_,h)=>String.fromCharCode(parseInt(h,16)));

// Every name an operator uses, by kind; `all`: every name there is, for the comparison in `needs`.
export function namesIn(bytes,used=new Map(),all=new Set()){
  const add=(kind,n)=>{if(n!==undefined){if(!used.has(kind))used.set(kind,new Set());used.get(kind).add(n)}};
  const end=bytes.length,code=c=>c.charCodeAt(0);
  let i=0,names=[];
  const word=()=>{const from=i;while(i<end&&!SPACE.has(bytes[i])&&!DELIMITER.has(bytes[i]))i++;return String.fromCharCode(...bytes.subarray(from,Math.min(i,from+128)))};
  while(i<end){
    const c=bytes[i];
    if(SPACE.has(c)){i++;continue}
    if(c===code('%')){while(i<end&&bytes[i]!==10&&bytes[i]!==13)i++;continue}
    if(c===code('(')){
      let depth=1;i++;
      while(i<end&&depth){const d=bytes[i++];if(d===92)i++;else if(d===40)depth++;else if(d===41)depth--}
      if(depth)throw new Error('open string');
      continue;
    }
    if(c===code('<')){if(bytes[i+1]===c){i+=2;continue}while(i<end&&bytes[i]!==code('>'))i++;i++;continue}
    if(c===code('/')){i++;const n=plain(word());names.push(n);all.add(n);continue}
    if(DELIMITER.has(c)){i++;continue}
    const op=word();
    if(/^[+\-.\d]/.test(op))continue;
    if(op==='Do')add('XObject',names.at(-1));
    else if(op==='Tf')add('Font',names.at(-1));
    else if(op==='gs')add('ExtGState',names.at(-1));
    else if(op==='sh')add('Shading',names.at(-1));
    else if(op==='scn'||op==='SCN')add('Pattern',names.at(-1));
    else if(op==='cs'||op==='CS')add('ColorSpace',names.at(-1));
    else if(op==='BDC'||op==='DP')add('Properties',names[1]);
    else if(op==='ID'){
      // A picture inside the drawing: its data ends at EI between spaces.
      names.forEach(n=>add('ColorSpace',n));
      i++;
      while(i<end&&!(SPACE.has(bytes[i])&&bytes[i+1]===69&&bytes[i+2]===73&&(i+3>=end||SPACE.has(bytes[i+3]))))i++;
      if(i>=end)throw new Error('open picture');
      i+=3;
    }
    if(op!=='true'&&op!=='false'&&op!=='null'&&op!=='BI')names=[];
  }
  return {used,all};
}

const entry=(res,kind,n)=>{const d=res.lookup(name(kind));return isDict(d)?d.lookup(name(n)):undefined};
const resourcesOf=o=>{const r=(isStream(o)?o.dict:o).lookup(name('Resources'));return isDict(r)?r:null};
// The drawings inside something a page uses: a form, a pattern, a drawn font, the mask of a state.
function drawingsOf(kind,o){
  if(kind==='XObject')return isStream(o)&&o.dict.lookup(name('Subtype'))===name('Form')?[{own:o,streams:[o]}]:[];
  if(kind==='Pattern')return isStream(o)?[{own:o,streams:[o]}]:[];
  if(kind==='Font'&&isDict(o)&&o.lookup(name('Subtype'))===name('Type3')){
    const procs=o.lookup(name('CharProcs'));
    return [{own:o,streams:isDict(procs)?procs.keys().map(k=>procs.lookup(k)).filter(isStream):[]}];
  }
  if(kind==='ExtGState'&&isDict(o)){const m=o.lookup(name('SMask')),g=isDict(m)?m.lookup(name('G')):null;return isStream(g)?[{own:g,streams:[g]}]:[]}
  return [];
}

// Cut `res` down to what `streams` draw, and the lists of the forms they use. Returns the new list.
function trim(res,streams,ctx,done){
  const used=new Map(),all=new Set(),seen=new Set(),inner=[],texts=[];
  const read=bytes=>{texts.push(bytes);namesIn(bytes,used,all)};
  streams.forEach(read);
  for(let more=true;more;){
    more=false;
    for(const kind of KINDS)for(const n of [...used.get(kind)||[]]){
      if(seen.has(kind+n))continue;
      seen.add(kind+n);more=true;
      dropPrivate(entry(res,kind,n));
      for(const d of drawingsOf(kind,entry(res,kind,n))){
        // Without a list of its own it draws with this one.
        if(resourcesOf(d.own))inner.push(d);else d.streams.forEach(s=>read(decoded(s)));
      }
    }
  }
  // A name of the list that stands in the drawing but was not read as one: do not guess.
  const known=new Set(KINDS.flatMap(k=>{const d=res.lookup(name(k));return isDict(d)?d.keys().map(x=>x.decodeText?.()??plain(x.asString().slice(1))):[]}));
  for(const bytes of texts)for(const m of new TextDecoder('latin1').decode(bytes).matchAll(/\/([^\s\0()<>[\]{}/%]+)/g)){
    const n=plain(m[1]);
    if(known.has(n)&&!all.has(n))throw new Error('unclear drawing');
  }
  const out=ctx.obj({}),sets=res.get(name('ProcSet'));
  if(sets)out.set(name('ProcSet'),sets);
  for(const kind of KINDS){
    const from=res.lookup(name(kind));
    if(!isDict(from))continue;
    const to=ctx.obj({}),mine=used.get(kind)||new Set();
    for(const [k,v] of from.entries()){
      const n=k.decodeText?.()??plain(k.asString().slice(1));
      if(mine.has(n)||(kind==='ColorSpace'&&/^Default(Gray|RGB|CMYK)$/.test(n)))to.set(k,v);
    }
    if(to.keys().length)out.set(name(kind),to);
  }
  for(const d of inner)trimOwn(d,ctx,done);
  return out;
}
// `done`: thing → whether it worked. One that failed fails for every page that uses it.
function trimOwn({own,streams},ctx,done){
  if(done.get(own))return;
  if(done.has(own))throw new Error('unclear drawing');
  done.set(own,false);
  const dict=isStream(own)?own.dict:own;
  dict.set(name('Resources'),trim(resourcesOf(own),streams.map(decoded),ctx,done));
  done.set(own,true);
}
// Notes of drawing programs inside a picture or form: they can hold the whole first drawing.
function dropPrivate(o){if(isStream(o))for(const k of ['PieceInfo','Metadata','Ref','OPI','Alternates'])o.dict.delete(name(k))}

// ---------- pages ----------
const above=d=>{const p=d.lookup(name('Parent'));return isDict(p)?p:null};
function lineOf(d){const out=[];for(let k=0;d&&k<50;k++){out.push(d);d=above(d)}return out}
const inherited=(d,key)=>lineOf(d).find(x=>x.has(name(key)))?.get(name(key));
const fieldName=d=>lineOf(d).map(x=>x.lookup(name('T'))?.decodeText?.()).filter(t=>t!==undefined).reverse().join('.');
// Leave on a page only what it draws. `done` is shared by the pages of one file; `hidden`: names of
// fields to be emptied (redact.js).
export function prunePage(page,done=new Map(),hidden=new Set()){
  const node=page.node,ctx=page.doc.context,res=node.Resources(),contents=node.lookup(name('Contents'));
  const parts=(contents instanceof PDFLib.PDFArray?contents.asArray().map(r=>ctx.lookup(r)):[contents]).filter(isStream).map(decoded);
  // The parts are read as one: a string may not, but an operator may be cut in two.
  const whole=new Uint8Array(parts.reduce((n,p)=>n+p.length+1,0));let at=0;
  for(const p of parts){whole.set(p,at);at+=p.length;whole[at++]=10}
  node.set(name('Resources'),res?trim(res,[whole],ctx,done):ctx.obj({}));
  for(const k of node.keys())if(!PAGE_KEYS.has(k.asString().slice(1)))node.delete(k);
  const annots=node.Annots(),mine=new Set(annots?.asArray().map(r=>ctx.lookup(r)));
  for(let i=(annots?.size()||0)-1;i>=0;i--){
    const a=annots.lookup(i);
    if(!isDict(a)){annots.remove(i);continue}
    if(a.lookup(name('Subtype'))===name('Widget')&&hidden.has(fieldName(a))&&inherited(a,'FT')!==name('Sig')){annots.remove(i);continue}
    // Actions can name fields, and with them what is filled in elsewhere.
    const action=a.lookup(name('A'));
    if(isDict(action)&&(!['URI','GoTo','GoToR','Named'].some(s=>action.lookup(name('S'))===name(s))||action.has(name('Next'))))a.delete(name('A'));
    for(const k of ['AA','SD','P'])a.delete(name(k));
    // An answer to a mark of another page, or its window, would bring that one along.
    for(const k of ['IRT','Popup','Parent'])if(a.lookup(name('Subtype'))!==name('Widget')&&a.has(name(k))&&!mine.has(a.lookup(name(k))))a.delete(name(k));
    // Only signature fields are still here. A field leads to its form, a signature to the whole file.
    if(a.lookup(name('Subtype'))===name('Widget')){
      for(const k of ['FT','T','Ff'])if(!a.has(name(k))&&inherited(a,k)!==undefined)a.set(name(k),inherited(a,k));
      for(const k of ['Parent','Kids','V','Lock','SV','DV','RV'])a.delete(name(k));
    }
    trimLooks(a,ctx,done);
  }
}
// The pictures of a field or mark (`a`): leave in them only what they draw.
export function trimLooks(a,ctx,done=new Map()){
  const looks=a.lookup(name('AP'));
  if(!isDict(looks))return;
  for(const k of looks.keys()){
    const l=looks.lookup(k);
    for(const s of isDict(l)?l.keys().map(x=>l.lookup(x)):[l])if(isStream(s)){dropPrivate(s);if(resourcesOf(s))trimOwn({own:s,streams:[s]},ctx,done)}
  }
}
// Empty a page that is not copied, so that a link to it brings nothing along.
export function emptyPage(page){
  const node=page.node,ctx=page.doc.context;
  for(const k of node.keys())if(!['Type','Parent','MediaBox'].includes(k.asString().slice(1)))node.delete(k);
  node.set(name('Resources'),ctx.obj({}));
}
