import {getPDF} from './core.js';
import {pageFrame,applyMatrix,multiply} from './pdf-geometry.js';
import {addNotes,memoAnnotation} from './notes-pdf.js';
import {isRedacted} from './notes.js';
import {addForms} from './forms-pdf.js';

// The outline (目錄) and the links of the source files, put back into the finished PDF.
//
// `places` says where each source page went: {page, sheet, matrix, width, height}. `page` is the
// kept page (file, sourceIndex), `sheet` the page of the output it is on, and `matrix` takes a
// point of the source page to the sheet as a viewer shows it (points, origin bottom left);
// width × height is the size of that sheet, and `clip` [x, y, w, h] the part of it that shows the
// page (points, origin top left).

export function movePlaces(places,step){
  return places.map(p=>{
    const s=step(p),[x,y,w,h]=p.clip||[0,0,p.width,p.height],top=s.height-s.y-p.height*s.scale;
    const l=Math.max(0,s.x+x*s.scale),t=Math.max(0,top+y*s.scale),r=Math.min(s.width,s.x+(x+w)*s.scale),b=Math.min(s.height,top+(y+h)*s.scale);
    return {...p,clip:[l,t,Math.max(0,r-l),Math.max(0,b-t)],matrix:multiply([s.scale,0,0,s.scale,s.x,s.y],p.matrix),width:s.width,height:s.height,...(s.sheet===undefined?{}:{sheet:s.sheet})};
  });
}

const isPdf=file=>file?.type==='application/pdf';

// A destination of a source file as {index, kind, x, y}, or null.
async function readDest(doc,dest){
  try{
    const d=typeof dest==='string'?await doc.getDestination(dest):dest;
    if(!Array.isArray(d)||d[0]==null)return null;
    const index=typeof d[0]==='number'?d[0]:await doc.getPageIndex(d[0]),kind=d[1]?.name||'Fit',n=v=>typeof v==='number'?v:null;
    const [x,y]=kind==='XYZ'?[n(d[2]),n(d[3])]:kind==='FitH'||kind==='FitBH'?[null,n(d[2])]:kind==='FitR'?[n(d[2]),n(d[5])]:kind==='FitV'||kind==='FitBV'?[n(d[2]),null]:[null,null];
    return {index,x,y};
  }catch{return null}
}

// `notes`: also put the 標註 and what was filled in on the pages. `outline`: false leaves the outline
// out: its titles can repeat what a black box hides.
export async function addNavigation(bytes,places,{notes=false,outline=true}={}){
  const L=PDFLib,name=s=>L.PDFName.of(s);
  const pdf=await L.PDFDocument.load(bytes,{updateMetadata:false}),ctx=pdf.context,sheets=pdf.getPages(),frames=sheets.map(pageFrame);
  const files=[...new Set(places.map(p=>p.page.file).filter(isPdf))];
  // The first copy of a page is the one links and the outline lead to.
  const at=new Map();
  for(const p of places)if(isPdf(p.page.file)){const k=files.indexOf(p.page.file)+':'+p.page.sourceIndex;if(!at.has(k))at.set(k,p)}

  // A point of a source page in the coordinates of the finished page.
  const point=(p,x,y)=>{const [u,v]=applyMatrix(p.matrix,x,y),f=frames[p.sheet];return f.toPdf(u,f.height-v)};
  const fits=p=>frames[p.sheet]&&Math.abs(frames[p.sheet].width-p.width)<1.5&&Math.abs(frames[p.sheet].height-p.height)<1.5;
  const destination=async(doc,file,dest)=>{
    const d=await readDest(doc,dest),p=d&&at.get(file+':'+d.index);
    if(!p||!sheets[p.sheet])return null;
    const ref=sheets[p.sheet].ref;
    if((d.x===null&&d.y===null)||!fits(p))return ctx.obj([ref,name('Fit')]);
    const [left,,,top]=(await doc.getPage(d.index+1)).view,q=point(p,d.x??left,d.y??top);
    return ctx.obj([ref,name('XYZ'),d.x===null?null:q.x,d.y===null?null:q.y,null]);
  };

  // ---- links ----
  // Links inside a file still point at its own pages; they are taken out and made again.
  const web=sheets.map(sheet=>{
    const annots=sheet.node.Annots();let external=false;
    if(!annots)return false;
    for(let i=annots.size()-1;i>=0;i--){
      const a=annots.lookupMaybe(i,L.PDFDict);
      if(!a){annots.remove(i);continue}
      if(a.get(name('Subtype'))!==name('Link'))continue;
      if(a.has(name('Dest'))||a.lookupMaybe(name('A'),L.PDFDict)?.get(name('S'))===name('GoTo'))annots.remove(i);
      else external=true;
    }
    return external;
  });
  // 便利貼 that came along with a copied page.
  const memos=sheets.map(s=>{const a=s.node.Annots();return !!a&&a.asArray().some(r=>ctx.lookup(r)?.get?.(name('Subtype'))===name('Text'))});
  const docs=[];
  for(const f of files){try{docs.push(await getPDF(f))}catch{docs.push(null)}}
  for(const p of places){
    const k=files.indexOf(p.page.file),doc=docs[k];
    // A page with a black box is only a picture: its links and notes can say what the box hides.
    if(!doc||!fits(p)||(notes&&isRedacted(p.page)))continue;
    let list=[];
    try{list=await(await doc.getPage(p.page.sourceIndex+1)).getAnnotations()}catch{}
    for(const a of list){
      if(a.subtype==='Text'&&!memos[p.sheet]&&a.contentsObj?.str&&!a.hidden){
        const c=point(p,(a.rect[0]+a.rect[2])/2,(a.rect[1]+a.rect[3])/2),half=10,color=a.color?.length===3?'#'+[...a.color].map(x=>Math.round(x).toString(16).padStart(2,'0')).join(''):'#FDE047',b=sheets[p.sheet].getMediaBox();
        if(c.x>b.x&&c.y>b.y&&c.x<b.x+b.width&&c.y<b.y+b.height)sheets[p.sheet].node.addAnnot(memoAnnotation(ctx,[c.x-half,c.y-half,c.x+half,c.y+half],color,a.contentsObj.str));
      }
      if(a.subtype!=='Link')continue;
      const entry={};
      if(a.dest){const d=await destination(doc,k,a.dest);if(!d)continue;entry.Dest=d}
      // Web links on a page that was copied as it is are still there.
      else if(a.url&&!web[p.sheet])entry.A={Type:'Action',S:'URI',URI:L.PDFString.of(a.url.replace(/[\\()]/g,'\\$&'))};
      else continue;
      const q=point(p,a.rect[0],a.rect[1]),r=point(p,a.rect[2],a.rect[3]);
      const [x1,x2]=[q.x,r.x].sort((m,n)=>m-n),[y1,y2]=[q.y,r.y].sort((m,n)=>m-n),box=sheets[p.sheet].getMediaBox();
      // Cropped away.
      if(x2<=box.x||y2<=box.y||x1>=box.x+box.width||y1>=box.y+box.height)continue;
      sheets[p.sheet].node.addAnnot(ctx.register(ctx.obj({Type:'Annot',Subtype:'Link',Rect:[x1,y1,x2,y2],Border:[0,0,a.borderStyle?.width||0],...(a.borderStyle?.width&&a.color?{C:[...a.color].map(c=>c/255)}:{}),...entry})));
    }
  }

  // ---- outline ----
  const build=async(doc,k,items,depth=0)=>{
    const out=[];
    if(depth>30)return out;
    for(const it of items||[]){
      const kids=await build(doc,k,it.items,depth+1);
      let dest=it.dest?await destination(doc,k,it.dest):null;
      if(!dest&&!it.url){
        // The page is gone: keep the entry only for what is still below it.
        if(!kids.length)continue;
        dest=kids.find(c=>c.dest)?.dest||null;
      }
      out.push({title:it.title||'',dest,url:dest?'':it.url,kids,open:!(it.count<0),style:(it.italic?1:0)|(it.bold?2:0),color:it.color});
    }
    return out;
  };
  const trees=[];
  if(outline)for(const [k,doc] of docs.entries()){
    let tree=[];
    if(doc)try{tree=await build(doc,k,await doc.getOutline())}catch(e){console.warn(e)}
    trees.push(tree);
  }
  if(trees.some(t=>t.length)){
    let top=trees.flat();
    // Several files: one entry for each, so every file can be found.
    if(files.length>1)top=files.map((f,k)=>{
      const first=places.find(p=>p.page.file===f&&sheets[p.sheet]);
      return {title:f.name.replace(/\.pdf$/i,''),dest:first?ctx.obj([sheets[first.sheet].ref,name('Fit')]):null,kids:trees[k],open:true,style:2};
    });
    const root=ctx.nextRef(),write=(items,parent)=>{
      const refs=items.map(()=>ctx.nextRef());let shown=items.length;
      items.forEach((it,i)=>{
        const d={Title:L.PDFHexString.fromText(it.title),Parent:parent};
        if(i)d.Prev=refs[i-1];
        if(i<items.length-1)d.Next=refs[i+1];
        if(it.dest)d.Dest=it.dest;
        else if(it.url)d.A={S:'URI',URI:L.PDFString.of(it.url.replace(/[\\()]/g,'\\$&'))};
        if(it.style)d.F=it.style;
        if(it.color&&[...it.color].some(Boolean))d.C=[...it.color].map(c=>c/255);
        if(it.kids.length){const c=write(it.kids,refs[i]);d.First=c.refs[0];d.Last=c.refs[c.refs.length-1];d.Count=it.open?c.shown:-c.shown;if(it.open)shown+=c.shown}
        ctx.assign(refs[i],ctx.obj(d));
      });
      return {refs,shown};
    };
    const {refs,shown}=write(top,root);
    ctx.assign(root,ctx.obj({Type:'Outlines',First:refs[0],Last:refs[refs.length-1],Count:shown}));
    pdf.catalog.set(name('Outlines'),root);
  }
  await addForms(pdf,places,{values:notes});
  if(notes)await addNotes(pdf,places);
  removeLeftovers(pdf);
  return pdf.save();
}

// Copying a page also copies whatever it points at: a link to a page that was deleted would bring
// that page along, unseen but still in the file. Cut every tie to pages that are not part of the
// output, then drop all objects nothing leads to.
export function removeLeftovers(pdf){
  const {PDFName,PDFRef,PDFDict,PDFArray,PDFStream,PDFNull}=PDFLib,ctx=pdf.context;
  const own=new Set(pdf.getPages().map(p=>p.ref)),seen=new Set(),stack=[];
  const foreign=ref=>{if(own.has(ref))return false;const o=ctx.lookup(ref);return o instanceof PDFDict&&o.get(PDFName.of('Type'))===PDFName.of('Page')};
  const visit=v=>{
    if(v instanceof PDFRef){if(!seen.has(v)){seen.add(v);const o=ctx.lookup(v);if(o)stack.push(o)}}
    else if(v instanceof PDFDict||v instanceof PDFArray||v instanceof PDFStream)stack.push(v);
  };
  for(const v of Object.values(ctx.trailerInfo))if(v)visit(v);
  while(stack.length){
    let o=stack.pop();
    if(o instanceof PDFStream)o=o.dict;
    if(o instanceof PDFArray)for(let i=0;i<o.size();i++){const v=o.get(i);if(v instanceof PDFRef&&foreign(v))o.set(i,PDFNull);else visit(v)}
    else if(o instanceof PDFDict)for(const [key,v] of o.entries()){if(v instanceof PDFRef&&foreign(v))o.delete(key);else visit(v)}
  }
  for(const [ref] of ctx.enumerateIndirectObjects())if(!seen.has(ref))ctx.delete(ref);
}
