import {foldRadicals} from './text-extract.js';

// Searching the text of a page. Spaces and line breaks do not count, so a word that continues on
// the next line is found; full and half width, upper and lower case, and look-alike radicals are
// the same.
const plain=s=>foldRadicals(s).normalize('NFKC').toLowerCase().replace(/\s+/g,'');

// raw: the text as stored; starts[k], ends[k]: where item k is in it; norm: the text to search;
// map[i]: the place in raw of the i-th character of norm.
export function indexPage(items){
  let raw='',norm='';const starts=[],ends=[],map=[];
  for(const item of items){
    if(item.str===undefined)continue;
    starts.push(raw.length);
    let at=raw.length;
    for(const ch of item.str){const p=plain(ch);for(let k=0;k<p.length;k++)map.push(at);norm+=p;at+=ch.length}
    raw+=item.str;ends.push(raw.length);
    if(item.hasEOL)raw+='\n';
  }
  return {raw,norm,map,starts,ends};
}
// Matches as [from, to) in raw.
export function findInPage(ix,query){
  const q=plain(query),out=[];
  if(!q)return out;
  for(let i=ix.norm.indexOf(q);i>=0;i=ix.norm.indexOf(q,i+q.length)){
    const last=ix.map[i+q.length-1];
    out.push([ix.map[i],last+(ix.raw.codePointAt(last)>0xffff?2:1)]);
  }
  return out;
}
// The text items a match runs through: [{item, from, to}].
export function matchParts(ix,[from,to]){
  let lo=0,hi=ix.starts.length-1;
  while(lo<hi){const m=(lo+hi+1)>>1;if(ix.starts[m]<=from)lo=m;else hi=m-1}
  const parts=[];
  for(let k=lo;k<ix.starts.length&&ix.starts[k]<to;k++){
    const s=ix.starts[k],end=ix.ends[k];
    const a=Math.max(from,s)-s,b=Math.min(to,end)-s;
    if(b>a)parts.push({item:k,from:a,to:b});
  }
  return parts;
}
export function snippet(ix,[from,to],around=14){
  const tidy=s=>foldRadicals(s).replace(/\s+/g,' ');
  const a=Math.max(0,from-around),b=Math.min(ix.raw.length,to+around);
  return {before:(a?'…':'')+tidy(ix.raw.slice(a,from)).trimStart(),match:tidy(ix.raw.slice(from,to)),after:tidy(ix.raw.slice(to,b)).trimEnd()+(b<ix.raw.length?'…':'')};
}
