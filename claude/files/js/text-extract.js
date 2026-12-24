// Turn PDF.js text items into readable text: CJK runs are joined without spaces, a new line
// starts at PDF.js end-of-line marks or when the baseline moves, Latin words keep one space.
const CJK=/[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/;
// Some fonts draw a character and its look-alike radical with the same shape, and PDFs made with
// them (Chrome's 另存為 PDF with Noto / 思源 fonts, for one) then store the radical in the text:
// ⾴ for 頁, ⻑ for 長. They look right but cannot be searched, so fold them back.
// Kangxi radicals (U+2F00–2FDF) fold with NFKC; the CJK radical supplement (U+2E80–2EFF) needs a
// table: the characters Noto CJK draws with the same shape (rare characters outside the main
// plane left out, as many fonts lack them).
const RADICALS=/[\u2e80-\u2fdf]/g;
const SUPPLEMENT='⺂乛⺃乚⺅亻⺉刂⺋㔾⺎兀⺏尣⺐尢⺒巳⺓幺⺔彑⺕彐⺖忄⺘扌⺙攵⺛旡⺞歺⺠民⺡氵⺣灬⺤爫⺦丬⺨犭⺫罒⺭礻⺯糹⺰纟⺱罓⺲罒⺳㓁⺹耂⺺肀⺾艹⺿艹⻀艹⻁虎⻂衤⻃覀⻄西⻅见⻆角⻈讠⻉贝⻋车⻌辶⻍辶⻎辶⻐钅⻑長⻒镸⻓长⻔门⻖阝⻘青⻙韦⻚页⻛风⻜飞⻝食⻟飠⻠饣⻢马⻣骨⻤鬼⻥鱼⻦鸟⻧卤⻨麦⻩黄⻪黾⻫斉⻬齐⻭歯⻮齿⻯竜⻰龙⻱龜⻲亀';
const SAME=new Map();
for(let i=0;i<SUPPLEMENT.length;i+=2)SAME.set(SUPPLEMENT[i],SUPPLEMENT[i+1]);
export const foldRadicals=s=>s.replace(RADICALS,ch=>SAME.get(ch)||ch.normalize('NFKC'));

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
