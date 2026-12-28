import {addPageNumbers,PAGE_NUMBER_FORMATS,PAGE_NUMBER_POSITIONS} from './pagenum.js';
import {applyWatermark,WATERMARK_DEFAULTS,WATERMARK_POSITIONS,localDate,pagePosCount} from './watermark.js';
import {buildSizedPdf,paperPlace} from './size.js';
import {cropByMargins,cropRectsFromMargins} from './crop.js';
import {movePlaces} from './navigation.js';

// 加工: optional steps that run on the pages before they are written out. Each type is added at
// most once and can be switched off without losing its settings.
export const OP_TYPES=['pagenum','watermark','size','crop','meta'];
export const OP_LABELS={pagenum:'頁碼',watermark:'浮水印／印章',size:'頁面尺寸',crop:'裁切',meta:'清除文件資訊'};
export const OP_HINTS={
  pagenum:'在頁面角落或中間加上頁碼',
  watermark:'文字、圖片或收文日期章',
  size:'統一成 A4 等紙張大小',
  crop:'裁掉頁面四周的空白或掃描黑邊',
  meta:'移除作者、標題、建立程式等資訊'
};
export const OP_DEFAULTS={
  pagenum:{pos:'bottom-center',fmt:'n',start:1,size:10,skipFirst:false,scope:'all',ids:[]},
  watermark:{...WATERMARK_DEFAULTS,scope:'all',ids:[]},
  size:{paper:'A4',orientation:'auto',mode:'contain'},
  crop:{top:10,right:10,bottom:10,left:10,ratio:'free',scope:'all',ids:[]},
  meta:{}
};
// Trim first, then put the pages on the chosen paper, then draw on the final pages.
// Clearing the document information runs last, after everything else (see pipeline.js).
export const APPLY_ORDER=['crop','size','watermark','pagenum'];

export const SCOPED=new Set(['pagenum','watermark','crop']);
export const newOp=type=>({on:true,settings:structuredCloneSafe(OP_DEFAULTS[type])});

function structuredCloneSafe(v){return v==null?v:JSON.parse(JSON.stringify(v))}

const label=(list,v)=>(list.find(x=>x[0]===v)||[,''])[1];
const PAPER_ORIENTATION={auto:'方向跟著頁面',portrait:'直向',landscape:'橫向'};

// Indices (in the whole output) a scoped op applies to; null means every page.
export function scopeIndices(type,s,ids){
  let only=null;
  if(SCOPED.has(type)&&s?.scope==='selected'){const chosen=new Set(s.ids||[]);only=ids.map((id,i)=>chosen.has(id)?i:-1).filter(i=>i>=0)}
  if(type==='pagenum'&&s?.skipFirst)only=(only??ids.map((_,i)=>i)).filter(i=>i!==0);
  return only;
}

export function scopeText(type,s,ids){
  if(!SCOPED.has(type)||s?.scope!=='selected')return '全部頁面';
  const n=scopeIndices(type,{...s,skipFirst:false},ids)?.length||0;
  return n?`選取的 ${n} 頁`:'選取的頁面已不在文件中';
}

export function opSummary(type,s,ids=[]){
  const scope=scopeText(type,s,ids);
  if(type==='pagenum')return `${label(PAGE_NUMBER_POSITIONS,s.pos)} · ${label(PAGE_NUMBER_FORMATS,s.fmt)} · 從 ${s.start} 開始${s.skipFirst?' · 第 1 頁不加':''} · ${scope}`;
  if(type==='watermark'){
    const n=pagePosCount(s),where=(s.pos==='custom'?'自訂位置':label(WATERMARK_POSITIONS,s.pos))+(n?`（另有 ${n} 頁個別位置）`:'');
    if(s.type==='image')return `圖片${s.imageName?`「${s.imageName}」`:'（尚未選擇）'} · ${where} · ${scope}`;
    if(s.type==='date')return `${s.stamp||'日期章'} ${s.date||localDate()} · ${where} · ${scope}`;
    return `「${s.text}」 · ${where} · ${scope}`;
  }
  if(type==='size')return `${s.paper} · ${PAPER_ORIENTATION[s.orientation]||''} · ${s.mode==='cover'?'填滿頁面':'保持比例'}`;
  if(type==='crop')return `上 ${s.top}、右 ${s.right}、下 ${s.bottom}、左 ${s.left} mm · ${scope}`;
  return OP_HINTS.meta;
}

// Problems that would stop the op from running; shown in the list and the editor.
export function opProblem(type,s){
  if(type==='watermark'&&s.type==='image'&&!s.imageBytes)return '還沒選擇浮水印圖片';
  if(type==='watermark'&&s.type==='text'&&!String(s.text||'').trim())return '還沒輸入浮水印文字';
  return '';
}

// Does the 加工 take something off the edges of the pages? In a PDF that part only goes out of sight. It is
// really gone once the pages are pictures (see pipeline.js).
export function cutsOff(ops){
  const {crop,size}=ops||{};
  return !!crop?.on&&['top','right','bottom','left'].some(k=>Number(crop.settings[k])>0)||!!size?.on&&size.settings.mode==='cover';
}

// Where the pages are after the op (see navigation.js); only 裁切 and 頁面尺寸 move anything.
// Used on the whole output, one page to a sheet.
export function opPlaces(type,places,s,ids){
  if(type==='size')return movePlaces(places,p=>paperPlace(p.width,p.height,s));
  if(type==='crop'){
    const only=scopeIndices('crop',s,ids);
    return movePlaces(places,p=>{const {rect}=cropRectsFromMargins([p],s,only&&!only.includes(p.sheet)?[]:null)[0];return {scale:1,x:-rect.x,y:-(p.height-rect.y-rect.h),width:rect.w,height:rect.h}});
  }
  return places;
}

// Run one op. `offset` is the index of the first page of `bytes` in the whole output, `total`
// the whole output's page count and `ids` its page ids in order.
export async function applyOp(type,bytes,s,{offset=0,total,ids=[]}={}){
  const only=scopeIndices(type,s,ids);
  if(only&&!only.some(i=>i>=offset))return bytes;
  if(type==='pagenum')return addPageNumbers(bytes,{start:Number.isFinite(Number(s.start))?Number(s.start):1,size:Number(s.size)||10,fmt:s.fmt,pos:s.pos,offset,total,only});
  if(type==='watermark')return applyWatermark(bytes,s,{offset,only,ids});
  if(type==='size')return buildSizedPdf(bytes,{paper:s.paper,mode:s.mode,orientation:s.orientation});
  if(type==='crop')return cropByMargins(bytes,s,only&&only.map(i=>i-offset).filter(i=>i>=0));
  return bytes;
}
