import {openPdf,closePdf} from './core.js';
import {buildPages} from './build-pages.js';
import {APPLY_ORDER,applyOp,cutsOff,opPlaces} from './ops.js';
import {buildCompressedPdf} from './compress.js';
import {cleanMetadata} from './metadata.js';
import {splitGroups} from './split.js';
import {pdfText} from './text-extract.js';
import {collectImages} from './extract-images.js';
import {photoOptions} from './photo.js';
import {addNavigation,movePlaces} from './navigation.js';
import {addNotes,flattenAnnotations,hasNotes} from './notes-pdf.js';
import {addForms,hasForms,lostFields} from './forms-pdf.js';
import {protections} from './protection.js';
import {CHECK_RESULT,REMOVE_OUTLINE,addedText,checkPictures,checkResult,withoutHidden} from './redact.js';

// One document, four steps: the pages the user kept (in order) → 加工 → the chosen output.
// The editor preview runs the very same steps on a single page.

export const SIZE_PRESETS={mid:{quality:0.8,dpi:150},min:{quality:0.6,dpi:96}};
export const IMAGE_TYPES={jpg:['image/jpeg','jpg'],png:['image/png','png'],webp:['image/webp','webp']};

export const keptPages=docs=>docs.flatMap(d=>d.pages).filter(p=>p.keep);
export const opsApply=fmt=>fmt==='pdf'||fmt==='split'||fmt==='image';

async function loadZip(){const {loadJSZip}=await import('../src/utility-vendor.js');return loadJSZip()}
const pad=(n,w=2)=>String(n).padStart(w,'0');

// Pages as one PDF (1-up, as viewers show them), then the switched-on 加工 in order.
// `redact`: see buildPages. `added`: the text 加工 put on pages with a black box, for the last check.
export async function processPages(pages,ops,{normalize=true,withOps=true,offset=0,total,ids,photo,redact=true}={}){
  const base=await buildPages({pages,mode:1,normalize,photo,redact}),check=CHECK_RESULT&&base.redacted>0;
  let bytes=base.bytes,places=base.places;
  if(check)await withPdfjs(bytes,doc=>checkPictures(doc,places));
  if(withOps){
    const ctx={offset,total:total??pages.length,ids:ids??pages.map(p=>p.id)};
    for(const type of APPLY_ORDER){const op=ops?.[type];if(op?.on){bytes=await applyOp(type,bytes,op.settings,ctx);places=opPlaces(type,places,op.settings,ctx.ids)}}
  }
  const added=check?await withPdfjs(bytes,doc=>addedText(doc,places)):null;
  return {bytes,places,rasterPages:base.rasterPages,redacted:base.redacted,flattened:base.flattened,added};
}

async function nUp(bytes,{layout,orientation,gap,margin}){
  const file=new File([bytes],'pages.pdf',{type:'application/pdf',lastModified:0});
  const count=(await PDFLib.PDFDocument.load(bytes)).getPageCount();
  const pages=Array.from({length:count},(_,i)=>({file,sourceIndex:i,rotation:0,mirror:'none',keep:true}));
  return buildPages({pages,mode:Number(layout),orientation,gap:Number(gap)||0,margin:Number(margin)||0});
}

async function withPdfjs(bytes,fn){
  const doc=await openPdf(bytes.slice());
  try{return await fn(doc)}finally{closePdf(doc)}
}

async function compress(bytes,preset){
  return withPdfjs(bytes,doc=>buildCompressedPdf(doc,preset));
}

// The pages with their fields and 標註, for outputs that do not go through addNavigation.
export async function withMarks(bytes,places,{flat=false,values=true}={}){
  const form=await hasForms(places);
  if(!form&&!hasNotes(places.map(p=>p.page)))return bytes;
  const pdf=await PDFLib.PDFDocument.load(bytes,{updateMetadata:false});
  await addForms(pdf,places,{values});
  if(values)await addNotes(pdf,places);
  // Text is only read from the page itself.
  if(flat)pdf.getPages().forEach(flattenAnnotations);
  return pdf.save();
}

// Pages with a black box: what the file says about itself can repeat what they hide.
async function finishPdf(bytes,ops,redacted=0){
  return ops?.meta?.on||redacted?(await cleanMetadata(bytes)).bytes:bytes;
}

async function renderImages(bytes,{imgFmt='jpg',imgDpi=150},onProgress){
  const [type,ext]=IMAGE_TYPES[imgFmt]||IMAGE_TYPES.jpg;
  return withPdfjs(bytes,async doc=>{
    const out=[];let fellBack=false;
    for(let i=1;i<=doc.numPages;i++){
      onProgress?.(i,doc.numPages);
      const page=await doc.getPage(i),vp=page.getViewport({scale:(Number(imgDpi)||150)/72}),c=document.createElement('canvas');
      c.width=Math.max(1,Math.round(vp.width));c.height=Math.max(1,Math.round(vp.height));
      const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
      await page.render({canvasContext:g,viewport:vp}).promise;
      const blob=await new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(new Error('無法建立頁面影像')),type,0.9));
      if(blob.type!==type)fellBack=true;
      out.push({blob,ext:blob.type==='image/png'?'png':blob.type==='image/jpeg'?'jpg':ext});
      c.width=c.height=0;page.cleanup?.();
    }
    return {images:out,fellBack};
  });
}

// Output groups for "拆成多個 PDF", 0-based indices into the kept pages.
export function outputGroups(output,count){
  return splitGroups(output.splitMethod,count,{n:output.splitN,ranges:output.splitRanges});
}

export function outputName(docs){
  const names=docs.map(d=>d.name).filter(Boolean);
  return names.length===1?names[0]:'merged';
}

export function downloadLabel(output,{count=0,groups=0}={}){
  if(output.fmt==='split')return groups>1?`下載 ${groups} 個 PDF（ZIP）`:'下載 PDF';
  if(output.fmt==='image')return count>1?`下載 ${count} 張圖片（ZIP）`:'下載圖片';
  if(output.fmt==='text')return output.textFmt==='md'?'下載 Markdown':'下載文字檔';
  if(output.fmt==='embed')return '下載內嵌圖片（ZIP）';
  return '下載 PDF';
}

// Build the download for the current workspace. Returns {blob, name, message}.
export async function runExport(docs,output,ops,{onProgress}={}){
  const kept=keptPages(docs);
  if(!kept.length)throw new Error('沒有要輸出的頁面（全部都被排除了）');
  const pages=await withoutHidden(kept),base=outputName(docs),notes=[];
  const step=(label)=>onProgress?.(label);
  step('整理頁面中…');
  const processed=await processPages(pages,ops,{normalize:output.normalize!==false,withOps:opsApply(output.fmt),photo:photoOptions(output)});
  if(processed.rasterPages)notes.push(`${processed.rasterPages} 頁來自無法直接讀取的檔案（例如加密），改以影像輸出`);
  let {bytes,places}=processed;
  const {redacted,added}=processed;
  // Only for the file itself: a page with a black box may be in any part of it.
  const last=async(file,at)=>{if(added)await withPdfjs(file,doc=>checkResult(doc,at,added));return file};
  if(redacted){
    if(processed.flattened)notes.push(`另有 ${processed.flattened} 頁和遮蔽頁共用內容，為了不把遮蔽的東西帶出去，也轉成影像`);
    notes.push(`已遮蔽 ${redacted} 頁。傳出去之前，請打開下載的檔案逐頁看過`);
  }
  const navigation={notes:true,outline:!(redacted&&REMOVE_OUTLINE)};
  if(await lostFields(pages))notes.push('有密碼保護的表單：填好的內容已固定在頁面上，不能再修改');
  const had=await protections(pages);
  if(had.locked)notes.push('下載的檔案沒有密碼保護');
  if(had.signed&&(output.fmt==='pdf'||output.fmt==='split'))notes.push('原檔的數位簽章在這個檔案裡已經失效');

  if(output.fmt==='pdf'){
    if(Number(output.layout)>1){
      step('排版中…');
      const sheets=await nUp(bytes,output);
      bytes=sheets.bytes;
      places=movePlaces(places,p=>{const s=sheets.places[p.sheet];return {scale:s.scale,x:s.x,y:s.y,width:s.width,height:s.height,sheet:s.sheet}});
    }
    if(output.size!=='orig'&&SIZE_PRESETS[output.size]){
      step('壓縮中…');
      const small=await compress(bytes,SIZE_PRESETS[output.size]),smaller=small.length<bytes.length;
      // What was cut off must not come back with the original quality: people choose a smaller size to be
      // rid of it (the guide and 輸出 say so).
      if(smaller||cutsOff(ops))bytes=small;
      if(!smaller)notes.push(cutsOff(ops)?'檔案沒有變小，但裁掉的內容已經去掉了':'壓縮後沒有變小，已改給原始品質（保留文字）的版本');
    }
    step('整理目錄、連結和標註…');
    bytes=await last(await finishPdf(await addNavigation(bytes,places,navigation),ops,redacted),places);
    return {blob:new Blob([bytes],{type:'application/pdf'}),name:`${base}.pdf`,message:'PDF 已下載',notes};
  }

  if(output.fmt==='split'){
    const groups=outputGroups(output,pages.length).filter(g=>g.length);
    if(!groups.length)throw new Error('拆分後沒有任何頁面');
    const src=await PDFLib.PDFDocument.load(bytes),files=[];
    for(const [n,group] of groups.entries()){
      step(`拆分中… ${n+1} / ${groups.length}`);
      const out=await PDFLib.PDFDocument.create();
      (await out.copyPages(src,group)).forEach(p=>out.addPage(p));
      const part=places.filter(p=>group.includes(p.sheet)).map(p=>({...p,sheet:group.indexOf(p.sheet)}));
      files.push(await last(await finishPdf(await addNavigation(await out.save(),part,navigation),ops,redacted),part));
    }
    if(files.length===1)return {blob:new Blob([files[0]],{type:'application/pdf'}),name:`${base}.pdf`,message:'PDF 已下載',notes};
    const JSZip=await loadZip(),zip=new JSZip();
    files.forEach((f,i)=>zip.file(`${base}_part${pad(i+1)}.pdf`,f));
    return {blob:await zip.generateAsync({type:'blob'}),name:`${base}_split.zip`,message:`已拆成 ${files.length} 個 PDF`,notes};
  }

  if(output.fmt==='image'||output.fmt==='text')bytes=await withMarks(bytes,places,{flat:output.fmt==='text'});

  if(output.fmt==='image'){
    const {images,fellBack}=await renderImages(bytes,output,(i,n)=>step(`轉成圖片… ${i} / ${n}`));
    if(fellBack)notes.push('這個瀏覽器不支援 WebP，已改存 PNG');
    if(images.length===1)return {blob:images[0].blob,name:`${base}.${images[0].ext}`,message:'圖片已下載',notes};
    const JSZip=await loadZip(),zip=new JSZip();
    images.forEach((im,i)=>zip.file(`${base}_p${pad(i+1,3)}.${im.ext}`,im.blob));
    return {blob:await zip.generateAsync({type:'blob'}),name:`${base}_images.zip`,message:`已轉成 ${images.length} 張圖片`,notes};
  }

  if(output.fmt==='text'){
    step('擷取文字中…');
    const texts=await withPdfjs(bytes,doc=>pdfText(doc));
    // A file of page headings only helps no one: say so instead (like 內嵌圖片 without images).
    const empty=texts.filter(t=>!t.trim()).length-redacted;
    if(redacted&&empty+redacted===texts.length)throw new Error('沒有抓到任何文字：遮蔽過的頁面會變成影像，不能再抓文字'+(empty?'，其他頁面可能是掃描檔（只有影像）':''));
    if(empty===texts.length)throw new Error('沒有抓到任何文字：這份文件可能是掃描檔（只有影像），需要另外做文字辨識');
    if(empty)notes.push(`有 ${empty} 頁沒有抓到文字（可能是掃描的頁面）`);
    if(output.textFmt==='md'){
      const md=[`# ${base}`,...texts.flatMap((t,i)=>['',`## 第 ${i+1} 頁`,'',t||''])].join('\n');
      return {blob:new Blob([md+'\n'],{type:'text/markdown;charset=utf-8'}),name:`${base}.md`,message:'Markdown 已下載',notes};
    }
    const txt=texts.map((t,i)=>`--- 第 ${i+1} 頁 ---\n${t}`).join('\n\n');
    return {blob:new Blob([txt+'\n'],{type:'text/plain;charset=utf-8'}),name:`${base}.txt`,message:'文字檔已下載',notes};
  }

  if(output.fmt==='embed'){
    step('取出圖片中…');
    const files=await withPdfjs(bytes,doc=>collectImages(bytes,doc));
    if(!files.length)throw new Error('這份文件沒有可以取出的內嵌圖片；要把整頁存成圖片，請改選「圖片」');
    const JSZip=await loadZip(),zip=new JSZip();
    files.forEach(f=>zip.file(f.name,f.data));
    return {blob:await zip.generateAsync({type:'blob'}),name:`${base}_embedded-images.zip`,message:`已取出 ${files.length} 張圖片`,notes};
  }
  throw new Error('不支援的輸出格式');
}

// The editor preview: one page (index `index` of the whole output) after the given 加工.
// The page itself only changes when it is turned or mirrored, so the last few are kept and
// only the 加工 run again while settings are edited. Callers must not hand the returned bytes
// to pdf.js directly (it takes ownership of the buffer): pass a copy.
const previewBases=new Map();
export async function previewPage(page,ops,{index=0,total=1,ids=[],normalize=true,photo=photoOptions()}={}){
  const f=page.file,key=[f.name,f.size,f.lastModified,page.sourceIndex,page.rotation||0,page.mirror||'none',normalize,photo.page,photo.size,photo.strip].join('|');
  let bytes=previewBases.get(key);
  if(!bytes){
    bytes=(await buildPages({pages:[page],mode:1,normalize,photo,fields:true,redact:false})).bytes;
    previewBases.set(key,bytes);
    if(previewBases.size>8)previewBases.delete(previewBases.keys().next().value);
  }
  const ctx={offset:index,total,ids};
  for(const type of APPLY_ORDER){const op=ops?.[type];if(op?.on)bytes=await applyOp(type,bytes,op.settings,ctx)}
  return bytes;
}
