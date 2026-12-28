import {state,esc,toast,openPdf,closePdf,humanError} from './core.js';
import {icon} from './icons.js';
import {OP_TYPES,OP_LABELS,OP_HINTS,SCOPED,newOp,opSummary,opProblem,scopeIndices} from './ops.js';
import {PAGE_NUMBER_FORMATS,PAGE_NUMBER_POSITIONS} from './pagenum.js';
import {WATERMARK_POSITIONS,STAMP_SHAPES,localDate,readPresets,presetToSettings,savePreset,deletePreset,makeText,makeStamp,watermarkSize,watermarkPoint,pagePosCount} from './watermark.js';
import {PAPER} from './size.js';
import {CROP_RATIOS,marginsToRect,rectToMargins,fitRatio,dragRect,drawRect} from './crop.js';
import {previewPage} from './pipeline.js';

// 加工: the list of optional steps, the 新增加工 menu, and the editor (settings + live preview).

let panel=null,globalBound=false;

export function renderOpsPanel(box,opts){
  panel={box,...opts};
  draw();
  if(state.pendingAddOp){state.pendingAddOp=false;setMenu(true,true)}
}

function changed(){draw();panel?.onChange?.()}

function draw(){
  const {box,context,applies}=panel,{ids}=context(),remaining=OP_TYPES.filter(t=>!state.ops[t]);
  const onCount=state.opsOrder.filter(t=>state.ops[t]?.on).length;
  box.innerHTML=`<div class="panel-title"><h3 id="opsTitle">加工</h3><span class="chip">${state.opsOrder.length?`${onCount} 項開啟`:'選用'}</span></div>
    ${applies?'':'<p class="hint hint-warn">目前的輸出格式不會套用加工：文字和內嵌圖片取的是原始內容。</p>'}
    ${state.opsOrder.length?`<div class="op-list">${state.opsOrder.map(t=>row(t,ids)).join('')}</div>`:'<p class="hint">需要時再加：頁碼、浮水印、統一紙張大小、裁切，或清除文件資訊。</p>'}
    ${remaining.length?`<div class="add-op-wrap"><button id="addOp" class="add-op" type="button" aria-haspopup="true" aria-expanded="false">${icon('plus',16)}新增加工</button>
      <div id="opMenu" class="op-menu" role="menu" hidden>${remaining.map(t=>`<button type="button" role="menuitem" data-add="${t}"><b>${OP_LABELS[t]}</b><small>${OP_HINTS[t]}</small></button>`).join('')}</div></div>`:''}`;
  box.onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.dataset.toggle){const op=state.ops[b.dataset.toggle];if(op){op.on=!op.on;changed();focusIn(`[data-toggle="${b.dataset.toggle}"]`)}return}
    if(b.dataset.edit){openEditor(b.dataset.edit,false);return}
    if(b.dataset.remove){removeOp(b.dataset.remove);return}
    if(b.id==='addOp'){e.stopPropagation();setMenu(box.querySelector('#opMenu')?.hidden);return}
    if(b.dataset.add){setMenu(false);addOp(b.dataset.add)}
  };
  if(!globalBound){
    globalBound=true;
    document.addEventListener('click',e=>{if(!e.target.closest?.('.add-op-wrap'))setMenu(false)});
    document.addEventListener('keydown',e=>{if(e.key==='Escape')setMenu(false)});
  }
}

function row(t,ids){
  const op=state.ops[t],problem=op.on?opProblem(t,op.settings):'';
  return `<div class="op-row${op.on?'':' off'}" data-op="${t}">
    <button class="switch" type="button" role="switch" aria-checked="${op.on}" aria-label="${OP_LABELS[t]}" title="${op.on?'已開啟，按一下關閉':'已關閉，按一下開啟'}" data-toggle="${t}"></button>
    <div class="op-text"><div class="op-name">${OP_LABELS[t]}</div><div class="op-summary">${esc(op.on?opSummary(t,op.settings,ids):'已關閉，輸出時不套用')}</div>${problem?`<div class="op-problem">${esc(problem)}</div>`:''}</div>
    ${t==='meta'?`<button class="btn btn-ghost btn-icon btn-sm" type="button" data-remove="${t}" aria-label="移除${OP_LABELS[t]}" title="移除">${icon('x',16)}</button>`:`<button class="btn btn-secondary btn-sm" type="button" data-edit="${t}">編輯</button>`}
  </div>`;
}

function focusIn(sel){panel?.box?.querySelector(sel)?.focus()}

function setMenu(open,focus=false){
  const box=panel?.box,menu=box?.querySelector('#opMenu'),btn=box?.querySelector('#addOp');
  if(!menu||!btn||!box.isConnected)return;
  menu.hidden=!open;btn.setAttribute('aria-expanded',String(!!open));
  if(open&&focus){btn.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});menu.querySelector('button')?.focus({preventScroll:true})}
}

function addOp(type){
  if(state.ops[type])return openEditor(type,false);
  if(type==='meta'){
    state.ops.meta=newOp('meta');state.opsOrder.push('meta');changed();
    toast('已加入「清除文件資訊」：下載的檔案會移除作者、標題、建立程式等資訊');
    return;
  }
  openEditor(type,true);
}

function removeOp(type){
  delete state.ops[type];
  state.opsOrder=state.opsOrder.filter(t=>t!==type);
  changed();
  toast(`已移除「${OP_LABELS[type]}」`);
  focusIn('#addOp');
}

// ---------- form pieces ----------
const label=(list,v)=>(list.find(x=>x[0]===v)||[,''])[1];
const seg=(name,list,value,cols=list.length)=>`<div class="seg" role="radiogroup" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${list.map(([v,text,disabled])=>`<label><input class="vh" type="radio" name="${name}" value="${v}"${String(v)===String(value)?' checked':''}${disabled?' disabled':''}><span>${text}</span></label>`).join('')}</div>`;
const spots=(name,list,value)=>`<div class="spots" role="radiogroup" aria-label="位置">${list.map(([v,text])=>`<label title="${text}"><input class="vh" type="radio" name="${name}" value="${v}" aria-label="${text}"${v===value?' checked':''}><span></span></label>`).join('')}</div>`;
const num=(name,value,{min,max,step=1,unit='',text})=>`<label class="field">${text}<span class="unit-input"><input name="${name}" type="number" inputmode="decimal" min="${min}" max="${max}" step="${step}" value="${value}" data-num>${unit?`<span>${unit}</span>`:''}</span></label>`;
const RANGE_TEXT={imageWidth:v=>`頁寬的 ${v}%`,opacity:v=>`${v}%`,rotate:v=>`${v}°`};
const range=(name,value,{min,max,step=1,text,pct=false})=>`<label class="field"><span class="range-label">${text}<output id="out-${name}">${RANGE_TEXT[name](value)}</output></span><input type="range" name="${name}" min="${min}" max="${max}" step="${step}" value="${value}"${pct?' data-pct':''}></label>`;
const select=(name,list,value)=>`<select name="${name}">${list.map(([v,text])=>`<option value="${v}"${v===value?' selected':''}>${esc(text)}</option>`).join('')}</select>`;

function scopeHtml(type,s,ctx){
  if(!SCOPED.has(type))return '';
  const n=ctx.selectedIds.length,chosen=s.scope==='selected',count=chosen?s.ids.filter(id=>ctx.ids.includes(id)).length:0;
  const same=chosen&&n===s.ids.length&&ctx.selectedIds.every(id=>s.ids.includes(id));
  const selText=chosen?`指定的 ${count} 頁`:n?`選取的 ${n} 頁`:'選取的頁面';
  return `<fieldset class="field"><legend>套用到</legend>${seg('scope',[['all','全部頁面'],['selected',selText,!chosen&&!n]],s.scope,2)}
    ${!chosen&&!n?'<p class="hint">只想套用在部分頁面：先關掉這個視窗，點選要套用的頁面，再回來選「選取的頁面」。</p>':''}
    ${chosen&&!count?'<p class="hint hint-warn">指定的頁面已刪除或排除，目前不會套用到任何頁面。</p>':''}
    ${chosen&&n&&!same?`<button id="useSel" class="btn btn-ghost btn-sm" type="button">改成目前選取的 ${n} 頁</button>`:''}
  </fieldset>`;
}

function pagenumHtml(s){
  return `<fieldset class="field"><legend>位置</legend><div class="spots-row spots-6">${spots('pos',PAGE_NUMBER_POSITIONS,s.pos)}<span class="spot-label" id="posLabel">${label(PAGE_NUMBER_POSITIONS,s.pos)}</span></div></fieldset>
    <label class="field">樣式${select('fmt',PAGE_NUMBER_FORMATS,s.fmt)}</label>
    <div class="field-row">${num('start',s.start,{min:0,max:9999,text:'從幾號開始'})}${num('size',s.size,{min:6,max:48,unit:'pt',text:'字級'})}</div>
    <label class="check"><input type="checkbox" name="skipFirst"${s.skipFirst?' checked':''}>第 1 頁不加頁碼（例如封面），後面的頁碼照常計算</label>
    <p class="hint">頁碼依輸出的順序計算，排除的頁面不算在內。</p>`;
}

const wmPosText=s=>s.pos==='custom'?'自訂位置':label(WATERMARK_POSITIONS,s.pos);

function watermarkHtml(s,ui){
  let body='';
  if(s.type==='text')body=`<label class="field">文字<input class="input" name="text" value="${esc(s.text)}" maxlength="80" autocomplete="off"></label>
    <div class="field-row"><label class="field">顏色<input type="color" name="textColor" value="${esc(s.textColor)}"></label>${num('size',s.size,{min:8,max:200,unit:'pt',text:'字級'})}</div>`;
  else if(s.type==='image')body=`<div class="field"><span>圖片</span><div class="file-row"><label class="btn btn-secondary file-btn"><input id="wmImage" class="vh" type="file" accept="image/png,image/jpeg">${s.imageBytes?'更換圖片…':'選擇圖片…'}</label><span class="file-name">${s.imageName?esc(s.imageName):'尚未選擇'}</span></div><p class="hint">PNG 或 JPG；透明背景的 PNG 效果最好。</p></div>
    ${range('imageWidth',s.imageWidth,{min:5,max:100,text:'寬度'})}`;
  else body=`<label class="field">章面文字<input class="input" name="stamp" value="${esc(s.stamp)}" maxlength="20" autocomplete="off"></label>
    <div class="field-row"><label class="field">日期<input class="input" type="date" name="date" value="${esc(s.date||localDate())}"></label><label class="field">日期下方文字<input class="input" name="after" value="${esc(s.after)}" maxlength="30" placeholder="可留空" autocomplete="off"></label></div>
    <label class="field">外框${select('shape',STAMP_SHAPES,s.shape)}</label>
    <div class="field-row"><label class="field">文字顏色<input type="color" name="stampTextColor" value="${esc(s.stampTextColor)}"></label><label class="field">框線顏色<input type="color" name="stampBorderColor" value="${esc(s.stampBorderColor)}"></label></div>
    <div class="field-row">${num('size',s.size,{min:16,max:200,unit:'pt',text:'大小'})}${num('border',s.border,{min:0,max:12,step:0.5,unit:'pt',text:'框線粗細'})}</div>
    <details class="adv" data-key="gaps"><summary>行距</summary><div><div class="field-row">${num('g1',s.g1,{min:0,max:60,unit:'pt',text:'章面文字與日期'})}${num('g2',s.g2,{min:0,max:60,unit:'pt',text:'日期與下方文字'})}</div></div></details>`;
  const own=pagePosCount(s);
  return `<fieldset class="field"><legend>類型</legend>${seg('type',[['text','文字'],['image','圖片'],['date','日期章']],s.type)}</fieldset>
    ${body}
    <fieldset class="field"><legend>位置</legend><div class="spots-row">${spots('pos',WATERMARK_POSITIONS,s.pos)}<span class="spot-label" id="posLabel">${wmPosText(s)}</span></div>
      <p class="hint">也可以直接在預覽上拖曳浮水印，或點一下要放的地方。</p>
      <label class="check"><input type="checkbox" id="wmOnlyThis"${ui.onlyThis?' checked':''}>拖曳時只調整預覽中的這一頁</label>
      ${own?`<div class="quick-row"><span>已個別調整 ${own} 頁</span><button type="button" class="btn btn-ghost btn-sm" id="wmClearPages">全部改回統一位置</button></div>`:''}
    </fieldset>
    ${range('opacity',Math.round((Number(s.opacity)||0)*100),{min:5,max:100,text:'不透明度',pct:true})}
    ${range('rotate',Number(s.rotate)||0,{min:-90,max:90,step:5,text:'旋轉'})}
    ${presetsHtml()}`;
}

function presetsHtml(){
  const names=Object.keys(readPresets());
  return `<details class="adv" data-key="presets"><summary>已存的樣式${names.length?`（${names.length}）`:''}</summary><div>
    ${names.length?`<div class="preset-row"><select id="presetSel" class="input" aria-label="已存的樣式">${names.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('')}</select><button id="presetApply" class="btn btn-secondary btn-sm" type="button">套用</button><button id="presetDel" class="btn btn-ghost btn-sm" type="button">刪除</button></div>`:'<p class="hint">還沒有存過樣式。</p>'}
    <div class="preset-row"><input id="presetName" class="input" maxlength="30" placeholder="名稱，例如：機密文件" aria-label="樣式名稱" autocomplete="off"><button id="presetSave" class="btn btn-secondary btn-sm" type="button">儲存目前樣式</button></div>
    <p class="hint">樣式存在這台裝置的瀏覽器裡。圖片浮水印只存設定，不存圖片；個別頁面的位置不存。</p>
  </div></details>`;
}

// See cutsOff in ops.js.
const CUT_NOTE='<p class="hint hint-warn">裁掉的部分只是看不到，內容還在檔案裡。要真的去掉，請在「輸出」把「檔案大小」選「平衡」或「最小」。</p>';
function sizeHtml(s){
  return `<fieldset class="field"><legend>紙張</legend>${seg('paper',Object.keys(PAPER).map(k=>[k,k]),s.paper)}</fieldset>
    <fieldset class="field"><legend>方向</legend>${seg('orientation',[['auto','跟著頁面'],['portrait','直向'],['landscape','橫向']],s.orientation)}</fieldset>
    <fieldset class="field"><legend>放進紙張的方式</legend>${seg('mode',[['contain','完整放入'],['cover','填滿紙張']],s.mode)}
      <p class="hint">${s.mode==='cover'?'填滿紙張：不留白，但超出紙張的邊緣會被裁掉。':'完整放入：內容不裁切；比例不同時，上下或左右會留白。'}</p>${s.mode==='cover'?CUT_NOTE:''}</fieldset>`;
}

function cropHtml(s,ui){
  return `<fieldset class="field"><legend>比例</legend>${seg('ratio',CROP_RATIOS,s.ratio||'free',3)}</fieldset>
    <div class="field-row">${num('top',s.top,{min:0,max:500,step:0.1,unit:'mm',text:'上'})}${num('bottom',s.bottom,{min:0,max:500,step:0.1,unit:'mm',text:'下'})}${num('left',s.left,{min:0,max:500,step:0.1,unit:'mm',text:'左'})}${num('right',s.right,{min:0,max:500,step:0.1,unit:'mm',text:'右'})}</div>
    <div class="quick-row"><span>四邊一起設：</span>${[0,5,10,20].map(v=>`<button type="button" class="btn btn-secondary btn-sm" data-all="${v}">${v} mm</button>`).join('')}</div>
    <label class="check"><input type="checkbox" id="cropResult"${ui.cropResult?' checked':''}>預覽裁切後的樣子</label>
    <p class="hint">在預覽上拖曳框線或四角調整範圍，拖曳框內可以移動，在框外拖曳可以重畫。以頁面目前看到的方向為準，每邊最多裁到只剩頁面的 10%。</p>
    ${CUT_NOTE}`;
}

const FORMS={pagenum:pagenumHtml,watermark:watermarkHtml,size:sizeHtml,crop:cropHtml};
const MARGIN_KEYS=['top','right','bottom','left'];

// Settings that suit each watermark type; used when switching type if the user has not changed them.
const WM_TYPE_LOOK={text:{rotate:-45,opacity:0.22,pos:'center'},image:{rotate:0,opacity:0.3,pos:'center'},date:{rotate:0,opacity:0.9,pos:'top-right'}};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));

// ---------- editor ----------
function openEditor(type,isNew){
  if(!FORMS[type])return;
  const existing=state.ops[type],base=isNew?newOp(type).settings:existing.settings;
  const draft={...base,ids:[...(base.ids||[])]},wasOff=!isNew&&!existing.on;
  if(type==='watermark')draft.pagePos={...(base.pagePos||{})};
  const ui={onlyThis:false,cropResult:false};
  const pv={index:0,token:0,timer:0,geom:null};
  pv.index=startIndex(type,draft,panel.context());

  const d=document.createElement('dialog');
  d.className='editor';
  d.setAttribute('aria-labelledby','editorTitle');
  d.innerHTML=`<div class="editor-shell">
    <div class="editor-head"><h3 id="editorTitle">${isNew?'新增':'編輯'}：${OP_LABELS[type]}</h3><button class="btn btn-ghost btn-icon" type="button" data-close aria-label="關閉">${icon('x')}</button></div>
    <div class="editor-body">
      <div class="editor-preview">
        <div class="preview-stage"><div class="pv-wrap"><canvas id="pvCanvas" role="img" aria-label="預覽"></canvas><div id="pvOverlay" class="pv-overlay"></div></div><span id="pvBusy" class="preview-busy" hidden>更新預覽中…</span></div>
        <div class="preview-nav"><button id="pvPrev" class="btn btn-secondary btn-icon btn-sm" type="button" aria-label="上一頁">${icon('chevLeft')}</button><span id="pvLabel"></span><button id="pvNext" class="btn btn-secondary btn-icon btn-sm" type="button" aria-label="下一頁">${icon('chevRight')}</button></div>
        <p id="pvNote" class="hint" hidden></p>
      </div>
      <form id="opForm" class="editor-form" novalidate></form>
    </div>
    <div class="editor-foot">
      ${isNew?'':`<button id="opRemove" class="btn btn-danger" type="button">${icon('trash',16)}移除這項加工</button>`}
      <span class="spacer"></span>
      <span id="opWarn" class="op-problem" aria-live="polite"></span>
      <button id="opCancel" class="btn btn-secondary" type="button">取消</button>
      <button id="opDone" class="btn btn-primary" type="button">${isNew?'加入':'完成'}</button>
    </div>
  </div>`;
  const $d=sel=>d.querySelector(sel),form=$d('#opForm'),canvas=$d('#pvCanvas'),overlay=$d('#pvOverlay');
  const pageId=()=>panel.context().pages[pv.index]?.id;

  function renderForm(){
    const open=new Set([...form.querySelectorAll('details[open]')].map(x=>x.dataset.key));
    form.innerHTML=FORMS[type](draft,ui)+scopeHtml(type,draft,panel.context())+(wasOff?'<p class="hint">這項加工目前是關閉的；按「完成」會同時開啟它。</p>':'');
    form.querySelectorAll('details[data-key]').forEach(x=>{if(open.has(x.dataset.key))x.open=true});
    updateWarn();
  }
  function updateWarn(){
    const p=opProblem(type,draft);
    $d('#opWarn').textContent=p;
    $d('#opDone').disabled=!!p;
  }
  function setCropFields(m){for(const k of MARGIN_KEYS){const i=form.querySelector(`input[name="${k}"]`);if(i&&document.activeElement!==i)i.value=m[k]}}

  function onField(e){
    const t=e.target;
    if(!t.name||t.type==='file')return;
    if(t.type==='radio'&&e.type!=='change')return;
    let v;
    if(t.type==='checkbox')v=t.checked;
    else if(t.dataset.num!==undefined){
      if(t.value==='')return;
      v=Number(t.value);
      if(!Number.isFinite(v))return;
      v=Math.min(Number(t.max),Math.max(Number(t.min),v));
      if(e.type==='change')t.value=v;
    }
    else if(t.type==='range'){v=Number(t.value);const out=form.querySelector('#out-'+t.name);if(out)out.textContent=RANGE_TEXT[t.name](v);if(t.dataset.pct!==undefined)v/=100}
    else v=t.value;
    if(t.name==='type'){
      const look=WM_TYPE_LOOK[draft.type],next=WM_TYPE_LOOK[v];
      if(look&&next&&['rotate','opacity','pos'].every(k=>draft[k]===look[k]))Object.assign(draft,next);
      draft.type=v;renderForm();
    }else if(t.name==='scope'){
      draft.scope=v;
      if(v==='selected'&&!draft.ids.length)draft.ids=[...panel.context().selectedIds];
      renderForm();
    }else if(t.name==='ratio'){
      draft.ratio=v;
      if(v!=='free'&&pv.geom){const g=pv.geom;Object.assign(draft,rectToMargins(g.W,g.H,fitRatio(marginsToRect(g.W,g.H,draft),v)));setCropFields(draft)}
    }else{
      draft[t.name]=v;
      if(t.name==='pos'){const l=form.querySelector('#posLabel');if(l)l.textContent=type==='pagenum'?label(PAGE_NUMBER_POSITIONS,v):wmPosText(draft)}
      if(t.name==='mode')renderForm();
      // Typing a margin frees the ratio.
      if(type==='crop'&&MARGIN_KEYS.includes(t.name)&&(draft.ratio||'free')!=='free'){draft.ratio='free';const f=form.querySelector('input[name="ratio"][value="free"]');if(f)f.checked=true}
    }
    updateWarn();
    drawOverlay();
    if(!(type==='crop'&&!ui.cropResult))schedule();
  }
  form.addEventListener('input',onField);
  form.addEventListener('change',onField);
  form.addEventListener('change',async e=>{
    const t=e.target;
    if(t.id==='wmOnlyThis'){ui.onlyThis=t.checked;return}
    if(t.id==='cropResult'){ui.cropResult=t.checked;drawOverlay();schedule(0);return}
    if(t.id!=='wmImage')return;
    const f=t.files?.[0];
    if(!f)return;
    if(!/^image\/(png|jpeg)$/.test(f.type)){toast('浮水印圖片只支援 PNG 或 JPG',{kind:'error'});return}
    try{
      const bytes=new Uint8Array(await f.arrayBuffer()),bmp=await createImageBitmap(f),ratio=bmp.height/bmp.width;
      bmp.close?.();
      Object.assign(draft,{imageBytes:bytes,imageType:f.type,imageName:f.name,imageRatio:ratio});
      renderForm();drawOverlay();schedule(0);
    }catch(err){console.warn(err);toast('無法讀取這張圖片，請換一張 PNG 或 JPG',{kind:'error'})}
  });
  form.addEventListener('submit',e=>e.preventDefault());
  form.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.dataset.all!==undefined){const v=Number(b.dataset.all);Object.assign(draft,{top:v,right:v,bottom:v,left:v,ratio:'free'});renderForm();drawOverlay();if(ui.cropResult)schedule(0);return}
    if(b.id==='useSel'){draft.ids=[...panel.context().selectedIds];renderForm();schedule(0);return}
    if(b.id==='wmClearPages'){draft.pagePos={};renderForm();drawOverlay();schedule(0);return}
    if(b.id==='presetApply'){
      const name=form.querySelector('#presetSel')?.value,data=readPresets()[name];
      if(!data)return;
      Object.assign(draft,presetToSettings(data));
      renderForm();drawOverlay();schedule(0);toast(`已套用樣式「${name}」`);return;
    }
    if(b.id==='presetDel'){
      const name=form.querySelector('#presetSel')?.value;
      if(!name)return;
      deletePreset(name);renderForm();toast(`已刪除樣式「${name}」`);return;
    }
    if(b.id==='presetSave'){
      const input=form.querySelector('#presetName'),name=input?.value.trim();
      if(!name){toast('請先輸入樣式名稱');input?.focus();return}
      if(!savePreset(name,draft)){toast('無法儲存樣式（瀏覽器不允許儲存資料）',{kind:'error'});return}
      renderForm();
      const det=form.querySelector('details[data-key="presets"]');if(det)det.open=true;
      toast(`已儲存樣式「${name}」`);
    }
  });

  // ----- what can be dragged on the preview: the watermark, or the crop box -----
  function wmGeometry(){
    const g=pv.geom;
    if(!g||opProblem('watermark',draft))return null;
    const art=draft.type==='image'?null:draft.type==='date'?makeStamp(draft):makeText(draft);
    const {w,h}=watermarkSize(draft,g.W,art);
    return {w,h,...watermarkPoint(draft,g.W,g.H,w,h,pageId())};
  }
  function placeWm(x,y,wm){
    const b=overlay.querySelector('#wmBox'),k=pv.geom?.k;
    if(!b||!k)return;
    Object.assign(b.style,{left:`${(x-wm.w/2)*k}px`,top:`${(y-wm.h/2)*k}px`,width:`${wm.w*k}px`,height:`${wm.h*k}px`,transform:`rotate(${Number(draft.rotate)||0}deg)`});
  }
  function placeCrop(r){
    const b=overlay.querySelector('#cropBox'),k=pv.geom?.k;
    if(!b||!k)return;
    Object.assign(b.style,{left:`${r.x*k}px`,top:`${r.y*k}px`,width:`${r.w*k}px`,height:`${r.h*k}px`});
    b.classList.toggle('locked',(draft.ratio||'free')!=='free');
  }
  function drawOverlay(){
    overlay.className='pv-overlay';
    overlay.innerHTML='';
    const g=pv.geom;
    if(!g)return;
    if(type==='watermark'){
      const wm=wmGeometry();
      if(!wm)return;
      overlay.classList.add('interactive');
      overlay.innerHTML='<div id="wmBox" class="wm-box" tabindex="0" role="button" aria-label="浮水印位置：拖曳或用方向鍵移動"></div>';
      placeWm(wm.x,wm.y,wm);
    }else if(type==='crop'&&!ui.cropResult){
      overlay.classList.add('interactive');
      overlay.innerHTML=`<div id="cropBox" class="crop-box">${['n','s','e','w','nw','ne','sw','se'].map(h=>`<span class="h h-${h}" data-h="${h}"></span>`).join('')}</div>`;
      placeCrop(marginsToRect(g.W,g.H,draft));
    }
  }
  function commitWm(x,y){
    const g=pv.geom,at=[clamp(x/g.W,0,1),clamp(y/g.H,0,1)];
    if(ui.onlyThis){const id=pageId();if(id)draft.pagePos={...draft.pagePos,[id]:at}}
    else Object.assign(draft,{pos:'custom',cx:at[0],cy:at[1]});
    renderForm();drawOverlay();schedule(0);
  }
  function commitCrop(r){
    const g=pv.geom;
    Object.assign(draft,rectToMargins(g.W,g.H,r));
    setCropFields(draft);
    if(ui.cropResult)schedule(0);
  }
  overlay.addEventListener('pointerdown',e=>{
    const g=pv.geom;
    if(!g||!overlay.classList.contains('interactive')||e.button>0)return;
    e.preventDefault();
    const box=overlay.getBoundingClientRect(),at=ev=>({x:(ev.clientX-box.left)/g.k,y:(ev.clientY-box.top)/g.k}),p0=at(e);
    let moved=false,move,end;
    if(type==='watermark'){
      const wm=wmGeometry();
      if(!wm)return;
      const jump=!e.target.closest('#wmBox'),sx=jump?p0.x:wm.x,sy=jump?p0.y:wm.y;
      let x=sx,y=sy;
      overlay.classList.add('dragging');
      placeWm(x,y,wm);
      move=ev=>{const p=at(ev);x=clamp(sx+p.x-p0.x,0,g.W);y=clamp(sy+p.y-p0.y,0,g.H);moved=true;placeWm(x,y,wm)};
      end=()=>{overlay.classList.remove('dragging');if(moved||jump)commitWm(x,y)};
    }else{
      const h=e.target.closest('[data-h]')?.dataset.h||(e.target.closest('#cropBox')?'move':'draw'),start=marginsToRect(g.W,g.H,draft);
      let r=start;
      move=ev=>{const p=at(ev);r=h==='draw'?drawRect(p0,p,g.W,g.H,draft.ratio):dragRect(start,h,p.x-p0.x,p.y-p0.y,g.W,g.H,draft.ratio);moved=true;placeCrop(r);setCropFields(rectToMargins(g.W,g.H,r))};
      end=()=>{if(moved)commitCrop(r)};
    }
    overlay.setPointerCapture?.(e.pointerId);
    const up=()=>{overlay.removeEventListener('pointermove',move);overlay.removeEventListener('pointerup',up);overlay.removeEventListener('pointercancel',up);end()};
    overlay.addEventListener('pointermove',move);
    overlay.addEventListener('pointerup',up);
    overlay.addEventListener('pointercancel',up);
  });
  overlay.addEventListener('keydown',e=>{
    if(e.target.id!=='wmBox')return;
    const step=e.shiftKey?0.05:0.01,dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(!dir)return;
    e.preventDefault();
    const wm=wmGeometry(),g=pv.geom;
    if(!wm)return;
    commitWm(clamp(wm.x+dir[0]*step*g.W,0,g.W),clamp(wm.y+dir[1]*step*g.H,0,g.H));
    overlay.querySelector('#wmBox')?.focus();
  });

  // ----- preview -----
  function schedule(delay=220){clearTimeout(pv.timer);pv.timer=setTimeout(renderPreview,delay)}
  async function renderPreview(){
    const token=++pv.token,ctx=panel.context(),pages=ctx.pages,busy=$d('#pvBusy'),note=$d('#pvNote');
    if(!pages.length){$d('#pvLabel').textContent='沒有要輸出的頁面';note.hidden=true;return}
    pv.index=Math.min(Math.max(0,pv.index),pages.length-1);
    $d('#pvLabel').textContent=`第 ${pv.index+1} / ${pages.length} 頁`;
    $d('#pvPrev').disabled=pv.index<=0;$d('#pvNext').disabled=pv.index>=pages.length-1;
    const only=scopeIndices(type,draft,ctx.ids),outside=only&&!only.includes(pv.index);
    note.hidden=!outside;note.classList.remove('hint-warn');
    if(outside)note.textContent=type==='pagenum'&&draft.skipFirst&&pv.index===0?'第 1 頁設定為不加頁碼。':'這一頁不在套用範圍內，所以沒有變化。';
    busy.hidden=false;
    try{
      // The crop box is drawn on the page before cropping; everything else shows the result.
      const boxMode=type==='crop'&&!ui.cropResult,ops=boxMode?{}:{...state.ops,[type]:{on:true,settings:{...draft}}};
      const bytes=await previewPage(pages[pv.index],ops,{index:pv.index,total:pages.length,ids:ctx.ids,normalize:ctx.normalize,photo:ctx.photo});
      if(token!==pv.token)return;
      const doc=await openPdf(bytes.slice());
      try{
        const page=await doc.getPage(1);
        if(token!==pv.token)return;
        const base=page.getViewport({scale:1}),stage=canvas.closest('.preview-stage');
        // Stacked layouts keep the preview pinned above the settings (see styles.css), so it is smaller there.
        const pinned=window.innerWidth<900&&window.innerHeight>=600,share=pinned?0.36:window.innerWidth<=640?0.42:0.58;
        const maxW=Math.max(160,stage.clientWidth-16),maxH=Math.max(pinned?180:220,Math.min(window.innerHeight*share,600));
        const fit=Math.min(maxW/base.width,maxH/base.height),dpr=Math.min(2,window.devicePixelRatio||1),vp=page.getViewport({scale:fit*dpr});
        const off=document.createElement('canvas');
        off.width=Math.max(1,Math.round(vp.width));off.height=Math.max(1,Math.round(vp.height));
        const g=off.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,off.width,off.height);
        await page.render({canvasContext:g,viewport:vp}).promise;
        page.cleanup?.();
        if(token!==pv.token)return;
        canvas.width=off.width;canvas.height=off.height;canvas.style.width=`${off.width/dpr}px`;
        canvas.getContext('2d').drawImage(off,0,0);
        off.width=off.height=0;
        canvas.dataset.page=String(pv.index+1);
        const shown=canvas.getBoundingClientRect().width||off.width/dpr;
        pv.geom={W:base.width,H:base.height,k:shown/base.width};
        drawOverlay();
      }finally{closePdf(doc)}
    }catch(err){
      if(token!==pv.token)return;
      console.warn(err);
      note.hidden=false;note.classList.add('hint-warn');note.textContent=`無法預覽：${humanError(err)}`;
    }finally{if(token===pv.token)busy.hidden=true}
  }
  $d('#pvPrev').onclick=()=>{pv.index--;schedule(0)};
  $d('#pvNext').onclick=()=>{pv.index++;schedule(0)};

  // ----- close -----
  const close=()=>d.close();
  $d('[data-close]').onclick=close;
  $d('#opCancel').onclick=close;
  $d('#opDone').onclick=()=>{
    const p=opProblem(type,draft);
    if(p){toast(p,{kind:'error'});return}
    if(isNew){state.ops[type]={on:true,settings:draft};if(!state.opsOrder.includes(type))state.opsOrder.push(type)}
    else{state.ops[type].settings=draft;state.ops[type].on=true}
    d.close();
    changed();
    focusIn(`[data-edit="${type}"]`);
    toast(isNew?`已加入「${OP_LABELS[type]}」`:`已更新「${OP_LABELS[type]}」`);
  };
  if(!isNew)$d('#opRemove').onclick=()=>{d.close();removeOp(type)};
  d.addEventListener('close',()=>{clearTimeout(pv.timer);pv.token++;d.remove()},{once:true});

  document.body.append(d);
  renderForm();
  d.showModal();
  schedule(0);
}

// First page shown in the preview: the first page the settings apply to, else the first selected one.
function startIndex(type,s,ctx){
  const only=scopeIndices(type,s,ctx.ids);
  if(only?.length)return only[0];
  const sel=ctx.ids.findIndex(id=>ctx.selectedIds.includes(id));
  return sel>=0?sel:0;
}
