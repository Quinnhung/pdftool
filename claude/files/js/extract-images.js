import {$,toast,bindDrop,download,setDropFileState,setToolBusy} from './core.js';

export function ascii85(bytes){
  const out=[];let group=[];
  const text=new TextDecoder('latin1').decode(bytes).replace(/^<~/,'').replace(/~>[\s\S]*$/,'');
  const flush=n=>{let v=0;for(let i=0;i<5;i++)v=v*85+((group[i]??84)-33);for(let i=0;i<n-1;i++)out.push((v>>>(24-8*i))&255);group=[]};
  for(const ch of text){const c=ch.charCodeAt(0);if(c<=32)continue;if(ch==='z'&&!group.length){out.push(0,0,0,0);continue}if(c<33||c>117)return null;group.push(c);if(group.length===5)flush(5)}
  if(group.length)flush(group.length);
  return new Uint8Array(out);
}
function asciiHex(bytes){
  const hex=new TextDecoder('latin1').decode(bytes).replace(/>[\s\S]*$/,'').replace(/[^0-9a-fA-F]/g,''),even=hex.length%2?hex+'0':hex,out=new Uint8Array(even.length/2);
  for(let i=0;i<out.length;i++)out[i]=parseInt(even.substr(i*2,2),16);
  return out;
}

// Original JPEG bytes for a DCTDecode image object, when pdf-lib can read the file.
function originalJpeg(lib,ref){
  if(!lib||!ref)return null;
  const m=/^(\d+)R(\d*)$/.exec(ref);if(!m)return null;
  const {PDFRef,PDFName,PDFArray,PDFRawStream}=window.PDFLib;
  const obj=lib.context.lookup(PDFRef.of(Number(m[1]),Number(m[2]||0)));
  if(!(obj instanceof PDFRawStream))return null;
  const f=obj.dict.get(PDFName.of('Filter')),filters=(f instanceof PDFArray?f.asArray():[f]).map(x=>x?.asString?.());
  if(filters.at(-1)!=='/DCTDecode')return null;
  const cs=obj.dict.get(PDFName.of('ColorSpace'));
  if(cs?.asString?.()==='/DeviceCMYK')return null; // CMYK JPEGs from PDFs often show inverted elsewhere
  // Text wrappers some generators put around the JPEG (e.g. ReportLab's ASCII85).
  let data=obj.contents;
  for(const name of filters.slice(0,-1)){if(name==='/ASCII85Decode')data=ascii85(data);else if(name==='/ASCIIHexDecode')data=asciiHex(data);else return null}
  return data?.[0]===0xff&&data[1]===0xd8?data:null;
}

// pdf.js image object → RGBA canvas (bitmap when the browser supports it, raw pixels otherwise).
export function toCanvas(obj){
  const c=document.createElement('canvas');
  // pdf.js 6 hands over an ImageBitmap, or a VideoFrame for JPEGs decoded with WebCodecs.
  const bmp=obj?.bitmap;
  if(bmp){c.width=bmp.displayWidth||bmp.width||obj.width;c.height=bmp.displayHeight||bmp.height||obj.height;c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);return c}
  const {width:w,height:h,data,kind}=obj||{};
  if(!data||!w||!h)return null;
  const K=window.pdfjsLib.ImageKind,src=data,rgba=new Uint8ClampedArray(w*h*4);
  if(kind===K.RGBA_32BPP)rgba.set(src.subarray(0,rgba.length));
  else if(kind===K.RGB_24BPP)for(let i=0,j=0;i<rgba.length;i+=4,j+=3){rgba[i]=src[j];rgba[i+1]=src[j+1];rgba[i+2]=src[j+2];rgba[i+3]=255}
  else if(kind===K.GRAYSCALE_1BPP){const row=Math.ceil(w/8);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const v=(src[y*row+(x>>3)]>>(7-(x&7)))&1?255:0,i=(y*w+x)*4;rgba[i]=rgba[i+1]=rgba[i+2]=v;rgba[i+3]=255}}
  else return null;
  c.width=w;c.height=h;c.getContext('2d').putImageData(new ImageData(rgba,w,h),0,0);return c;
}

const getObj=(page,key)=>new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('image timeout')),5000);(String(key).startsWith('g_')?page.commonObjs:page.objs).get(key,o=>{clearTimeout(t);resolve(o)})});

// Every distinct image drawn in the document (an image reused on many pages is saved once).
export async function collectImages(bytes,pdf){
  let lib=null;try{lib=await window.PDFLib.PDFDocument.load(bytes,{updateMetadata:false})}catch{}
  const OPS=window.pdfjsLib.OPS,seen=new Set(),files=[];
  for(let i=1;i<=pdf.numPages;i++){
    const page=await pdf.getPage(i),ops=await page.getOperatorList();let n=0;
    for(let j=0;j<ops.fnArray.length;j++){
      if(ops.fnArray[j]!==OPS.paintImageXObject&&ops.fnArray[j]!==OPS.paintImageXObjectRepeat)continue;
      const key=ops.argsArray[j]?.[0];if(typeof key!=='string')continue;
      try{
        const obj=await getObj(page,key),id=obj?.ref||key;
        if(seen.has(id))continue;seen.add(id);
        const base=`page-${String(i).padStart(3,'0')}-image-${String(++n).padStart(2,'0')}`;
        const jpeg=originalJpeg(lib,obj?.ref);
        if(jpeg){files.push({name:base+'.jpg',data:jpeg});continue}
        const c=toCanvas(obj),blob=c&&await new Promise(r=>c.toBlob(r,'image/png'));
        if(blob)files.push({name:base+'.png',data:blob});else n--;
      }catch(e){console.warn('skip image',e)}
    }
  }
  return files;
}

export function renderExtractImages(ctx){
 $('#panel').innerHTML=`<h2 class="text-xl font-bold">PDF 圖片擷取</h2><p class="mt-1 text-sm text-slate-500">擷取 PDF 頁面中的圖片；JPEG 圖片保留原始檔案，其他格式存成 PNG。重複使用的圖片只存一次。</p><div id="exDrop" class="drop mt-5 cursor-pointer rounded-2xl p-8 text-center"></div><button id="exGo" class="tool-primary mt-5 rounded-lg bg-blue-600 px-5 py-2.5 text-white">擷取圖片</button>`;
 let file=null;
 const go=$('#exGo');
 bindDrop('exDrop',f=>{file=f[0];if(file)setDropFileState('exDrop',file,'application/pdf')},'application/pdf',false);
 go.onclick=async()=>{if(!file)return toast('請先選擇 PDF');setToolBusy(go,true);try{const files=await collectImages(new Uint8Array(await file.arrayBuffer()),await ctx.getPDF(file));if(!files.length){toast('未找到可直接擷取的內嵌圖片；可使用「轉圖片」輸出每頁影像');return}const zip=new JSZip();files.forEach(f=>zip.file(f.name,f.data));download(await zip.generateAsync({type:'blob'}),file.name.replace(/\.pdf$/i,'')+'_images.zip');toast(`已擷取 ${files.length} 張圖片`)}catch(e){toast('擷取失敗：'+(e?.message||'未知錯誤'))}finally{setToolBusy(go,false)}};
}
