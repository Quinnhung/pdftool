import {getPDF} from './core.js';

// What an opened file has and a download cannot keep: a password (or limits on printing and copying) and
// a digital signature. Both hold for the file as a whole, and a download is always a new file.
// People are told in 輸出, and again when it has been downloaded.
const NONE={locked:false,signed:false},known=new WeakMap();

// Is there a signature in one of the signature fields? An empty one is only a place to sign.
async function isSigned(file){
  const L=PDFLib,name=s=>L.PDFName.of(s),seen=new Set(),items=(d,key)=>{const a=d.lookup(name(key));return a instanceof L.PDFArray?a.asArray().map((_,i)=>a.lookup(i)):[]};
  const look=(d,type)=>{
    if(!(d instanceof L.PDFDict)||seen.has(d))return false;
    seen.add(d);
    const kind=d.lookup(name('FT'))||type;
    return kind===name('Sig')&&!!d.lookup(name('V'))||items(d,'Kids').some(k=>look(k,kind));
  };
  const form=(await L.PDFDocument.load(await file.arrayBuffer(),{updateMetadata:false})).catalog.lookup(name('AcroForm'));
  return form instanceof L.PDFDict&&items(form,'Fields').some(f=>look(f));
}

export function protectionOf(file){
  if(file?.type!=='application/pdf')return Promise.resolve(NONE);
  if(!known.has(file))known.set(file,(async()=>{
    const {info}=await(await getPDF(file)).getMetadata(),locked=!!info.EncryptFilterName;
    // A file with a password cannot be looked into this way; then the file's own word has to do.
    return {locked,signed:!!info.IsSignaturesPresent&&(locked||await isSigned(file).catch(()=>true))};
  })().catch(e=>{console.warn(e);return NONE}));
  return known.get(file);
}

// For all files these pages come from.
export async function protections(pages){
  const all=await Promise.all([...new Set(pages.map(p=>p.file))].map(protectionOf));
  return {locked:all.some(p=>p.locked),signed:all.some(p=>p.signed)};
}
