
export function parseSplitGroup(text,total){
  if(!text.trim())return null;
  const result=[];
  for(const token of text.split(',').map(s=>s.trim()).filter(Boolean)){
    const n=Number(token);
    if(Number.isInteger(n)){if(n<1||n>total)throw new Error(`頁碼 ${n} 超出範圍（1-${total}）`);result.push(n);continue}
    const m=token.match(/^(\d+)\s*-\s*(\d+)$/);
    if(!m)throw new Error(`無法解析頁碼：${token}`);
    let a=+m[1],b=+m[2];
    if(a<1||b<1||a>total||b>total)throw new Error(`頁碼範圍 ${token} 超出範圍（1-${total}）`);
    if(a>b)[a,b]=[b,a];
    for(let i=a;i<=b;i++)result.push(i)
  }
  return [...new Set(result)].sort((a,b)=>a-b)
}

// Groups of 0-based page indices for one output file each.
//   every: n pages per file; ranges: "1-3; 4-6; 8,10" (one file per ';' or line);
//   oddEven: odd pages, then even pages; halves: first half, then second half.
export function splitGroups(method, total, {n = 1, ranges = ''} = {}) {
  const all = Array.from({length: total}, (_, i) => i);
  if (!total) return [];
  if (method === 'ranges') {
    const parts = String(ranges).split(/[;；\n]+/).map(s => s.trim()).filter(Boolean);
    if (!parts.length) throw new Error('請輸入要拆出的頁碼範圍，例如 1-3; 4-6');
    return parts.map(part => parseSplitGroup(part.replace(/，/g, ','), total).map(p => p - 1));
  }
  if (method === 'oddEven') return [all.filter(i => i % 2 === 0), all.filter(i => i % 2 === 1)].filter(g => g.length);
  if (method === 'halves') { const h = Math.ceil(total / 2); return [all.slice(0, h), all.slice(h)].filter(g => g.length); }
  const size = Math.max(1, Math.floor(Number(n) || 1)), groups = [];
  for (let i = 0; i < total; i += size) groups.push(all.slice(i, i + size));
  return groups;
}
