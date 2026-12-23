import {pageFrame,placeOnPage} from './pdf-geometry.js';

// Local calendar date (toISOString() is UTC: before 08:00 in Taiwan it gives yesterday).
export const localDate=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};

export const STAMP_SHAPES=[
  ['rect','矩形'],['round','圓角矩形'],
  ['d1','對角圓角：左上／右下'],['d2','對角圓角：右上／左下'],
  ['oval','橢圓'],['capsule','扁橢圓'],['hex','六角形'],['dashed','虛線框'],['tag','標籤形']
];

export const WATERMARK_POSITIONS=[
  ['top-left','左上'],['top-center','上方'],['top-right','右上'],
  ['middle-left','左側'],['center','中央'],['middle-right','右側'],
  ['bottom-left','左下'],['bottom-center','下方'],['bottom-right','右下']
];

export const WATERMARK_DEFAULTS={
  type:'text',text:'CONFIDENTIAL',textColor:'#334155',size:48,opacity:0.22,rotate:-45,pos:'center',
  imageWidth:40,imageBytes:null,imageType:'',imageName:'',imageRatio:1,
  stamp:'收件章',date:'',after:'',shape:'round',stampTextColor:'#b91c1c',stampBorderColor:'#b91c1c',border:2,g1:8,g2:8,
  // pos 'custom': centre at (cx, cy) as fractions of the page as shown. pagePos: per-page centres
  // by page id, set by dragging one page in the preview; other pages keep the shared position.
  cx:0.5,cy:0.5,pagePos:{}
};

const FONT='"Noto Sans TC","Microsoft JhengHei","PingFang TC","Heiti TC",sans-serif';
const SCALE=2; // canvas pixels per PDF point

function drawShape(g,cx,cy,w,h,s){
  const l=cx-w/2,t=cy-h/2,r=Math.min(w,h)*.18;
  g.beginPath();
  if(s==='rect'||s==='dashed')g.rect(l,t,w,h);
  else if(s==='round')g.roundRect(l,t,w,h,r);
  else if(s==='capsule')g.roundRect(l,t,w,h,Math.min(w,h)/2);
  else if(s==='d1'){
    g.moveTo(l+r,t);g.lineTo(l+w,t);g.lineTo(l+w,t+h-r);g.quadraticCurveTo(l+w,t+h,l+w-r,t+h);
    g.lineTo(l,t+h);g.lineTo(l,t+r);g.quadraticCurveTo(l,t,l+r,t);g.closePath();
  }else if(s==='d2'){
    g.moveTo(l,t);g.lineTo(l+w-r,t);g.quadraticCurveTo(l+w,t,l+w,t+r);g.lineTo(l+w,t+h);
    g.lineTo(l+r,t+h);g.quadraticCurveTo(l,t+h,l,t+h-r);g.lineTo(l,t);g.closePath();
  }else if(s==='oval')g.ellipse(cx,cy,w/2,h/2,0,0,Math.PI*2);
  else if(s==='hex'){
    g.moveTo(l+w*.2,t);g.lineTo(l+w*.8,t);g.lineTo(l+w,cy);g.lineTo(l+w*.8,t+h);g.lineTo(l+w*.2,t+h);g.lineTo(l,cy);g.closePath();
  }else if(s==='tag'){
    g.moveTo(l+r,t);g.lineTo(l+w,t);g.lineTo(l+w,t+h);g.lineTo(l+r,t+h);g.lineTo(l,cy);g.closePath();
  }else g.rect(l,t,w,h);
}

// Text watermark drawn on a canvas, so any font the system has (Chinese included) works.
export function makeText(s){
  const c=document.createElement('canvas'),g=c.getContext('2d'),f=Math.max(6,Number(s.size)||48)*SCALE,text=String(s.text||' ');
  g.font=`700 ${f}px ${FONT}`;
  const pad=4*SCALE,w=Math.ceil(g.measureText(text).width)+pad*2;
  c.width=Math.max(1,w);c.height=Math.max(1,Math.ceil(f*1.35));
  g.font=`700 ${f}px ${FONT}`;g.fillStyle=s.textColor||'#334155';g.textAlign='center';g.textBaseline='middle';
  g.fillText(text,c.width/2,c.height/2);
  return c;
}

// Date stamp: label, date and an optional last line inside a frame.
export function makeStamp(s){
  const d=SCALE,base=Math.max(8,Number(s.size)||48),c=document.createElement('canvas');
  const f=Math.max(8,base*.28)*d,n=Math.max(8,base*.30)*d,a=s.after?Math.max(8,base*.28)*d:0,p=14*d;
  const date=s.date||localDate(),g=c.getContext('2d');
  g.font=`700 ${f}px ${FONT}`;const w1=g.measureText(s.stamp||'').width;
  g.font=`700 ${n}px ${FONT}`;const w2=g.measureText(date).width;
  g.font=`${a}px ${FONT}`;const w3=s.after?g.measureText(s.after).width:0;
  const gap1=Math.max(0,Number(s.g1)||0)*d,gap2=Math.max(0,Number(s.g2)||0)*d;
  const rows=s.after?a+gap2:0,w=Math.ceil(Math.max(w1,w2,w3)+p*2+8*d),h=Math.ceil(f+n+rows+gap1+p*2);
  c.width=Math.max(1,w);c.height=Math.max(1,h);
  const x=c.getContext('2d'),cx=w/2,line=Math.max(1,(Number(s.border)||2)*d);
  x.lineWidth=line;x.strokeStyle=s.stampBorderColor||'#b91c1c';
  if(s.shape==='dashed')x.setLineDash([8*d,5*d]);
  drawShape(x,cx,h/2,w-line*2,h-line*2,s.shape||'round');x.stroke();x.setLineDash([]);
  x.fillStyle=s.stampTextColor||'#b91c1c';x.textAlign='center';x.textBaseline='middle';
  let y=p+f/2;
  x.font=`700 ${f}px ${FONT}`;x.fillText(s.stamp||'',cx,y);y+=f/2+gap1+n/2;
  x.font=`700 ${n}px ${FONT}`;x.fillText(date,cx,y);
  if(s.after){y+=n/2+gap2+a/2;x.font=`${a}px ${FONT}`;x.fillText(s.after,cx,y)}
  return c;
}

function canvasPngBytes(c){
  const b=atob(c.toDataURL('image/png').split(',')[1]||''),a=new Uint8Array(b.length);
  for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);
  return a;
}

// Size in points of the watermark on a page `pageWidth` wide.
export function watermarkSize(s,pageWidth,canvas){
  if(s.type==='image'){const w=pageWidth*(Number(s.imageWidth)||40)/100;return {w,h:w*(Number(s.imageRatio)||1)}}
  return {w:canvas.width/SCALE,h:canvas.height/SCALE};
}

// Centre (visual points, top-left origin) for one of the nine positions. Corners and edges keep
// the turned watermark inside the page with a small margin.
export function watermarkCenter(pos,W,H,w,h,rotate=0){
  const a=(Number(rotate)||0)*Math.PI/180,bw=Math.abs(w*Math.cos(a))+Math.abs(h*Math.sin(a)),bh=Math.abs(w*Math.sin(a))+Math.abs(h*Math.cos(a));
  const m=Math.min(W,H)*0.05,[v,hz]=pos==='center'||!pos?['middle','center']:pos.split('-');
  const x=hz==='left'?m+bw/2:hz==='right'?W-m-bw/2:W/2,y=v==='top'?m+bh/2:v==='bottom'?H-m-bh/2:H/2;
  return {x:bw>W-2*m?W/2:x,y:bh>H-2*m?H/2:y};
}

const unit=v=>Math.min(1,Math.max(0,Number(v)||0));
// Centre of the watermark on one page: its own dragged spot, else the shared custom spot,
// else one of the nine positions.
export function watermarkPoint(s,W,H,w,h,pageId){
  const own=pageId!=null?s.pagePos?.[pageId]:null;
  if(Array.isArray(own))return {x:unit(own[0])*W,y:unit(own[1])*H};
  if(s.pos==='custom')return {x:unit(s.cx)*W,y:unit(s.cy)*H};
  return watermarkCenter(s.pos,W,H,w,h,s.rotate);
}
export const pagePosCount=s=>Object.keys(s?.pagePos||{}).length;

// Draw the watermark on every page (or the pages in `only`, counted from `offset`), at the same
// visual spot whatever the page's /Rotate. `ids` (the output's page ids) finds per-page spots.
export async function applyWatermark(bytes,settings,{offset=0,only=null,ids=[]}={}){
  const s={...WATERMARK_DEFAULTS,...settings},pdf=await PDFLib.PDFDocument.load(bytes),allow=only?new Set(only):null;
  let embedded,canvas=null;
  if(s.type==='image'){
    if(!s.imageBytes)throw new Error('請先選擇浮水印圖片');
    embedded=s.imageType==='image/png'?await pdf.embedPng(s.imageBytes):await pdf.embedJpg(s.imageBytes);
  }else{
    canvas=s.type==='date'?makeStamp(s):makeText(s);
    embedded=await pdf.embedPng(canvasPngBytes(canvas));
  }
  pdf.getPages().forEach((p,i)=>{
    if(allow&&!allow.has(offset+i))return;
    const f=pageFrame(p),{w,h}=watermarkSize(s,f.width,canvas),{x,y}=watermarkPoint(s,f.width,f.height,w,h,ids[offset+i]);
    const at=placeOnPage(f,x,y,w,h,Number(s.rotate)||0);
    p.drawImage(embedded,{x:at.x,y:at.y,width:w,height:h,rotate:PDFLib.degrees(at.rotate),opacity:Math.min(1,Math.max(0,Number(s.opacity)))});
  });
  return pdf.save();
}

// Saved styles. The storage key and field names are the ones the previous watermark tool used,
// so styles saved there still load.
const PRESET_KEY='qus-pdf-watermark-presets-v1';
const LEGACY_POS={center:'center',top:'top-center',bottom:'bottom-center',custom:'center'};
export function readPresets(){try{const v=JSON.parse(localStorage.getItem(PRESET_KEY)||'{}');return v&&typeof v==='object'?v:{}}catch{return {}}}
function writePresets(ps){try{localStorage.setItem(PRESET_KEY,JSON.stringify(ps));return true}catch{return false}}
export function presetToSettings(data={}){
  const num=(v,d)=>{const n=Number(v);return Number.isFinite(n)?n:d},type=['text','image','date'].includes(data.wmType)?data.wmType:'text';
  const s={type,text:data.wmText??WATERMARK_DEFAULTS.text,stamp:data.wmStamp??WATERMARK_DEFAULTS.stamp,after:data.wmAfter??'',
    g1:num(data.wmG1,8),g2:num(data.wmG2,8),shape:data.wmShape||'round',border:num(data.wmBorder,2),size:num(data.wmSize,WATERMARK_DEFAULTS.size),
    opacity:num(data.wmOpacity,WATERMARK_DEFAULTS.opacity),rotate:num(data.wmRotate,WATERMARK_DEFAULTS.rotate),pos:LEGACY_POS[data.wmPos]||'center'};
  if(data.wmTC){if(type==='date')s.stampTextColor=data.wmTC;else s.textColor=data.wmTC}
  if(data.wmBC)s.stampBorderColor=data.wmBC;
  return {...s,...(data.v2&&typeof data.v2==='object'?data.v2:{})};
}
export function savePreset(name,s){
  const ps=readPresets();
  ps[name]={wmType:s.type,wmText:s.text,wmStamp:s.stamp,wmAfter:s.after,wmG1:s.g1,wmG2:s.g2,wmShape:s.shape,
    wmTC:s.type==='date'?s.stampTextColor:s.textColor,wmBC:s.stampBorderColor,wmBorder:s.border,wmSize:s.size,wmOpacity:s.opacity,wmRotate:s.rotate,
    wmPos:s.pos==='top-center'?'top':s.pos==='bottom-center'?'bottom':s.pos==='center'?'center':'custom',
    v2:{pos:s.pos,cx:s.cx,cy:s.cy,imageWidth:s.imageWidth,textColor:s.textColor,stampTextColor:s.stampTextColor,stampBorderColor:s.stampBorderColor}};
  return writePresets(ps);
}
export function deletePreset(name){const ps=readPresets();delete ps[name];return writePresets(ps)}
