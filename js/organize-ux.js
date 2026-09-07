import {state} from './core.js';

function selectedCount(){return state.selected.size}

function makeGroup(label,ids){
  const group=document.createElement('div');
  group.className='flex flex-wrap items-center gap-1 rounded-lg border bg-slate-50/80 p-1 dark:bg-slate-950/80';
  const title=document.createElement('span');
  title.className='px-1.5 text-[11px] font-semibold text-slate-500';
  title.textContent=label;
  group.append(title);
  ids.forEach(id=>{
    const el=document.getElementById(id);
    if(el)group.append(el);
  });
  return group;
}

function updateActionState(){
  const count=selectedCount();
  ['front','back','rot','mirrorH','mirrorV','mirrorB','mirrorReset','dup','exc'].forEach(id=>{
    const button=document.getElementById(id);
    if(button)button.disabled=count===0;
  });
  const countEl=document.getElementById('count');
  if(countEl)countEl.textContent=String(count);
  const hint=document.getElementById('selectionHint');
  if(hint)hint.textContent=count?'已選取，可直接套用頁面操作':'請先點選頁面';
}

function install(){
  const actions=document.getElementById('actions');
  if(!actions||actions.dataset.uxInstalled)return;
  actions.dataset.uxInstalled='1';

  const selectGroup=makeGroup('選取',[]);
  const all=document.getElementById('all'),inv=document.getElementById('inv');
  if(all)selectGroup.append(all);
  if(inv)selectGroup.append(inv);
  actions.insertBefore(selectGroup,actions.firstChild);

  const groups=[
    makeGroup('排序',['front','back']),
    makeGroup('頁面變形',['rot','mirrorH','mirrorV','mirrorB','mirrorReset']),
    makeGroup('頁面管理',['dup','exc'])
  ];
  const countBox=document.getElementById('count')?.parentElement;
  groups.forEach(group=>actions.insertBefore(group,countBox||null));

  const hint=document.createElement('span');
  hint.id='selectionHint';
  hint.className='text-[11px] text-slate-400';
  if(countBox)countBox.before(hint);

  actions.addEventListener('click',()=>setTimeout(updateActionState,0));
  document.getElementById('pages')?.addEventListener('click',()=>setTimeout(updateActionState,0));
  updateActionState();
}

export function wrapOrganize(renderOrganize){
  return ctx=>{
    renderOrganize(ctx);
    install();
  };
}
