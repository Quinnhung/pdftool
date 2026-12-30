import {openPdf,closePdf} from './core.js';
import {normalizeRotation,multiply,visualTransform,preservedTransform,drawOptions,visibleBox} from './pdf-geometry.js';
import {flattenAnnotations} from './notes-pdf.js';
import {takeFields} from './forms-pdf.js';
import {drawButtons,drawFields,drawMarks,fieldMode} from './forms.js';
import {drawNotes,isRedacted} from './notes.js';
import {emptyPage,prunePage} from './redact-pdf.js';
import {preparePhoto,photoPageSize,photoOptions,PHOTO_MARGIN} from './photo.js';

const A4={portrait:[595.28,841.89],landscape:[841.89,595.28]};

const fileKey=file=>file.name+'|'+file.size+'|'+file.lastModified;

function gridFor(mode,orientation){
  if(mode===2)return orientation==='landscape'?{cols:2,rows:1}:{cols:1,rows:2};
  if(mode===4)return {cols:2,rows:2};
  return {cols:1,rows:1};
}

function cellSize(layout,orientation){
  const [pageWidth,pageHeight]=A4[orientation],{cols,rows}=gridFor(layout.mode,orientation);
  return {pageWidth,pageHeight,cols,rows,cellWidth:(pageWidth-layout.margin*2-layout.gap*(cols-1))/cols,cellHeight:(pageHeight-layout.margin*2-layout.gap*(rows-1))/rows};
}

function fitIntoCell(width,height,cellWidth,cellHeight){
  const scale=Math.min(cellWidth/width,cellHeight/height);
  return {scale,width:width*scale,height:height*scale};
}

// An explicit choice wins; "auto" picks the sheet orientation that shows the first page largest.
function sheetOrientation(layout,first){
  if(layout.orientation==='portrait'||layout.orientation==='landscape')return layout.orientation;
  const fit=orientation=>{const c=cellSize(layout,orientation);return fitIntoCell(first.width,first.height,c.cellWidth,c.cellHeight).scale};
  return fit('landscape')>fit('portrait')+1e-9?'landscape':'portrait';
}

// Fallback for files pdf-lib cannot read (e.g. encrypted): render the unrotated page with PDF.js.
async function renderRasterPage(pdfjsDoc,index,source){
  const page=await pdfjsDoc.getPage(index+1);
  const base=page.getViewport({scale:1,rotation:0});
  const scale=Math.min(2,Math.sqrt((2400*2400)/(base.width*base.height)));
  const viewport=page.getViewport({scale,rotation:0});
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.ceil(viewport.width));
  canvas.height=Math.max(1,Math.ceil(viewport.height));
  const mode=fieldMode(source);
  await page.render({canvasContext:canvas.getContext('2d'),viewport,...mode}).promise;
  // Fields made here stay fields; only those of the file are drawn into the picture.
  if(mode.annotationMode===2){await drawButtons(canvas.getContext('2d'),source,viewport.transform,mode);await drawFields(canvas.getContext('2d'),source,viewport.transform,{own:false})}
  const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('無法建立頁面影像')),'image/png'));
  canvas.width=canvas.height=0;
  page.cleanup?.();
  // Where the visible page begins, as for pages that can be copied.
  const [left,bottom]=page.view;
  return {bytes:await blob.arrayBuffer(),width:base.width,height:base.height,left,bottom,unit:(page.view[2]-left)/base.width,rotation:normalizeRotation(page.rotate)};
}

// Pages that become a picture because of 遮蔽: sharp enough to print, within what phones can draw.
const PICTURE_DPI=200,PICTURE_AREA=16e6,PNG_LIMIT=1.5*1024*1024;
async function encode(canvas){
  const blob=type=>new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('無法建立頁面影像')),type,.92));
  let best=await blob('image/png'),png=true;
  if(best.size>PNG_LIMIT){const jpg=await blob('image/jpeg');if(jpg.type==='image/jpeg'&&jpg.size<best.size){best=jpg;png=false}}
  const bytes=new Uint8Array(await best.arrayBuffer());
  canvas.width=canvas.height=0;
  return {bytes,png};
}
// `marks`: draw the 標註 and fields into it as well, the black boxes last. Without, only the page
// itself: its fields and 標註 are put on later, as on any other page.
async function renderPicture(pdfjsDoc,index,source,marks){
  const page=await pdfjsDoc.getPage(index+1),base=page.getViewport({scale:1,rotation:0});
  const scale=Math.min(PICTURE_DPI/72,Math.sqrt(PICTURE_AREA/(base.width*base.height))),viewport=page.getViewport({scale,rotation:0});
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.ceil(viewport.width));canvas.height=Math.max(1,Math.ceil(viewport.height));
  const g=canvas.getContext('2d'),mode=fieldMode(source,marks?undefined:true);
  await page.render({canvasContext:g,viewport,...mode}).promise;
  if(marks)await drawMarks(g,source,viewport.transform,mode);
  page.cleanup?.();
  const [left,bottom]=page.view;
  // The page is as large as its canvas, or a sliver at the edge would shift the box.
  return {...await encode(canvas),width:base.width,height:base.height,left,bottom,unit:(page.view[2]-left)/base.width,rotation:normalizeRotation(page.rotate)};
}
// A photo with a black box: drawn again, so nothing of the first file is left, its small preview included.
async function redactPhoto(ph,size,notes){
  const bmp=await createImageBitmap(new Blob([ph.bytes],{type:ph.png?'image/png':'image/jpeg'}));
  try{
    const s=Math.min(1,Math.sqrt(PICTURE_AREA/(bmp.width*bmp.height))),canvas=document.createElement('canvas'),g=canvas.getContext('2d');
    canvas.width=Math.max(1,Math.round(bmp.width*s));canvas.height=Math.max(1,Math.round(bmp.height*s));
    g.fillStyle='#fff';g.fillRect(0,0,canvas.width,canvas.height);
    g.drawImage(bmp,0,0,canvas.width,canvas.height);
    await drawNotes(g,notes,[canvas.width/size.width,0,0,-canvas.height/size.height,0,canvas.height]);
    return await encode(canvas);
  }finally{bmp.close?.()}
}

// Cut what the pages of one file share with its pages that have a black box. Returns the pages
// (source indices) for which that cannot be done: they have to become pictures too.
function isolate(doc,pages,black){
  const keep=new Set(pages.filter(p=>!black(p)).map(p=>p.sourceIndex)),pictures=new Set(),done=new Map(),names=hiddenNames(pages);
  for(const i of keep)try{prunePage(doc.getPage(i),done,names)}catch(e){console.warn(e);pictures.add(i)}
  doc.getPages().forEach((page,i)=>{if(!keep.has(i)||pictures.has(i))emptyPage(page)});
  return pictures;
}
const hiddenNames=pages=>pages.find(p=>p.hidden)?.hidden.names||new Set();

// The pages of the workspace as one PDF. PDF pages stay vector (text stays searchable, page size
// unchanged): untouched pages are copied as they are, rotated / mirrored pages are
// embedded and transformed. Only PDFs that pdf-lib cannot read are rasterised.
// `places` tells where each page went, for links and the outline (see navigation.js).
// Form fields are left out unless `fields`: they are made again at the end (forms-pdf.js).
// photo: how JPG / PNG pages are made (see photo.js): {page:'fit'|'a4', size, strip}.
// redact: pages with a black box (遮蔽) become pictures with the black in them, `redacted` in all.
// `flattened` more are pictures because what they share with those could not be told apart. Only
// what is shown on screen turns this off: there the boxes are drawn on top and can still be undone.
export async function buildPages({pages,mode=1,orientation='auto',gap=8,margin=12,normalize=true,forceRaster=false,photo={},fields=false,redact=true}){
  const photoOpts=photoOptions({photoPage:photo.page,photoSize:photo.size,photoStrip:photo.strip});
  if(!pages?.length)throw Error('沒有可匯出的頁面');
  const out=await PDFLib.PDFDocument.create();
  const sources=new Map();
  const black=p=>redact&&isRedacted(p);
  let rasterPages=0,redacted=0,flattened=0,sheet=null;
  try{
    for(const p of pages){
      if(!p.file)throw Error('頁面來源檔案遺失，無法匯出');
      if(p.file.type!=='application/pdf'||sources.has(fileKey(p.file)))continue;
      const bytes=await p.file.arrayBuffer();
      let doc=null;
      if(!forceRaster){try{doc=await PDFLib.PDFDocument.load(bytes,{updateMetadata:false})}catch{doc=null}}
      const src=doc?{doc}:{raster:await openPdf(new Uint8Array(bytes),{name:p.file.name})};
      sources.set(fileKey(p.file),src);
      if(!doc)continue;
      const same=pages.filter(x=>x.file?.type==='application/pdf'&&fileKey(x.file)===fileKey(p.file));
      if(same.some(black)){src.raster=await openPdf(new Uint8Array(bytes),{name:p.file.name});src.pictures=isolate(doc,same,black)}
    }

    if(!fields)for(const [key,src] of sources)if(src.doc)takeFields(src.doc,pages.filter(p=>p.file.type==='application/pdf'&&fileKey(p.file)===key).map(p=>p.sourceIndex));

    const items=[];
    for(const p of pages){
      const userRotation=normalizeRotation(p.rotation||0),mirror=p.mirror||'none';
      if(p.file.type==='application/pdf'){
        const src=sources.get(fileKey(p.file));
        if(black(p)||src.pictures?.has(p.sourceIndex)){
          const r=await renderPicture(src.raster,p.sourceIndex,p,black(p));
          if(black(p))redacted++;else flattened++;
          items.push({kind:'image',bytes:r.bytes,png:r.png,width:r.width,height:r.height,box:{left:r.left,bottom:r.bottom},unit:r.unit,rotation:normalizeRotation(r.rotation+userRotation),mirror});
        }else if(src.doc){
          const page=src.doc.getPage(p.sourceIndex),box=visibleBox(page.getMediaBox(),page.getCropBox());
          items.push({kind:'pdf',src,index:p.sourceIndex,page,box,width:box.width,height:box.height,rotation:normalizeRotation(page.getRotation().angle+userRotation),mirror});
        }else{
          const raster=await renderRasterPage(src.raster,p.sourceIndex,p);
          rasterPages++;
          items.push({kind:'image',bytes:raster.bytes,png:true,width:raster.width,height:raster.height,box:{left:raster.left,bottom:raster.bottom},unit:raster.unit,rotation:normalizeRotation(raster.rotation+userRotation),mirror});
        }
      }else{
        const ph=await preparePhoto(p.file,photoOpts),size=photoPageSize(ph.width,ph.height),made=black(p)?await redactPhoto(ph,size,p.notes):ph;
        if(black(p))redacted++;
        items.push({kind:'image',bytes:made.bytes,png:made.png,width:size.width,height:size.height,rotation:userRotation,mirror,onPaper:photoOpts.page==='a4'});
      }
    }

    // Copy or embed once per source file so shared fonts and images are only copied once.
    const oneUp=mode===1;
    items.forEach(item=>{if(item.kind==='pdf')item.copy=oneUp&&item.mirror==='none'&&(!normalize||item.rotation===0)});
    for(const src of new Set(items.filter(i=>i.kind==='pdf').map(i=>i.src))){
      const copyItems=items.filter(i=>i.src===src&&i.copy),embedItems=items.filter(i=>i.src===src&&!i.copy);
      if(copyItems.length)(await out.copyPages(src.doc,copyItems.map(i=>i.index))).forEach((copied,n)=>{copyItems[n].copied=copied});
      embedItems.forEach(i=>flattenAnnotations(i.page));
      if(embedItems.length)(await out.embedPages(embedItems.map(i=>i.page),embedItems.map(i=>({left:i.box.left,bottom:i.box.bottom,right:i.box.right,top:i.box.top})))).forEach((embedded,n)=>{embedItems[n].embedded=embedded});
    }
    for(const item of items){
      if(item.kind!=='image')continue;
      item.image=item.png?await out.embedPng(item.bytes):await out.embedJpg(item.bytes);
      item.bytes=null;
      if(item.width===undefined){item.width=item.image.width;item.height=item.image.height}
    }

    const place=(target,item,matrix,scale=1,dx=0,dy=0)=>{
      const o=drawOptions(matrix,scale,dx,dy),rotate=PDFLib.degrees(o.rotate);
      if(item.kind==='pdf')target.drawPage(item.embedded,{x:o.x,y:o.y,rotate,xScale:o.xScale,yScale:o.yScale});
      else target.drawImage(item.image,{x:o.x,y:o.y,rotate,width:o.xScale*item.width,height:o.yScale*item.height});
    };

    // From a point of the source page to the output page as it is shown.
    const locate=(item,t)=>item.box?multiply(t.matrix,[1/(item.unit||1),0,0,1/(item.unit||1),-item.box.left/(item.unit||1),-item.box.bottom/(item.unit||1)]):t.matrix;
    const places=[];
    if(oneUp){
      for(const [i,item] of items.entries()){
        const seen=visualTransform(item.width,item.height,item.rotation,item.mirror);
        if(!item.onPaper)places.push({page:pages[i],sheet:i,matrix:locate(item,seen),width:seen.width,height:seen.height});
        if(item.copy){out.addPage(item.copied).setRotation(PDFLib.degrees(item.rotation));continue}
        if(item.onPaper){
          // A photo on A4, turned to suit the photo, with a white margin.
          const t=visualTransform(item.width,item.height,item.rotation,item.mirror),[W,H]=t.width>t.height?A4.landscape:A4.portrait;
          const s=Math.min((W-2*PHOTO_MARGIN)/t.width,(H-2*PHOTO_MARGIN)/t.height);
          const x=(W-t.width*s)/2,y=(H-t.height*s)/2;
          place(out.addPage([W,H]),item,t.matrix,s,x,y);
          places.push({page:pages[i],sheet:i,matrix:multiply([s,0,0,s,x,y],t.matrix),width:W,height:H});
          continue;
        }
        const t=normalize?visualTransform(item.width,item.height,item.rotation,item.mirror):preservedTransform(item.width,item.height,item.rotation,item.mirror);
        const target=out.addPage([t.width,t.height]);
        place(target,item,t.matrix);
        target.setRotation(PDFLib.degrees(normalize?0:t.rotation));
      }
    }else{
      const layout={mode,orientation,gap,margin};
      sheet=sheetOrientation(layout,visualTransform(items[0].width,items[0].height,items[0].rotation));
      const {pageWidth,pageHeight,cols,rows,cellWidth,cellHeight}=cellSize(layout,sheet);
      if(cellWidth<=0||cellHeight<=0)throw Error('邊界或間距設定過大');
      let target=null;
      items.forEach((item,i)=>{
        const slot=i%(cols*rows),col=slot%cols,row=Math.floor(slot/cols);
        if(slot===0)target=out.addPage([pageWidth,pageHeight]);
        const t=visualTransform(item.width,item.height,item.rotation,item.mirror),fit=fitIntoCell(t.width,t.height,cellWidth,cellHeight);
        const x=margin+col*(cellWidth+gap)+(cellWidth-fit.width)/2;
        const y=pageHeight-margin-row*(cellHeight+gap)-(cellHeight-fit.height)/2-fit.height;
        place(target,item,t.matrix,fit.scale,x,y);
        places.push({page:pages[i],sheet:out.getPageCount()-1,scale:fit.scale,x,y,matrix:multiply([fit.scale,0,0,fit.scale,x,y],locate(item,t)),width:pageWidth,height:pageHeight});
      });
    }
    return {bytes:await out.save(),rasterPages,redacted,flattened,sheet,places};
  }finally{
    for(const src of sources.values())closePdf(src.raster);
  }
}
