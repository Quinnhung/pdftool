import {toast} from './core.js';

// New versions of the site. public/sw.js stores a new version on this computer; this module asks for one
// when the visitor presses 檢查更新, and moves a window on to it.
// The installed app does not ask by itself. (The browser does now and then, in the background, and that
// cannot be turned off. When the host turns it away, nothing happens.)
const VERSION=__APP_VERSION__;
const sw=import.meta.env.DEV?null:navigator.serviceWorker;
const isInstalled=()=>matchMedia('(display-mode: standalone)').matches;
const windows='BroadcastChannel'in window?new BroadcastChannel('qu-pdf-site'):null;

let newer=''; // the version stored after this window was opened, if any
let used=false; // something was started in this window, so it must not load again by itself
let refresh=()=>{}; // the 說明 window, while it is open
let problem=null; // why a new version could not be stored: {failed:'403 ./file', check: is it the host's check?}

export const markUsed=()=>{used=true};

// The version this computer has; '' while no complete one is stored: the first visit, V4.9.1 and older,
// or files that were lost. Being asked, public/sw.js gets those again.
async function storedVersion(){
  const worker=(await sw.getRegistration().catch(()=>null))?.active;
  if(!worker)return'';
  return new Promise(resolve=>{
    const {port1,port2}=new MessageChannel();
    port1.onmessage=e=>resolve(e.data);
    setTimeout(resolve,1500,'');
    worker.postMessage('version',[port2]);
  });
}

const settled=worker=>new Promise((resolve,reject)=>{
  const look=()=>{
    if(worker.state==='activated')resolve();
    else if(worker.state==='redundant')reject(new Error('The new version could not be stored'));
  };
  worker.addEventListener('statechange',look);look();
});

// → 'latest', 'ready' (stored), 'offline', 'failed', or 'blocked': the host answered with a page of its own,
// usually "are you human". It can do so for some of the files only.
async function check(found){
  let site,next;
  problem=null;
  try{
    site=await fetch('./sw.js',{cache:'no-store'});
    next=/const VERSION = "([^"]+)"/.exec(await site.text())?.[1];
  }catch{return'offline'}
  if(site.status>=500&&!site.headers.has('cf-mitigated'))return'offline'; // out of order
  if(!site.ok||!next)return'blocked';
  if(next!==VERSION)found(next);
  else if(await storedVersion()===VERSION)return'latest';
  try{
    const registration=await sw.register('./sw.js',{scope:'./'});
    await registration.update();
    await settled(registration.installing||registration.waiting||registration.active);
  }catch(e){
    console.warn(e);
    if(next!==VERSION){
      await new Promise(resolve=>setTimeout(resolve,300)); // public/sw.js tells why
      return problem?.check?'blocked':'failed';
    }
  }
  if(next===VERSION)return'latest';
  newer=next;
  return'ready';
}

function switchVersion(){
  try{sessionStorage.setItem('qpdf-updated',newer)}catch{}
  location.reload();
}

// 檢查更新 in the 說明 window. `open`: is a document open in this window?
export function mountUpdate(dialog,open){
  const button=dialog.querySelector('[data-update]'),note=dialog.querySelector('[data-update-note]');
  if(!sw){button.remove();note.remove();return}
  let asked=false,confirming=false,passed=false,site=null;
  // What there is to say, and what the button does next (nothing while something is going on).
  const show=(text,label='檢查更新',action=run)=>{
    note.textContent=text;
    button.textContent=label;
    button.setAttribute('aria-disabled',String(!action));
    button.onclick=()=>action?.();
  };
  const SHOW={
    ready:()=>open()?show(`新版 ${newer} 已經下載好。存好手上的檔案，關掉這個視窗再打開，就是新版。`):show(`新版 ${newer} 已經下載好。`,'換成新版',switchVersion),
    latest:()=>show('已經是最新版。'),
    offline:()=>show('現在連不上網站，沒辦法檢查。不影響使用，之後再檢查就好。'),
    failed:()=>show(`新版沒有下載完成，現在的版本可以繼續用。${problem?`（${problem.failed}）`:''}`,'再試一次'),
    blocked:()=>show('網站要先確認你是真人，才能更新。','打開網站',()=>{
      confirming=true;
      site=window.open('./?online');
      show('在新開的視窗完成確認後，會自動繼續檢查。','再試一次');
    })
  };
  async function run(){
    asked=true;
    show('正在檢查…','檢查更新',null);
    const result=await check(next=>show(`有新版 ${next}，正在下載…`,'檢查更新',null));
    // A file that is still held back after that: confirming again would not help, so say which one it is.
    SHOW[result==='blocked'&&passed&&problem?'failed':result]();
  }
  // Before anything is asked: what this computer has.
  refresh=async()=>{
    const version=await storedVersion();
    if(asked)return;
    if(newer)SHOW.ready();
    else show(version===VERSION?'程式已經存到這台裝置，沒有網路也能用。':'正在把程式存到這台裝置，完成後沒有網路也能用。');
  };
  const confirmed=e=>{
    if(e.data!=='online'||!confirming)return;
    confirming=false;passed=true;
    windows.postMessage('thanks');
    try{site?.close()}catch{}
    run();
  };
  windows?.addEventListener('message',confirmed);
  dialog.addEventListener('close',()=>{refresh=()=>{};windows?.removeEventListener('message',confirmed)},{once:true});
  refresh();
}

// Called once, at the start. `warmedUp`: the page has loaded what it needs to open a file.
export function followUpdates(warmedUp){
  // ?online: this window came from the site itself (public/sw.js), after the host's own page if it had one.
  const url=new URL(location.href),fromSite=url.searchParams.has('online');
  if(fromSite){
    markUsed();
    url.searchParams.delete('online');
    history.replaceState(null,'',url);
    // The window that asked for this one goes on by itself, and this one is not needed any more.
    windows?.addEventListener('message',e=>{if(e.data==='thanks'){window.close();toast('已經連上網站，可以關掉這個視窗。')}});
    windows?.postMessage('online');
  }
  // This window has just moved on. Not twice in a row: while a release is being published, the site can
  // answer with the old and the new version by turns.
  try{
    const updated=sessionStorage.getItem('qpdf-updated');
    sessionStorage.removeItem('qpdf-updated');
    if(updated)markUsed();
    if(updated===VERSION)toast(`已經換成新版 ${VERSION}`);
  }catch{}
  if(!sw){
    // While developing nothing is stored, or changes to the source would not show.
    navigator.serviceWorker?.getRegistrations().then(all=>all.forEach(registration=>registration.unregister()));
    return;
  }
  for(const type of ['pointerdown','keydown','dragenter'])addEventListener(type,markUsed,{capture:true,once:true});
  // Another version is stored now. A window nobody has touched yet starts again with it.
  const moved=version=>{
    newer=version===VERSION?'':version;
    if(newer&&!used)switchVersion();else refresh();
  };
  const fromStore=!!sw.controller&&!fromSite;
  sw.addEventListener('message',e=>{if(e.data?.stored)moved(e.data.stored);else if(e.data?.failed)problem=e.data});
  // In the app, ask the browser not to clear the stored files when the disk gets full.
  if(isInstalled())navigator.storage?.persist?.().catch(()=>{});
  // On a first visit the page comes first: storing the whole site must not slow down opening a file.
  (sw.controller?Promise.resolve():warmedUp).then(async()=>{
    const registration=await sw.register('./sw.js',{scope:'./'});
    // Files that were lost are stored again when public/sw.js is asked. Its message about a new version
    // may also have come before this page was listening.
    const version=await storedVersion();
    if(version&&fromStore)moved(version);
    // A page in a browser tab asks the site for a new version every time; the app only while it has none
    // (coming from V4.9.1, which stored only a part).
    if(!isInstalled()||!version)await registration.update();
  }).catch(error=>console.warn('沒有檢查到新版，或程式沒有存到這台裝置：',error));
}
