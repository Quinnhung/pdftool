// Turn PDF.js text items into readable text: CJK runs are joined without spaces, a new line
// starts at PDF.js end-of-line marks or when the baseline moves, Latin words keep one space.
const CJK=/[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/;
// Some fonts map characters to look-alike Kangxi / CJK radicals (⾴ instead of 頁); fold them back.
const RADICALS=/[\u2e80-\u2fdf]/g;
const foldRadicals=s=>s.replace(RADICALS,ch=>ch.normalize('NFKC'));

export function itemsToText(items){
  let out='',prev=null;
  for(const item of items){
    const str=foldRadicals(item.str||'');
    const y=item.transform?.[5],h=Math.abs(item.transform?.[3]||item.height||0)||10;
    if(prev&&!prev.eol&&str&&y!==undefined&&prev.y!==undefined&&Math.abs(y-prev.y)>h*0.5)out=out.replace(/[ \t]+$/,'')+'\n';
    else if(prev&&!prev.eol&&str&&out&&!/\s$/.test(out)&&!/^\s/.test(str)){
      const a=out.slice(-1),b=str[0];
      if(!(CJK.test(a)||CJK.test(b)))out+=' ';
    }
    out+=str;
    if(item.hasEOL)out=out.replace(/[ \t]+$/,'')+'\n';
    prev={y:str?y:prev?.y,eol:Boolean(item.hasEOL)||(!str&&prev?.eol)};
  }
  return out.replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
}

export async function pdfText(pdfjsDoc){
  const pages=[];
  for(let i=1;i<=pdfjsDoc.numPages;i++)pages.push(itemsToText((await(await pdfjsDoc.getPage(i)).getTextContent()).items));
  return pages;
}
