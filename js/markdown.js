import {$,toast,pick,download} from './core.js';
export function renderMarkdown(ctx){
 $('#panel').innerHTML=`<h2 class="text-xl font-bold">PDF → Markdown</h2><p class="mt-1 text-sm text-slate-500">將可選取文字轉成 Markdown，保留頁面分隔與基本段落。</p><div id="mdDrop" class="drop mt-5 cursor-pointer rounded-2xl p-8 text-center">📄 選擇 PDF<div id="mdName" class="mt-1 text-xs text-slate-500">尚未選擇檔案</div></div><div class="mt-4 flex flex-wrap gap-4 text-sm"><label><input id="mdPage" type="checkbox" checked> 每頁加入標題</label><label><input id="mdBlank" type="checkbox" checked> 頁面之間留空行</label></div><button id="mdGo" class="mt-5 rounded-lg bg-blue-600 px-5 py-2.5 text-white">輸出 Markdown</button>`;
 let file=null;
 $('#mdDrop').onclick=()=>pick(false,'application/pdf',f=>{file=f[0];$('#mdName').textContent=file?.name||''});
 $('#mdGo').onclick=async()=>{if(!file)return toast('請先選擇 PDF');try{const d=await ctx.getPDF(file),out=['# '+file.name.replace(/\.pdf$/i,'')];for(let i=1;i<=d.numPages;i++){const c=await(await d.getPage(i)).getTextContent();const text=c.items.map(x=>x.str).join(' ').replace(/\s+([，。；：！？、])/g,'$1').trim();if($('#mdPage').checked)out.push(`\n## 第 ${i} 頁\n`);out.push(text||'');if($('#mdBlank').checked)out.push('');}download(new Blob([out.join('\n')],{type:'text/markdown;charset=utf-8'}),file.name.replace(/\.pdf$/i,'')+'.md');toast('Markdown 輸出完成')}catch(e){toast('轉換失敗：'+e.message)}};
}
