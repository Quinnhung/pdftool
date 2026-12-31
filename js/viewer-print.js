import {toast,humanError} from './core.js';

// Print the pages as 檢視 shows them. Every page becomes a picture on a sheet of its own size, so
// portrait and landscape pages can be mixed and any printer or "另存為 PDF" can take them.

const MAX_PIXELS=16_000_000;
let job=null;

export async function printPages(count,open){
  if(job)return;
  const mine=job={};
  cleanUp();
  const d=document.createElement('dialog');
  d.className='dialog';d.setAttribute('aria-labelledby','printTitle');
  d.innerHTML=`<div class="dialog-body"><h3 id="printTitle">準備列印</h3><p role="status"></p><progress max="${count}" value="0" aria-label="準備進度"></progress></div><div class="dialog-foot"><button class="btn btn-secondary" type="button">取消</button></div>`;
  let stopped=false;
  // After 取消 (or Esc) it can be started again at once, while this one winds down.
  const free=()=>{if(job===mine)job=null};
  d.addEventListener('close',()=>{stopped=true;d.remove()});
  d.addEventListener('cancel',free);
  d.querySelector('button').onclick=()=>{free();d.close()};
  document.body.append(d);d.showModal();
  const box=document.createElement('div'),sizes=[],dpi=count>60?150:200;
  box.id='printBox';
  try{
    for(let i=0;i<count;i++){
      d.querySelector('p').textContent=`第 ${i+1} 頁，共 ${count} 頁`;d.querySelector('progress').value=i;
      const {page,base,at,mirror,paint,mode}=await open(i);
      if(stopped)return;
      const scale=Math.min(dpi/72,Math.sqrt(MAX_PIXELS/(base.width*base.height))),vp=at(scale),c=document.createElement('canvas');
      c.width=Math.round(vp.width);c.height=Math.round(vp.height);
      await page.render({canvasContext:c.getContext('2d'),viewport:vp,...(mode.annotationMode===1?{intent:'print'}:{}),...mode}).promise;
      await paint?.(c.getContext('2d'),vp);
      const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.94));
      c.width=c.height=0;
      if(stopped)return;
      const img=new Image();img.alt='';img.src=URL.createObjectURL(blob);
      if(mirror)img.style.transform=mirror;
      const w=Math.round(base.width*100)/100,h=Math.round(base.height*100)/100,size=`${w}pt ${h}pt`;
      if(!sizes.includes(size))sizes.push(size);
      const sheet=document.createElement('div');
      sheet.className='print-sheet';
      // A hair less than the paper, so rounding never pushes an empty page out.
      sheet.style.cssText=`page:s${sizes.indexOf(size)};width:${w}pt;height:${h-.75}pt`;
      sheet.append(img);box.append(sheet);
      await img.decode();
    }
    const style=document.createElement('style');
    // A change of page name starts a new sheet. So html and body take the name of the first page:
    // whatever stands before it, even something empty, no longer leaves a blank sheet in front.
    style.textContent=sizes.map((s,k)=>`@page s${k}{size:${s};margin:0}`).join('\n')+'\n@media print{html,body{page:s0}}';
    box.append(style);
    document.body.append(box);
    document.documentElement.classList.add('printing');
    d.close();
    addEventListener('afterprint',cleanUp,{once:true});
    // Let the dialog go before the page stops for the print window.
    await new Promise(r=>setTimeout(r,50));
    window.print();
  }catch(e){
    console.error(e);if(d.open)d.close();
    toast(`無法列印：${humanError(e)}`,{kind:'error'});
  }finally{
    free();
    if(!box.isConnected)release(box);
  }
}
const release=box=>box.querySelectorAll('img').forEach(i=>URL.revokeObjectURL(i.src));
function cleanUp(){
  document.documentElement.classList.remove('printing');
  const box=document.getElementById('printBox');
  if(box){release(box);box.remove()}
}
