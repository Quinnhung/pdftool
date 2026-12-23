
// Re-render each page as JPEG at `dpi`, keeping the page's original size (as viewers show it).
export async function buildCompressedPdf(pdfjsDoc,{quality=0.82,dpi=150}={}){
  const out=await PDFLib.PDFDocument.create();
  for(let i=1;i<=pdfjsDoc.numPages;i++){
    const pg=await pdfjsDoc.getPage(i),size=pg.getViewport({scale:1}),v=pg.getViewport({scale:dpi/72}),c=document.createElement('canvas');
    c.width=Math.max(1,Math.round(v.width));c.height=Math.max(1,Math.round(v.height));
    const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
    await pg.render({canvasContext:g,viewport:v}).promise;
    const b=await new Promise((r,j)=>c.toBlob(x=>x?r(x):j(Error('無法建立頁面影像')),'image/jpeg',quality));
    c.width=c.height=0;pg.cleanup?.();
    const img=await out.embedJpg(await b.arrayBuffer());
    out.addPage([size.width,size.height]).drawImage(img,{x:0,y:0,width:size.width,height:size.height});
  }
  return out.save();
}
