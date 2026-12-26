import {foldRadicals} from './text-extract.js';

// 文件比較: the differences between the text of two PDFs. No page or browser parts in here: it
// runs in a worker (compare-worker.js) and in the unit tests.
//
// A document comes in as pages: {w, h, items:[{s, x, y, size, eol}]}: the pieces of text in the
// order of the file, with their baseline measured from the top of the page as shown.
//
//   raw    all text of the document, a line break after each line
//   norm   the text that is compared: without what is ignored; map[i] is where norm[i] is in raw
//   edits  [a0, a1, b0, b1] in norm: a0–a1 of the old one became b0–b1 of the new one

export const IGNORE={header:true,space:true,width:true,letters:true};

const STOP=/[。；！？;!?]/,CJK=/[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/;
const DASHES=/[\u2010-\u2015\u2212\ufe63]/g;
const squash=s=>foldRadicals(s).normalize('NFKC').replace(/\s+/g,'').toLowerCase();

// ---------- headers, footers and page numbers ----------
const PAGE_NO=/^(?:第?\d{1,4}頁?(?:[/,、共]*共?\d{1,4}頁?)?|[-–—]\d{1,4}[-–—]|(?:page|p\.?)\d{1,4}(?:(?:of|\/)\d{1,4})?|頁[次碼]:?\d{1,4}(?:\/\d{1,4})?)$/;
// Lines of a page: pieces with the same baseline.
export function linesOf(page){
  const lines=[];
  page.items.forEach((it,k)=>{
    if(!it.s.trim())return;
    const near=lines.find(l=>Math.abs(l.y-it.y)<Math.max(2,it.size*.35));
    if(near)near.items.push(k);else lines.push({y:it.y,size:it.size,items:[k]});
  });
  for(const l of lines){l.items.sort((a,b)=>page.items[a].x-page.items[b].x);l.text=squash(l.items.map(k=>page.items[k].s).join(''))}
  return lines.sort((a,b)=>a.y-b.y);
}
// Which pieces are header or footer: the same line (numbers may differ) at the same height of most
// pages, near the top or the bottom; and page numbers. Returns a set of item numbers for each page.
export function findHeaders(pages){
  const all=pages.map(linesOf),out=pages.map(()=>new Set()),n=pages.length,seen=new Map();
  const top=(l,p)=>l.y<p.h*.26,bottom=(l,p)=>l.y>p.h*.86,sign=l=>l.text.replace(/\d+/g,'#');
  if(n>1)all.forEach((lines,i)=>{
    const p=pages[i],mine=new Set();
    for(const l of lines)if(top(l,p)||bottom(l,p)){
      // The height is measured from the nearer edge, so pages of different sizes go together.
      const key=`${sign(l)}|${top(l,p)?'t'+Math.round(l.y/6):'b'+Math.round((p.h-l.y)/6)}`;
      if(!mine.has(key)){mine.add(key);if(!seen.has(key))seen.set(key,[]);seen.get(key).push([i,l])}
    }
  });
  const need=Math.max(2,Math.ceil(n*.6));
  // Rounding can put the same height into two neighbours: count those together.
  const near=key=>{const m=/^([\s\S]*\|[tb])(-?\d+)$/.exec(key);return [seen.get(m[1]+(+m[2]-1)),seen.get(m[1]+(+m[2]+1))].reduce((s,x)=>s+(x?.length||0),0)};
  for(const [key,list] of seen)if(list.length+near(key)>=need)for(const [i,l] of list)l.items.forEach(k=>out[i].add(k));
  all.forEach((lines,i)=>{
    const p=pages[i];
    // The outermost lines that are nothing but a page number.
    for(const l of [...lines.slice(0,3),...lines.slice(-3)])if((l.y<p.h*.12||l.y>p.h*.88)&&PAGE_NO.test(l.text))l.items.forEach(k=>out[i].add(k));
  });
  return out;
}

// ---------- the text to compare ----------
export function buildText(pages,ignore=IGNORE){
  const skip=ignore.header?findHeaders(pages):pages.map(()=>new Set()),starts=[],page=[],item=[],skipped=[];
  let raw='';
  pages.forEach((p,i)=>{
    p.items.forEach((it,k)=>{starts.push(raw.length);page.push(i);item.push(k);skipped.push(skip[i].has(k));raw+=it.s+(it.eol?'\n':'')});
    if(raw&&!raw.endsWith('\n'))raw+='\n';
  });
  const norm=[],map=[];let space=true;
  for(let k=0;k<starts.length;k++){
    if(skipped[k])continue;
    let at=starts[k];const end=k+1<starts.length?starts[k+1]:raw.length;
    for(const ch of raw.slice(at,end)){
      let c=foldRadicals(ch);
      if(/\s/.test(c)){
        if(!ignore.space&&!space){norm.push(' ');map.push(at);space=true}
      }else{
        c=ignore.width?c.normalize('NFKC').replace(DASHES,'-').replace(/[‘’]/g,"'").replace(/[“”]/g,'"'):c.normalize('NFC');
        if(ignore.letters)c=c.toLowerCase();
        for(const x of c)if(x.trim()){norm.push(x);map.push(at)}
        space=false;
      }
      at+=ch.length;
    }
  }
  while(norm[norm.length-1]===' '){norm.pop();map.pop()}
  return {pages,raw,norm,map,starts,page,item,skipped,skip};
}
// The piece of text a place in raw belongs to.
export function pieceAt(doc,at){
  let lo=0,hi=doc.starts.length-1;
  while(lo<hi){const m=(lo+hi+1)>>1;if(doc.starts[m]<=at)lo=m;else hi=m-1}
  return lo;
}
const rawEnd=(doc,i)=>doc.map[i]+(doc.raw.codePointAt(doc.map[i])>0xffff?2:1);
// Text between two places of norm, as people read it: lines joined, headers in between left out.
export function readable(doc,i,j){
  if(j<=i)return '';
  const from=doc.map[i],to=rawEnd(doc,j-1);let out='';
  for(let k=pieceAt(doc,from);k<doc.starts.length&&doc.starts[k]<to;k++){
    if(doc.skipped[k])continue;
    const end=k+1<doc.starts.length?doc.starts[k+1]:doc.raw.length;
    out+=doc.raw.slice(Math.max(from,doc.starts[k]),Math.min(to,end));
  }
  return foldRadicals(out).replace(/\s*\n\s*/g,(_,at)=>{const a=out[at-1]||'',rest=out.slice(at).trimStart()[0]||'';return !a||!rest||CJK.test(a)||CJK.test(rest)?'':' '}).replace(/[ \t]+/g,' ').trim();
}

// ---------- finding what is the same ----------
// Pairs [i, j] of equal entries, in order: Myers' shortest edit script. Null when the two are so
// different that it would take too much memory.
function myers(a,b,a0,a1,b0,b1,out){
  const n=a1-a0,m=b1-b0,max=Math.min(n+m,2500),v=new Int32Array(2*max+2),trace=[];
  for(let d=0;d<=max;d++){
    trace.push(v.slice(max-d,max+d+2));
    for(let k=-d;k<=d;k+=2){
      let x=k===-d||(k!==d&&v[max+k-1]<v[max+k+1])?v[max+k+1]:v[max+k-1]+1,y=x-k;
      while(x<n&&y<m&&a[a0+x]===b[b0+y]){x++;y++}
      v[max+k]=x;
      if(x>=n&&y>=m){
        const pairs=[];x=n;y=m;
        for(let e=d;e>=0;e--){
          const t=trace[e],K=x-y,at=q=>t[q+e],pk=e===0?0:K===-e||(K!==e&&at(K-1)<at(K+1))?K+1:K-1,px=e===0?0:at(pk),py=e===0?0:px-pk;
          const sx=e===0?0:pk===K+1?px:px+1,sy=sx-K;
          while(x>sx&&y>sy){x--;y--;pairs.push([a0+x,b0+y])}
          x=px;y=py;
        }
        for(let i=pairs.length-1;i>=0;i--)out.push(pairs[i]);
        return true;
      }
    }
  }
  return false;
}
// Entries that occur once on both sides are fixed points; between them it is a small problem.
function anchors(a,b,a0,a1,b0,b1){
  const count=new Map();
  for(let i=a0;i<a1;i++){const c=count.get(a[i]);if(c)c.a=-1;else count.set(a[i],{a:i,b:-2})}
  for(let j=b0;j<b1;j++){const c=count.get(b[j]);if(c)c.b=c.b===-2?j:-1}
  const pairs=[...count.values()].filter(c=>c.a>=0&&c.b>=0).map(c=>[c.a,c.b]).sort((p,q)=>p[0]-q[0]);
  // The longest run that goes forward on both sides.
  const tails=[],prev=new Array(pairs.length);
  pairs.forEach(([,j],k)=>{let lo=0,hi=tails.length;while(lo<hi){const m=(lo+hi)>>1;if(pairs[tails[m]][1]<j)lo=m+1;else hi=m}prev[k]=lo?tails[lo-1]:-1;tails[lo]=k});
  const out=[];for(let k=tails.length?tails[tails.length-1]:-1;k>=0;k=prev[k])out.push(pairs[k]);
  return out.reverse();
}
export function matches(a,b,a0=0,a1=a.length,b0=0,b1=b.length,out=[]){
  while(a0<a1&&b0<b1&&a[a0]===b[b0])out.push([a0++,b0++]);
  const tail=[];
  while(a0<a1&&b0<b1&&a[a1-1]===b[b1-1])tail.push([--a1,--b1]);
  if(a0<a1&&b0<b1){
    const big=(a1-a0)+(b1-b0)>1200,fixed=big?anchors(a,b,a0,a1,b0,b1):[];
    if(fixed.length){
      let i=a0,j=b0;
      for(const [p,q] of fixed){matches(a,b,i,p,j,q,out);out.push([p,q]);i=p+1;j=q+1}
      matches(a,b,i,a1,j,b1,out);
    }else myers(a,b,a0,a1,b0,b1,out);
  }
  for(let k=tail.length-1;k>=0;k--)out.push(tail[k]);
  return out;
}
// Matches → what lies between them: [a0, a1, b0, b1].
function gaps(pairs,n,m){
  const out=[];let i=0,j=0;
  for(const [p,q] of [...pairs,[n,m]]){if(p>i||q>j)out.push([i,p,j,q]);i=p+1;j=q+1}
  return out;
}

// Cut text into pieces, the same way wherever the same words are: after the end of a sentence, or
// (tables, lists) after certain pairs of letters.
function pieces(norm){
  const cuts=[0];
  for(let i=0;i<norm.length;i++){
    const len=i+1-cuts[cuts.length-1];
    if(STOP.test(norm[i])||(len>=8&&i&&(norm[i].codePointAt(0)*31+norm[i-1].codePointAt(0))%17===0))cuts.push(i+1);
  }
  if(cuts[cuts.length-1]!==norm.length)cuts.push(norm.length);
  return cuts;
}
let segmenter;
// Words: 2026/12/26 and QP-01A are one word, Chinese is cut by the browser's dictionary.
export function words(text){
  const out=[];
  segmenter??=typeof Intl!=='undefined'&&Intl.Segmenter?new Intl.Segmenter('zh-Hant',{granularity:'word'}):null;
  for(const m of text.matchAll(/\d+年\d+月(?:\d+日)?|[a-z0-9\u00c0-\u024f]+(?:[-./_:][a-z0-9\u00c0-\u024f]+)*%?|[\u3400-\u9fff\uf900-\ufaff\u{20000}-\u{2ffff}]+|[\s\S]/giu)){
    if(segmenter&&m[0].length>1&&/^[\u3400-\u9fff\uf900-\ufaff]/.test(m[0]))for(const s of segmenter.segment(m[0]))out.push(s.segment);
    else if(m[0].length>1&&/^[\u3400-\u9fff\uf900-\ufaff]/.test(m[0]))out.push(...m[0]);
    else out.push(m[0]);
  }
  return out;
}
const ids=()=>{const seen=new Map();return s=>{let v=seen.get(s);if(v===undefined)seen.set(s,v=seen.size);return v}};

// ---------- comparing ----------
// The text between two places, for cutting into words: spaces that were left out are put back
// between letters, or English would be one long word.
function spaced(doc,i,j,ignore){
  if(!ignore.space)return doc.norm.slice(i,j).join('');
  let out='';
  for(let k=i;k<j;k++){
    if(k>i&&/[a-z0-9\u00c0-\u024f.,:%]/i.test(doc.norm[k-1])&&/[a-z0-9\u00c0-\u024f]/i.test(doc.norm[k])&&/\s/.test(doc.raw.slice(doc.map[k-1],doc.map[k])))out+=' ';
    out+=doc.norm[k];
  }
  return out;
}
export function findEdits(A,B,progress=()=>{},ignore=IGNORE){
  const a=A.norm,b=B.norm,ca=pieces(a),cb=pieces(b),id=ids(),names=(t,c)=>c.slice(1).map((e,k)=>id(t.slice(c[k],e).join('')));
  const pairs=matches(names(a,ca),names(b,cb)),same=[],edits=[];
  for(const [i,j] of pairs)same.push([ca[i],cb[j]]);
  const open=gaps(pairs,ca.length-1,cb.length-1);
  // A piece can end in the middle of a word, so look a little further on both sides, and take
  // neighbours together.
  const REACH=16,spans=[];
  for(const [p,q,r,s] of open){
    const last=spans[spans.length-1];
    if(last&&ca[p]-last[1]<=REACH*2){last[1]=ca[q];last[3]=cb[s]}else spans.push([ca[p],ca[q],cb[r],cb[s]]);
  }
  spans.forEach(([a0,a1,b0,b1],k)=>{
    if(k%50===0)progress(k/spans.length);
    for(let n=0;n<REACH&&a0&&b0&&a[a0-1]===b[b0-1];n++){a0--;b0--}
    for(let n=0;n<REACH&&a1<a.length&&b1<b.length&&a[a1]===b[b1];n++){a1++;b1++}
    // Sentence by sentence they differ; now word by word.
    const cut=(d,i,j)=>words(spaced(d,i,j,ignore)).filter(w=>!ignore.space||w!==' '),wa=cut(A,a0,a1),wb=cut(B,b0,b1),wid=ids(),place=(list,from)=>{const out=[from];for(const w of list)out.push(out[out.length-1]+[...w].length);return out},pa=place(wa,a0),pb=place(wb,b0);
    for(const [i,j,u,v] of gaps(matches(wa.map(wid),wb.map(wid)),wa.length,wb.length))edits.push([pa[i],pa[j],pb[u],pb[v]]);
  });
  return {edits:tidy(edits,A,B),same};
}
// Make the list pleasant to read: no crumbs, and edits begin where a sentence begins.
function tidy(edits,A,B){
  const a=A.norm,b=B.norm,out=[],size=([p,q,r,s])=>Math.max(q-p,s-r);
  for(const e of edits){
    // The words were cut differently, but nothing changed.
    if(e[1]-e[0]===e[3]-e[2]&&a.slice(e[0],e[1]).join('')===b.slice(e[2],e[3]).join(''))continue;
    let cur=[...e];
    for(let last=out[out.length-1];last;last=out[out.length-1]){
      const gap=cur[0]-last[1],between=a.slice(last[1],cur[0]).join('');
      if(gap<=2?STOP.test(between):gap>12||STOP.test(between)||gap>size(last)||gap>size(cur))break;
      cur=[last[0],cur[1],last[2],cur[3]];out.pop();
    }
    out.push(cur);
  }
  return out.map((e,k)=>slide(e,out[k-1],out[k+1],A,B));
}
// 「甲。乙。」 → 「甲。丙。乙。」: is it 「丙。」 after 甲。, or 「。丙」 after 甲? The first is what was written.
function slide(e,before,after,A,B){
  const [a0,a1,b0,b1]=e,added=a0===a1;
  if(!added&&b0!==b1)return e;
  const D=added?B:A,t=D.norm,from=added?b0:a0,to=added?b1:a1,left=Math.min(a0-(before?.[1]??0),b0-(before?.[3]??0),200),right=Math.min((after?.[0]??A.norm.length)-a1,(after?.[2]??B.norm.length)-b1,200);
  const score=at=>{
    if(!at)return 4;
    const c=t[at-1];
    const between=D.raw.slice(D.map[at-1],D.map[at]??D.raw.length),open=/\s/.test(between);
    if(STOP.test(c)||(c==='.'&&open))return 4;
    if(between.includes('\n'))return 2;
    return open||/[，、：,:）)」』]/.test(c)?1:0;
  };
  let best=0,top=score(from);
  for(let k=1;k<=left&&t[from-k]===t[to-k];k++)if(score(from-k)>top){top=score(from-k);best=-k}
  for(let k=1;k<=right&&t[from+k-1]===t[to+k-1];k++)if(score(from+k)>top){top=score(from+k);best=k}
  return best?[a0+best,a1+best,b0+best,b1+best]:e;
}

// Where an edit is on the pages. An empty side has a point: after the letter before it.
function side(doc,i,j){
  const n=doc.norm.length;
  if(!n)return {page:0,parts:[],point:null};
  const spot=(at,after)=>{const k=pieceAt(doc,doc.map[at]);return {page:doc.page[k],item:doc.item[k],at:(after?rawEnd(doc,at):doc.map[at])-doc.starts[k]}};
  if(i===j){
    const point=i?spot(i-1,true):spot(0,false),next=i<n?spot(i,false):null;
    return {page:point.page,parts:[],point,after:!!i&&(!next||next.page!==point.page)};
  }
  const from=doc.map[i],to=rawEnd(doc,j-1),parts=[];
  for(let k=pieceAt(doc,from);k<doc.starts.length&&doc.starts[k]<to;k++){
    const text=doc.pages[doc.page[k]].items[doc.item[k]].s;
    if(doc.skipped[k]||!text.trim())continue;
    const f=Math.max(0,from-doc.starts[k]),t=Math.min(text.length,to-doc.starts[k]);
    if(t>f)parts.push({page:doc.page[k],item:doc.item[k],from:f,to:t});
  }
  return {page:parts[0]?.page??0,parts,point:null,after:false};
}
const AROUND=24;
function context(doc,i,j){
  const back=Math.max(0,i-AROUND),on=Math.min(doc.norm.length,j+AROUND);
  // Start and end with the sentence when it is close.
  let p=back,q=on;
  for(let k=i-1;k>=back;k--)if(STOP.test(doc.norm[k])){p=k+1;break}
  for(let k=j;k<on;k++)if(STOP.test(doc.norm[k])){q=k+1;break}
  const cutA=p===back&&back>0,cutB=q===on&&on<doc.norm.length;
  const latin=/[a-z0-9.,:;%)(]/i,space=k=>k>0&&k<doc.norm.length&&latin.test(doc.norm[k-1])&&latin.test(doc.norm[k])&&/\s/.test(doc.raw.slice(doc.map[k-1],doc.map[k]))?' ':'';
  return {before:(cutA?'…':'')+readable(doc,p,i)+(i>p?space(i):''),after:(q>j?space(j):'')+readable(doc,j,q)+(cutB?'…':'')};
}

export function compare(oldPages,newPages,ignore=IGNORE,progress=()=>{}){
  const A=buildText(oldPages,ignore),B=buildText(newPages,ignore);
  progress(.2);
  const {edits,same}=findEdits(A,B,x=>progress(.3+x*.6),ignore);
  const changes=edits.map(([a0,a1,b0,b1],k)=>{
    const kind=a0===a1?'add':b0===b1?'del':'mod';
    return {n:k+1,kind,old:side(A,a0,a1),new:side(B,b0,b1),oldText:readable(A,a0,a1),newText:readable(B,b0,b1),...(kind==='del'?context(A,a0,a1):context(B,b0,b1))};
  });
  // Places that belong together, for scrolling: [old page, how far down it, new page, how far down it].
  const links=[];let last=null;
  const down=(doc,i)=>{const k=pieceAt(doc,doc.map[i]),p=doc.pages[doc.page[k]];return [doc.page[k],Math.max(0,Math.min(1,p.items[doc.item[k]].y/p.h))]};
  for(const [i,j] of same){
    if(i>=A.norm.length||j>=B.norm.length)continue;
    const l=[...down(A,i),...down(B,j)],p=l[0]+l[1],q=l[2]+l[3];
    if(last&&(p-last[0]<.02||q-last[1]<.02))continue;
    links.push(l);last=[p,q];
  }
  const seen=d=>d.pages.map(p=>p.items.some(it=>it.s.trim()));
  const moved=edits.reduce((n,[p,q,r,s])=>n+q-p+s-r,0),all=A.norm.length+B.norm.length;
  return {changes,links,alike:all?1-moved/all:1,ignored:{old:A.skip.map(s=>[...s]),new:B.skip.map(s=>[...s])},hasText:{old:seen(A),new:seen(B)},letters:{old:A.norm.length,new:B.norm.length}};
}
