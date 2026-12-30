import {state,esc} from './core.js';
import {icon} from './icons.js';
import {keptPages,outputGroups} from './pipeline.js';
import {cutsOff} from './ops.js';
import {redactedCount,uncoveredCopies,withoutHidden} from './redact.js';
import {protections} from './protection.js';
import {PHOTO_PAGES,PHOTO_SIZES} from './photo.js';

// 輸出: pick one format, then its few options. Advanced options stay folded away.
export const FORMAT_SHORT={pdf:'PDF',split:'拆分',image:'圖片',text:'文字',embed:'內嵌圖片'};
const FORMATS=[
  ['pdf','PDF','合成一個檔案','file'],
  ['split','拆成多個 PDF','依頁數或範圍拆開','split'],
  ['image','圖片','每頁一張，打包下載','image'],
  ['text','文字','TXT 或 Markdown','text'],
  ['embed','內嵌圖片','取出 PDF 裡的原圖','images']
];

const seg=(name,list,value,cols=list.length,disabled=()=>false)=>`<div class="seg" role="radiogroup" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${list.map(([v,label])=>`<label><input class="vh" type="radio" name="${name}" value="${v}"${String(value)===String(v)?' checked':''}${disabled(v)?' disabled':''}><span>${label}</span></label>`).join('')}</div>`;

function splitSummary(o,count){
  try{
    const groups=outputGroups(o,count).filter(g=>g.length);
    return {ok:true,text:groups.length>1?`會產生 ${groups.length} 個 PDF，打包成一個 ZIP 下載。頁面上會標示每頁在第幾份。`:'只有 1 份，會直接下載一個 PDF。'};
  }catch(e){return {ok:false,text:e.message}}
}

function optionsHtml(o,count){
  if(o.fmt==='pdf')return `
    <fieldset class="field"><legend>每張紙放幾頁</legend>${seg('layout',[[1,'1 頁'],[2,'2 頁'],[4,'4 頁']],o.layout)}</fieldset>
    <fieldset class="field"><legend>檔案大小</legend>${seg('size',[['orig','原始'],['mid','平衡'],['min','最小']],o.size)}
      <p class="hint${o.size==='orig'?'':' hint-warn'}" id="sizeHint">${o.size==='orig'?'保留文字與向量，畫質不變。':'「平衡」和「最小」會把頁面轉成影像，文字無法再搜尋或複製。'}</p></fieldset>
    <details class="adv"${Number(o.layout)>1?' open':''}><summary>進階設定</summary><div>
      ${Number(o.layout)>1?`<label class="field">紙張方向<select id="orientation"><option value="auto"${o.orientation==='auto'?' selected':''}>自動（依頁面選最合適的）</option><option value="portrait"${o.orientation==='portrait'?' selected':''}>直向</option><option value="landscape"${o.orientation==='landscape'?' selected':''}>橫向</option></select></label>
      <div class="field-row"><label class="field">間距<span class="unit-input"><input id="gap" type="number" min="0" max="40" inputmode="numeric" value="${o.gap}"><span>pt</span></span></label>
      <label class="field">邊界<span class="unit-input"><input id="margin" type="number" min="0" max="40" inputmode="numeric" value="${o.margin}"><span>pt</span></span></label></div>`:''}
      <label class="check"><input id="normalize" type="checkbox"${o.normalize!==false?' checked':''}>把旋轉角度寫進頁面內容（建議；取消則保留 PDF 原本的旋轉記錄）</label>
    </div></details>`;
  if(o.fmt==='split'){
    const sum=splitSummary(o,count);
    return `
    <label class="field">拆分方式<select id="splitMethod">
      <option value="every"${o.splitMethod==='every'?' selected':''}>每幾頁一份</option>
      <option value="ranges"${o.splitMethod==='ranges'?' selected':''}>自訂範圍</option>
      <option value="oddEven"${o.splitMethod==='oddEven'?' selected':''}>奇數頁、偶數頁各一份</option>
      <option value="halves"${o.splitMethod==='halves'?' selected':''}>前半、後半各一份</option></select></label>
    ${o.splitMethod==='every'?`<label class="field">每份頁數<span class="unit-input"><input id="splitN" type="number" min="1" max="999" inputmode="numeric" value="${o.splitN}"><span>頁</span></span></label>`:''}
    ${o.splitMethod==='ranges'?`<label class="field">頁碼範圍<input id="splitRanges" class="input" value="${esc(o.splitRanges)}" placeholder="例如：1-3; 4-6; 8,10" aria-describedby="splitHint"></label>`:''}
    <p class="hint${sum.ok?'':' hint-warn'}" id="splitHint">${esc(sum.text)}${o.splitMethod==='ranges'&&sum.ok?' 用分號分開每一份；同一份裡可以用逗號和連字號。':''}</p>`;
  }
  if(o.fmt==='image')return `
    <fieldset class="field"><legend>圖片格式</legend>${seg('imgFmt',[['jpg','JPG'],['png','PNG'],['webp','WebP']],o.imgFmt)}</fieldset>
    <label class="field">清晰度<select id="imgDpi"><option value="150"${Number(o.imgDpi)===150?' selected':''}>標準（150 DPI）</option><option value="300"${Number(o.imgDpi)===300?' selected':''}>高（300 DPI，適合列印）</option><option value="96"${Number(o.imgDpi)===96?' selected':''}>小檔（96 DPI，適合傳訊息）</option></select></label>
    <p class="hint">${count>1?`${count} 張圖片，打包成一個 ZIP 下載。`:'下載一張圖片。'}輸出的圖片不含拍攝地點等隱藏資訊。</p>`;
  if(o.fmt==='text')return `
    <fieldset class="field"><legend>文字格式</legend>${seg('textFmt',[['txt','純文字 TXT'],['md','Markdown']],o.textFmt,2)}</fieldset>
    <p class="hint">掃描檔只有影像、沒有文字，會抓不到內容（需要另外做文字辨識）。</p>`;
  return `<p class="hint">取出 PDF 裡原本放進去的圖片：JPEG 保留原始檔案，其他存成 PNG；重複出現的圖片只存一次。照片頁面會還原成原本的照片。</p>`;
}

// Options for JPG / PNG pages; shown only when the document has photos.
// 圖片 output draws every page again at the chosen 清晰度 (and keeps no hidden details), so only
// the page choice matters there; 內嵌圖片 takes the photos out, so the page choice does not.
function photoHtml(o){
  if(o.fmt==='text')return '';
  const opt=(list,v)=>list.map(([k,l])=>`<option value="${k}"${k===v?' selected':''}>${l}</option>`).join('');
  return `<fieldset class="field photo-opts" id="photoOpts"><legend>照片</legend>
    ${o.fmt!=='embed'?`<label class="field">頁面<select id="photoPage">${opt(PHOTO_PAGES,o.photoPage)}</select></label>`:''}
    ${o.fmt!=='image'?`<label class="field">畫質<select id="photoSize">${opt(PHOTO_SIZES,o.photoSize)}</select></label>
    <label class="check"><input id="photoStrip" type="checkbox"${o.photoStrip!==false?' checked':''}>移除照片的拍攝地點、相機型號、拍攝時間等隱藏資訊</label>`:''}
    <p class="hint">手機照片會依拍攝方向自動轉正${o.fmt!=='image'&&o.photoStrip===false?'；照片需要轉正或縮小時，重新存檔後這些資訊仍會消失':''}。</p>
  </fieldset>`;
}

// What to know before downloading: what the files had and the result will not, and what is still in it.
export function outputNotes(o,ops,had={}){
  const out=[],cut=cutsOff(ops);
  if(had.locked)out.push('原檔有密碼保護，下載的檔案沒有。');
  if(had.signed&&(o.fmt==='pdf'||o.fmt==='split'))out.push('原檔有數位簽章。下載的檔案裡，簽章會失效，只剩下圖樣。需要有效的簽章時，請用原檔。');
  if(cut&&o.fmt==='pdf'&&o.size==='orig')out.push('裁掉的內容還在檔案裡。要真的去掉，請把「檔案大小」改成「平衡」或「最小」。');
  if(cut&&o.fmt==='split')out.push('裁掉的內容還在檔案裡。要真的去掉，請先用「平衡」或「最小」輸出成一個 PDF，再拿它來拆分。');
  if(had.uncovered?.length)out.push(`第 ${had.uncovered.map(i=>i+1).join('、')} 頁和遮蔽過的頁面是同一頁，但是沒有遮蔽。不想露出來的話，請也遮蔽，或排除不要的頁面。`);
  if(had.redacted){
    out.push(`有 ${had.redacted} 頁遮蔽，會變成影像，文字不能搜尋和複製。${o.fmt==='pdf'||o.fmt==='split'?'目錄和文件資訊也會拿掉。':''}`);
    if(had.emptied)out.push('遮蔽頁上的表單欄位，在其他頁如果有同名的，內容也會清空。');
  }
  return out;
}
export async function refreshNotes(box){
  const pages=keptPages(state.docs),shared=await withoutHidden(pages);
  const had={...await protections(pages),redacted:redactedCount(pages),uncovered:uncoveredCopies(pages),emptied:shared.some(p=>p.hidden?.names.size)},el=box?.querySelector('#outNotes');
  if(!el)return;
  const html=outputNotes(state.output,state.ops,had).map(t=>`<p class="hint hint-warn">${t}</p>`).join('');
  if(el.innerHTML!==html)el.innerHTML=html;
}

export function renderOutputPanel(box,{keptCount,onChange,hasPhotos=()=>false}){
  const o=state.output;
  box.innerHTML=`<div class="panel-title"><h3 id="outTitle">輸出</h3></div>
    <div id="outNotes" class="out-notes"></div>
    <fieldset class="formats"><legend class="vh">輸出格式</legend>${FORMATS.map(([v,name,desc,ic])=>`<label class="fmt"><input class="vh" type="radio" name="fmt" value="${v}"${o.fmt===v?' checked':''}><span class="fmt-icon">${icon(ic)}</span><span class="fmt-text"><b>${name}</b><small>${desc}</small></span></label>`).join('')}</fieldset>
    <div id="outOptions" class="panel-section">${optionsHtml(o,keptCount())}${hasPhotos()?photoHtml(o):''}</div>`;
  const rerenderOptions=()=>{const keepOpen=box.querySelector('details.adv')?.open;box.querySelector('#outOptions').innerHTML=optionsHtml(o,keptCount())+(hasPhotos()?photoHtml(o):'');const d=box.querySelector('details.adv');if(d&&keepOpen)d.open=true;refreshNotes(box)};
  refreshNotes(box);
  const num=(v,min,max,d)=>{const n=Math.round(Number(v));return Number.isFinite(n)?Math.min(max,Math.max(min,n)):d};
  box.onchange=e=>{
    const t=e.target;
    if(t.name==='fmt'){o.fmt=t.value;rerenderOptions();onChange('fmt');return}
    if(t.name==='layout'){o.layout=Number(t.value);rerenderOptions()}
    else if(t.name==='size'){o.size=t.value;rerenderOptions()}
    else if(t.name==='imgFmt')o.imgFmt=t.value;
    else if(t.name==='textFmt')o.textFmt=t.value;
    else if(t.id==='orientation')o.orientation=t.value;
    else if(t.id==='normalize')o.normalize=t.checked;
    else if(t.id==='imgDpi')o.imgDpi=Number(t.value);
    else if(t.id==='splitMethod'){o.splitMethod=t.value;rerenderOptions()}
    else if(t.id==='gap'){o.gap=num(t.value,0,40,8);t.value=o.gap}
    else if(t.id==='margin'){o.margin=num(t.value,0,40,12);t.value=o.margin}
    else if(t.id==='splitN'){o.splitN=num(t.value,1,999,1);t.value=o.splitN;updateSplitHint()}
    else if(t.id==='photoPage')o.photoPage=t.value;
    else if(t.id==='photoSize')o.photoSize=t.value;
    else if(t.id==='photoStrip'){o.photoStrip=t.checked;rerenderOptions()}
    else return;
    onChange(t.name||t.id);
  };
  box.oninput=e=>{
    const t=e.target;
    if(t.id==='splitRanges'){o.splitRanges=t.value;updateSplitHint();onChange('split')}
    else if(t.id==='splitN'&&t.value!==''){o.splitN=num(t.value,1,999,1);updateSplitHint();onChange('split')}
  };
  function updateSplitHint(){
    const h=box.querySelector('#splitHint');if(!h)return;
    const sum=splitSummary(o,keptCount());
    h.textContent=sum.text+(o.splitMethod==='ranges'&&sum.ok?' 用分號分開每一份；同一份裡可以用逗號和連字號。':'');
    h.classList.toggle('hint-warn',!sum.ok);
  }
}
