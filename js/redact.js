import {isRedacted} from './notes.js';
import {ownFields,pageFields} from './forms.js';
import {fieldNames} from './forms-pdf.js';

// 遮蔽: black boxes whose content must not be in the download.
//
// A box is a note of its own type ('redact', see notes.js), so moving, undo and turning work as for
// 標註. The rest differs: a page with a box is drawn as a picture with the black in its pixels before
// anything else happens to it (build-pages.js), so every output starts from that picture. What a page
// leaves in other places of a PDF is dealt with where that is made: links and the outline in
// navigation.js, fields in forms-pdf.js, shared fonts and pictures in redact-pdf.js.

// Two choices of the owner (2026-12). Set to false to go back on one.
export const REMOVE_OUTLINE=true;   // any black box: no outline at all, its titles may repeat the text
export const CHECK_RESULT=true;     // open the result again before it is handed over (checkResult)

export const redactedCount=pages=>pages.filter(isRedacted).length;
const sourceKey=f=>f.name+'|'+f.size+'|'+f.lastModified;

// The pages as the download has them: a field that is on a page with a black box is emptied on the
// other pages of that file. `hidden`: {names, pages}, the same object on every other page of the file.
export async function withoutHidden(pages){
  if(!redactedCount(pages))return pages;
  const files=new Map();
  for(const p of pages){
    if(!isRedacted(p))continue;
    const key=sourceKey(p.file),h=files.get(key)||{names:new Set(),pages:new Set()};
    files.set(key,h);
    h.pages.add(p.sourceIndex);
    for(const f of [...await pageFields(p.file,p.sourceIndex),...ownFields(p)])h.names.add(f.name);
    for(const name of await fieldNames(p.file,p.sourceIndex))h.names.add(name);
  }
  return pages.map(p=>!isRedacted(p)&&files.has(sourceKey(p.file))?{...p,hidden:files.get(sourceKey(p.file))}:p);
}

// Copies of a page with a black box that have none themselves (made before the box was drawn, or the
// same file opened twice): their places in the output, from 0.
export function uncoveredCopies(pages){
  const key=p=>sourceKey(p.file)+'|'+p.sourceIndex,black=new Set(pages.filter(isRedacted).map(key));
  return black.size?pages.flatMap((p,i)=>!isRedacted(p)&&black.has(key(p))?[i]:[]):[];
}

// What a page with a black box says and holds besides its picture. `places` as in navigation.js.
// Sheets that also show other pages (多頁一張) are left out: those keep their text and links.
async function restOf(doc,places){
  const out=[];
  for(const sheet of new Set(places.filter(p=>isRedacted(p.page)).map(p=>p.sheet))){
    const on=places.filter(p=>p.sheet===sheet);
    if(!on.every(p=>isRedacted(p.page)))continue;
    const page=await doc.getPage(sheet+1),items=(await page.getTextContent()).items;
    out.push({ids:on.map(p=>p.page.id),text:items.map(t=>t.str||'').join('').replace(/\s+/g,''),marks:(await page.getAnnotations()).length});
    page.cleanup?.();
  }
  return out;
}
const failed=()=>new Error('檢查遮蔽頁時發現還有原來的內容，所以沒有下載。請重新整理網頁再試一次；如果還是一樣，先不要用這個檔案，請回報這個問題');
// Right after the pages are made they must hold no text and nothing to click.
export async function checkPictures(doc,places){
  if((await restOf(doc,places)).some(r=>r.text||r.marks))throw failed();
}
// 加工 can put text on them (page numbers): page id → that text.
export async function addedText(doc,places){
  return new Map((await restOf(doc,places)).flatMap(r=>r.ids.map(id=>[id,r.text])));
}
// The finished file: no more than that text, or none (壓縮 makes pictures of all pages).
export async function checkResult(doc,places,added){
  const sorted=t=>[...t].sort().join('');
  for(const r of await restOf(doc,places))if(r.marks||(r.text&&sorted(r.text)!==sorted(r.ids.map(id=>added.get(id)||'').join(''))))throw failed();
}
