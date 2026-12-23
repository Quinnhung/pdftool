// Photos (JPG / PNG pages): upright the way viewers show them, a sensible page size, and no
// hidden details (shooting location, camera, date) unless the user keeps them.
// PDF viewers ignore the EXIF orientation that phones use, so a turned photo is redrawn upright.

export const PHOTO_PAGES=[['fit','跟照片同比例'],['a4','A4 紙（照片完整放入）']];
export const PHOTO_SIZES=[['orig','原始畫質'],['large','清晰（長邊 2400 像素）'],['small','較小（長邊 1600 像素）']];
const LONG_EDGE={orig:0,large:2400,small:1600};
export const PHOTO_PAGE_LONG=841.89; // 跟照片同比例: the long edge of the page is at most A4's
export const PHOTO_MARGIN=18;        // A4 紙: white margin around the photo, in points

export const photoOptions=o=>({page:o?.photoPage==='a4'?'a4':'fit',size:LONG_EDGE[o?.photoSize]!==undefined?o.photoSize:'orig',strip:o?.photoStrip!==false});

const u16=(b,i,le)=>le?b[i]|(b[i+1]<<8):(b[i]<<8)|b[i+1];
const u32=(b,i,le)=>le?(b[i]|(b[i+1]<<8)|(b[i+2]<<16)|(b[i+3]<<24))>>>0:((b[i]<<24)|(b[i+1]<<16)|(b[i+2]<<8)|b[i+3])>>>0;
const ascii=(b,i,n)=>String.fromCharCode(...b.subarray(i,i+n));
const isJpeg=b=>b.length>3&&b[0]===0xff&&b[1]===0xd8;
const isPng=b=>b.length>24&&b[0]===0x89&&ascii(b,1,3)==='PNG';

// JPEG segments before the image data: [{marker, start, end}] (end exclusive), and where the scan starts.
function jpegSegments(b){
  const out=[];let i=2;
  while(i+3<b.length){
    if(b[i]!==0xff){i++;continue}
    const m=b[i+1];
    if(m===0xff){i++;continue}
    if(m===0xd8||m===0x01||(m>=0xd0&&m<=0xd7)){i+=2;continue}
    if(m===0xda||m===0xd9)return {segments:out,scan:i};
    const len=u16(b,i+2,false);
    if(len<2||i+2+len>b.length)break;
    out.push({marker:m,start:i,end:i+2+len});
    i+=2+len;
  }
  return {segments:out,scan:-1};
}

// EXIF orientation (1–8) of a JPEG; 1 when there is none.
export function jpegOrientation(bytes){
  const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);
  if(!isJpeg(b))return 1;
  for(const s of jpegSegments(b).segments){
    if(s.marker!==0xe1||ascii(b,s.start+4,4)!=='Exif')continue;
    const t=s.start+10,le=ascii(b,t,2)==='II';
    if(!le&&ascii(b,t,2)!=='MM')return 1;
    const ifd=t+u32(b,t+4,le),n=ifd+2<=s.end?u16(b,ifd,le):0;
    for(let k=0;k<n;k++){
      const e=ifd+2+k*12;
      if(e+12>s.end)break;
      if(u16(b,e,le)===0x0112){const v=u16(b,e+8,le);return v>=1&&v<=8?v:1}
    }
    return 1;
  }
  return 1;
}

// Pixel size as stored (before any EXIF turn).
export function photoSize(bytes){
  const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);
  if(isPng(b))return {width:u32(b,16,false),height:u32(b,20,false)};
  if(isJpeg(b)){
    for(const s of jpegSegments(b).segments){
      const m=s.marker;
      if(m>=0xc0&&m<=0xcf&&m!==0xc4&&m!==0xc8&&m!==0xcc)return {width:u16(b,s.start+7,false),height:u16(b,s.start+5,false)};
    }
  }
  return null;
}

// Drop EXIF / XMP (location, camera, date), IPTC, comments and other camera segments from a
// JPEG without touching the image data. Kept: JFIF, the colour profile, and Adobe's colour flag.
// Anything after the end of the picture goes too: phones append extra pictures there (HDR gain
// maps, depth maps) and some append their own data with more details.
export function stripJpegMetadata(bytes){
  const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);
  if(!isJpeg(b))return b;
  const {segments,scan}=jpegSegments(b);
  if(scan<0)return b;
  // Inside the compressed data every 0xFF is followed by 0x00 or a restart marker, so the first
  // FF D9 after the scan starts is where the picture ends.
  let end=b.length;
  for(let i=scan+2;i+1<b.length;i++)if(b[i]===0xff&&b[i+1]===0xd9){end=i+2;break}
  const keep=s=>{
    const m=s.marker;
    if(m===0xfe)return false;                       // comment
    if(m<0xe0||m>0xef)return true;                  // tables, frame headers
    if(m===0xe0)return true;                        // JFIF
    if(m===0xe2)return ascii(b,s.start+4,12)==='ICC_PROFILE\0';
    if(m===0xee)return ascii(b,s.start+4,5)==='Adobe';
    return false;                                   // APP1 EXIF/XMP, APP13 IPTC, maker segments…
  };
  const parts=[b.subarray(0,2),...segments.filter(keep).map(s=>b.subarray(s.start,s.end)),b.subarray(scan,end)];
  const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));
  let o=0;for(const p of parts){out.set(p,o);o+=p.length}
  return out;
}

// Same for PNG: text chunks, EXIF and the modification time go; pixels and colour info stay.
export function stripPngMetadata(bytes){
  const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);
  if(!isPng(b))return b;
  const drop=new Set(['tEXt','zTXt','iTXt','eXIf','tIME']),parts=[b.subarray(0,8)];
  let i=8;
  while(i+12<=b.length){
    const len=u32(b,i,false),type=ascii(b,i+4,4),end=i+12+len;
    if(end>b.length)return b;
    if(!drop.has(type))parts.push(b.subarray(i,end));
    i=end;
    if(type==='IEND')break;
  }
  const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));
  let o=0;for(const p of parts){out.set(p,o);o+=p.length}
  return out;
}

// Page size in points for a photo of w × h pixels (shown upright).
export function photoPageSize(w,h){
  const s=Math.min(1,PHOTO_PAGE_LONG/Math.max(w,h,1));
  return {width:w*s,height:h*s};
}

async function redraw(file,png,limit){
  const bmp=await createImageBitmap(file,{imageOrientation:'from-image'});
  try{
    const s=limit?Math.min(1,limit/Math.max(bmp.width,bmp.height)):1,c=document.createElement('canvas');
    c.width=Math.max(1,Math.round(bmp.width*s));c.height=Math.max(1,Math.round(bmp.height*s));
    const g=c.getContext('2d');
    if(!png){g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height)}
    g.drawImage(bmp,0,0,c.width,c.height);
    const blob=await new Promise((resolve,reject)=>c.toBlob(x=>x?resolve(x):reject(new Error('無法處理這張照片')),png?'image/png':'image/jpeg',limit?0.85:0.92));
    const bytes=new Uint8Array(await blob.arrayBuffer());
    c.width=c.height=0;
    return {bytes,width:Math.round(bmp.width*s),height:Math.round(bmp.height*s)};
  }finally{bmp.close?.()}
}

// Redrawn photos are kept for the next thumbnail or download (redrawing a phone photo takes a
// moment); the oldest go first once they take more than about 96 MB.
const fileIds=new WeakMap(),redrawn=new Map(),REDRAWN_LIMIT=96*1024*1024;
let nextFileId=0,redrawnBytes=0;
const fileId=f=>{if(!fileIds.has(f))fileIds.set(f,++nextFileId);return fileIds.get(f)};
function keep(key,value){
  redrawn.set(key,value);redrawnBytes+=value.bytes.length;
  while(redrawnBytes>REDRAWN_LIMIT&&redrawn.size>1){const [k,v]=redrawn.entries().next().value;redrawn.delete(k);redrawnBytes-=v.bytes.length}
}

// The photo as it goes into the PDF: {bytes, png, width, height (pixels, upright), redrawn}.
// Kept as is when nothing needs to change; redrawn when it must be turned upright or made smaller
// (redrawing also leaves every hidden detail behind).
export async function preparePhoto(file,options={}){
  const o=photoOptions({photoSize:options.size,photoStrip:options.strip}),key=`${fileId(file)}|${o.size}`;
  const hit=redrawn.get(key);
  if(hit){redrawn.delete(key);redrawn.set(key,hit);return hit}
  const original=new Uint8Array(await file.arrayBuffer()),png=file.type==='image/png'||isPng(original);
  const turn=png?1:jpegOrientation(original),stored=photoSize(original),limit=LONG_EDGE[o.size];
  const tooBig=limit&&stored&&Math.max(stored.width,stored.height)>limit;
  if(turn!==1||tooBig||!stored){
    const r=await redraw(file,png,limit),result={bytes:r.bytes,png,width:r.width,height:r.height,redrawn:true};
    keep(key,result);
    return result;
  }
  return {bytes:o.strip?(png?stripPngMetadata(original):stripJpegMetadata(original)):original,png,width:stored.width,height:stored.height,redrawn:false};
}
