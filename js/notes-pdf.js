import {applyMatrix,multiply,pageFrame} from './pdf-geometry.js';
import {LINE,MEMO,MEMO_INK,arrowHead,baseline,drawText,isMark,isRedacted,layoutText,loadPicture,measureText,noteBox,noteMatrix,strike,viewOfPlace} from './notes.js';

// 標註 in the finished PDF. Marks, lines and boxes are real PDF annotations, so other PDF programs
// can change or remove them. Text and signatures become part of the page.

export const rgb=hex=>[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)/255*1000)/1000);
const n3=v=>{const s=(Math.round(v*1000)/1000).toString();return s==='-0'?'0':s};
export const nums=(...v)=>v.map(n3).join(' ');

export const hasNotes=pages=>pages.some(p=>p.notes?.length);

// Typed text as a picture: {image, box}. PDF needs a font for text and Chinese fonts are many
// megabytes; the picture looks the same everywhere. See hiddenText.
export function textPicture(pdf,n){
  const box=noteBox(n),pad=n.size*.25,W=box[2]+2*pad,H=box[3]+2*pad;
  // 432 dpi, less for very large text.
  const scale=Math.min(6,Math.sqrt(12_000_000/(W*H))),c=document.createElement('canvas');
  c.width=Math.ceil(W*scale);c.height=Math.ceil(H*scale);
  const g=c.getContext('2d');
  g.scale(scale,scale);g.translate(pad-box[0],pad-box[1]);drawText(g,n);
  const d=g.getImageData(0,0,c.width,c.height).data,mask=new Uint8Array(c.width*c.height),size=[c.width/scale,c.height/scale];
  for(let i=0;i<mask.length;i++)mask[i]=d[i*4+3];
  // One colour everywhere; only the mask has the shape of the letters.
  const image=pictureObject(pdf,c.width,c.height,new Uint8Array(Math.ceil(c.width/8)*c.height),mask,{ColorSpace:['Indexed','DeviceRGB',0,PDFLib.PDFHexString.of(n.color.slice(1))],BitsPerComponent:1});
  c.width=c.height=0;
  return {image,box:[box[0]-pad,box[1]-pad,...size]};
}
async function signPicture(pdf,n){
  const img=await loadPicture(n.src),c=document.createElement('canvas');
  c.width=img.naturalWidth;c.height=img.naturalHeight;
  const g=c.getContext('2d');g.drawImage(img,0,0);
  const d=g.getImageData(0,0,c.width,c.height).data,count=c.width*c.height,mask=new Uint8Array(count),color=new Uint8Array(count*3),sum=[0,0,0,0];
  for(let i=0;i<count;i++){const a=mask[i]=d[i*4+3];for(let k=0;k<3;k++){color[i*3+k]=d[i*4+k];sum[k]+=d[i*4+k]*a}sum[3]+=a}
  // Clear parts take the colour of the ink, or a small picture would get dark edges.
  const ink=[0,1,2].map(k=>Math.round(sum[k]/(sum[3]||1)));
  for(let i=0;i<count;i++)if(mask[i]<8)for(let k=0;k<3;k++)color[i*3+k]=ink[k];
  const image=pictureObject(pdf,c.width,c.height,color,mask,{ColorSpace:'DeviceRGB',BitsPerComponent:8});
  c.width=c.height=0;
  return {image,box:n.rect};
}
function pictureObject(pdf,Width,Height,data,mask,extra){
  const ctx=pdf.context,base={Type:'XObject',Subtype:'Image',Width,Height};
  const SMask=ctx.register(ctx.flateStream(mask,{...base,ColorSpace:'DeviceGray',BitsPerComponent:8}));
  return ctx.register(ctx.flateStream(data,{...base,...extra,SMask}));
}

// A font without shapes: the letters over a text picture cannot be seen, but can be searched and
// copied. Up to 255 different letters to a font.
export function hiddenFonts(pdf){
  const L=PDFLib,ctx=pdf.context,fonts=[],codes=new Map();
  const code=(ch,bold)=>{
    const key=(bold?'b':'')+ch;
    if(!codes.has(key)){
      let f=fonts[fonts.length-1];
      if(!f||f.chars.length>=255)fonts.push(f={ref:ctx.nextRef(),name:`QuNoteText${fonts.length+1}`,chars:[],widths:[]});
      f.chars.push(ch);f.widths.push(Math.round(measureText(ch,bold)*1000));codes.set(key,{font:f,byte:f.chars.length});
    }
    return codes.get(key);
  };
  const hex=(v,w)=>v.toString(16).padStart(w,'0').toUpperCase();
  const finish=()=>{
    if(!fonts.length)return;
    const glyphs=new Map(),glyph=w=>{if(!glyphs.has(w))glyphs.set(w,ctx.register(ctx.stream(`${w} 0 d0`)));return glyphs.get(w)};
    for(const f of fonts){
      const utf16=ch=>[...Array(ch.length).keys()].map(i=>hex(ch.charCodeAt(i),4)).join(''),rows=[];
      for(let i=0;i<f.chars.length;i+=100){
        const part=f.chars.slice(i,i+100);
        rows.push(`${part.length} beginbfchar`,...part.map((ch,k)=>`<${hex(i+k+1,2)}> <${utf16(ch)}>`),'endbfchar');
      }
      const map=ctx.register(ctx.stream(['/CIDInit /ProcSet findresource begin','12 dict begin','begincmap','/CMapName /QuNote def','/CMapType 2 def','1 begincodespacerange','<00> <FF>','endcodespacerange',...rows,'endcmap','CMapName currentdict /CMap defineresource pop','end','end'].join('\n')));
      const names=f.chars.map((_,i)=>`g${i+1}`);
      ctx.assign(f.ref,ctx.obj({Type:'Font',Subtype:'Type3',FontBBox:[0,-200,1000,900],FontMatrix:[.001,0,0,.001,0,0],
        CharProcs:Object.fromEntries(names.map((k,i)=>[k,glyph(f.widths[i])])),Encoding:{Type:'Encoding',Differences:[1,...names.map(k=>L.PDFName.of(k))]},
        FirstChar:1,LastChar:names.length,Widths:f.widths,Resources:{},ToUnicode:map}));
    }
  };
  return {code,finish,hex};
}
export function hiddenText(n,D,fonts,use){
  const out=['BT 3 Tr'];
  layoutText(n).lines.forEach((line,i)=>{
    if(!line.trim())return;
    const y=n.y+(i*LINE+baseline())*n.size;let x=n.x,run=null;
    const write=()=>{if(run)out.push(`/${use(run.font)} ${n3(n.size)} Tf ${nums(...multiply(D,[1,0,0,-1,run.x,y]))} Tm <${run.hex}> Tj`)};
    for(const ch of line){
      const c=fonts.code(ch,n.bold);
      if(run?.font!==c.font){write();run={font:c.font,x,hex:''}}
      run.hex+=fonts.hex(c.byte,2);x+=c.font.widths[c.byte-1]/1000*n.size;
    }
    write();
  });
  out.push('ET');
  return out.length>2?out.join('\n'):'';
}

// A page listed twice shares its parts with its copy: give this one its own before adding to it.
function ownParts(node){
  const L=PDFLib,name=s=>L.PDFName.of(s),own=(dict,key,kind)=>{const o=dict.lookup(name(key));if(!(o instanceof kind))return null;const c=o.clone(node.context);dict.set(name(key),c);return c};
  node.normalize();
  own(node,'Contents',L.PDFArray);own(node,'Annots',L.PDFArray);
  const inherited=node.Resources();
  if(inherited)node.set(name('Resources'),inherited);
  const r=own(node,'Resources',L.PDFDict);
  if(r){own(r,'Font',L.PDFDict);own(r,'XObject',L.PDFDict)}
}

// Where a place of the pipeline is on its finished page: `view` takes the source page to the page
// as shown (points, y down), `matrix` that to the page's own coordinates.
export function sheetMatrix(sheet,p){
  const f=pageFrame(sheet),o=f.toPdf(0,0),ux=f.toPdf(1,0),uy=f.toPdf(0,1);
  return {view:viewOfPlace(p),matrix:multiply([ux.x-o.x,ux.y-o.y,uy.x-o.x,uy.y-o.y,o.x,o.y],[f.width/p.width,0,0,f.height/p.height,0,0])};
}

// Add the notes of all pages to an open PDF. `places` says where each page went (navigation.js).
export async function addNotes(pdf,places){
  const L=PDFLib,ctx=pdf.context,name=s=>L.PDFName.of(s),sheets=pdf.getPages(),pictures=new Map(),fonts=hiddenFonts(pdf);
  const embed=(key,make)=>{if(!pictures.has(key))pictures.set(key,make());return pictures.get(key)};
  for(const p of places){
    const sheet=sheets[p.sheet],notes=p.page.notes;
    // Drawn into the picture already (遮蔽).
    if(!sheet||!notes?.length||isRedacted(p.page))continue;
    ownParts(sheet.node);
    const {matrix:toPage,view}=sheetMatrix(sheet,p),clip=p.clip||[0,0,p.width,p.height],content=[];
    for(const n of notes){
      if(n.type==='field')continue; // forms-pdf.js
      const seen=noteMatrix(n,view),D=multiply(toPage,seen),at=(x,y)=>applyMatrix(D,x,y),k=Math.sqrt(Math.abs(D[0]*D[3]-D[1]*D[2]));
      const grow=n.type==='box'||n.type==='line'||n.type==='arrow'?n.width*(n.type==='arrow'?4:1):0,[bx,by,bw,bh]=noteBox(n),big=[bx-grow,by-grow,bw+2*grow,bh+2*grow];
      const bounds=(M,[x,y,w,h])=>{const q=[[x,y],[x+w,y],[x,y+h],[x+w,y+h]].map(c=>applyMatrix(M,...c)),xs=q.map(c=>c[0]),ys=q.map(c=>c[1]);return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]};
      const s=bounds(seen,big),visible=[Math.max(s[0],clip[0]),Math.max(s[1],clip[1]),Math.min(s[2],clip[0]+clip[2]),Math.min(s[3],clip[1]+clip[3])];
      // Cropped away.
      if(visible[2]-visible[0]<.5||visible[3]-visible[1]<.5)continue;
      const whole=visible.every((x,i)=>Math.abs(x-s[i])<.01),rect=bounds(toPage,[visible[0],visible[1],visible[2]-visible[0],visible[3]-visible[1]]);

      if(n.type==='text'||n.type==='sign'){
        // The same signature on several pages is kept once.
        const {image}=n.type==='sign'?await embed(n.src,()=>signPicture(pdf,n)):await embed(n,()=>textPicture(pdf,n)),box=n.type==='sign'?n.rect:(await embed(n)).box;
        const key=sheet.node.newXObject('QuNote',image);
        const text=n.type==='text'?hiddenText(n,D,fonts,font=>{sheet.node.setFontDictionary(name(font.name),font.ref);return font.name}):'';
        content.push(['q',whole?'':`${nums(rect[0],rect[1],rect[2]-rect[0],rect[3]-rect[1])} re W n`,'q',`${nums(...multiply(D,[box[2],0,0,-box[3],box[0],box[1]+box[3]]))} cm ${key} Do`,'Q',text,'Q'].filter(Boolean).join('\n'));
        continue;
      }

      if(n.type==='memo'){sheet.node.addAnnot(memoAnnotation(ctx,rect,n.color,n.text));continue}
      const color=rgb(n.color),draw=[],path=(...pts)=>pts.map(([x,y],i)=>`${nums(...at(x,y))} ${i?'l':'m'}`).join(' ');
      const entry={Type:'Annot',Rect:rect,F:4,C:color,CA:1};
      if(isMark(n)){
        entry.Subtype={hl:'Highlight',ul:'Underline',st:'StrikeOut'}[n.type];
        // Corner order as other PDF programs write it: top left, top right, bottom left, bottom right.
        entry.QuadPoints=n.rects.flatMap(([x,y,w,h])=>[...at(x,y),...at(x+w,y),...at(x,y+h),...at(x+w,y+h)]);
        if(n.type==='hl')draw.push('/M gs',`${nums(...color)} rg`,...n.rects.map(([x,y,w,h])=>`${path([x,y],[x+w,y],[x+w,y+h],[x,y+h])} h f`));
        else for(const r of n.rects){const l=strike(n.type,r);draw.push(`${nums(...color)} RG ${n3(l.width*k)} w`,`${path([r[0],l.y],[r[0]+r[2],l.y])} S`)}
      }else{
        const width=n.width*k;
        entry.BS={W:width,S:'S'};
        draw.push(`${nums(...color)} RG ${n3(width)} w 1 J 1 j`);
        if(n.type==='box'){
          const [x,y,w,h]=n.rect,pad=grow*k;
          entry.Subtype='Square';
          if(whole)entry.RD=[pad,pad,pad,pad].map(v=>Math.max(0,v-width/2));
          draw.push(`${path([x,y],[x+w,y],[x+w,y+h],[x,y+h])} s`);
        }else{
          entry.Subtype='Line';entry.L=[...at(...n.a),...at(...n.b)];entry.LE=['None',n.type==='arrow'?'OpenArrow':'None'];
          draw.push(`${path(n.a,n.b)} S`);
          if(n.type==='arrow'){const [a,b]=arrowHead(n.a,n.b,n.width);draw.push(`${path(a,n.b,b)} S`)}
        }
      }
      const look=ctx.register(ctx.stream(draw.join('\n'),{Type:'XObject',Subtype:'Form',BBox:rect,Resources:n.type==='hl'?{ExtGState:{M:{Type:'ExtGState',BM:'Multiply'}}}:{}}));
      sheet.node.addAnnot(ctx.register(ctx.obj({...entry,AP:{N:look}})));
    }
    if(content.length)sheet.node.addContentStream(ctx.register(ctx.stream(content.join('\n'))));
  }
  fonts.finish();
}

// A 便利貼 as other programs know it. The icon stands upright on the page's own sides.
export function memoAnnotation(ctx,rect,color,text){
  const [x,y,r,t]=rect,w=r-x,h=t-y,path=pts=>pts.map(([a,b],i)=>`${nums(x+a*w,t-b*h)} ${i?'l':'m'}`).join(' '),fill=nums(...rgb(color));
  const look=ctx.register(ctx.stream([`${fill} rg ${nums(...rgb(MEMO_INK))} RG ${nums(w*.05)} w`,`${path(MEMO.sheet)} b`,...[MEMO.fold,...MEMO.lines].map(l=>`${path(l)} S`)].join('\n'),{Type:'XObject',Subtype:'Form',BBox:rect,Resources:{}}));
  return ctx.register(ctx.obj({Type:'Annot',Subtype:'Text',Rect:rect,F:4,C:rgb(color),Name:'Note',Contents:PDFLib.PDFHexString.fromText(text),AP:{N:look}}));
}

// Copying a page into another page leaves its annotations behind. Draw what they show into the
// page first, so marks made in any PDF program (and filled-in fields) stay visible.
const flattened=new WeakSet();
export function flattenAnnotations(page){
  const L=PDFLib,{PDFName,PDFDict,PDFArray,PDFNumber,PDFStream,PDFRef}=L,name=s=>PDFName.of(s),node=page.node,ctx=node.context;
  if(flattened.has(node))return;
  flattened.add(node);
  // pdf-lib refuses to embed an empty page.
  if(!node.Contents())node.addContentStream(ctx.register(ctx.stream('')));
  const annots=node.Annots(),out=[];
  if(!annots)return;
  const numbers=(d,key)=>{const a=d.lookup(name(key));return a instanceof PDFArray?Array.from({length:a.size()},(_,i)=>{const x=a.lookup(i);return x instanceof PDFNumber?x.asNumber():0}):null};
  for(let i=0;i<annots.size();i++){
    const a=annots.lookup(i);
    if(!(a instanceof PDFDict))continue;
    const type=a.get(name('Subtype')),flags=a.lookup(name('F')),f=flags instanceof PDFNumber?flags.asNumber():0;
    // Links are made again later; hidden ones stay hidden.
    // So are 便利貼, or their text would be lost.
    if(type===name('Link')||type===name('Popup')||type===name('Text')||f&2||f&32)continue;
    const ap=a.lookup(name('AP')),rect=numbers(a,'Rect');
    if(!(ap instanceof PDFDict)||rect?.length!==4)continue;
    let ref=ap.get(name('N')),look=ctx.lookup(ref);
    if(look instanceof PDFDict){const state=a.lookup(name('AS'));if(!(state instanceof PDFName))continue;ref=look.get(state);look=ctx.lookup(ref)}
    if(!(look instanceof PDFStream)||!(ref instanceof PDFRef))continue;
    const box=numbers(look.dict,'BBox'),m=numbers(look.dict,'Matrix');
    if(box?.length!==4)continue;
    const q=[[box[0],box[1]],[box[2],box[1]],[box[0],box[3]],[box[2],box[3]]].map(c=>applyMatrix(m?.length===6?m:[1,0,0,1,0,0],...c)),xs=q.map(c=>c[0]),ys=q.map(c=>c[1]);
    const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y,rx=Math.min(rect[0],rect[2]),ry=Math.min(rect[1],rect[3]);
    if(!w||!h)continue;
    const sx=Math.abs(rect[2]-rect[0])/w,sy=Math.abs(rect[3]-rect[1])/h;
    look.dict.set(name('Subtype'),name('Form'));
    if(!out.length)ownParts(node);
    out.push(`q ${nums(sx,0,0,sy,rx-x*sx,ry-y*sy)} cm ${node.newXObject('QuAnnot',ref)} Do Q`);
  }
  if(out.length)node.addContentStream(ctx.register(ctx.stream(out.join('\n'))));
}
