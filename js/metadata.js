import {$,toast,bindDrop,setDropFileState,download} from './core.js';

// Remove the document-information dictionary entries, the XMP metadata stream (often holds the
// author and authoring tool) and per-page metadata / application private data.
export async function cleanMetadata(bytes){
  const pdf=await PDFLib.PDFDocument.load(bytes,{updateMetadata:false}),{PDFName,PDFRef}=PDFLib,removed=[];
  // Drop the entry and the object itself; pdf-lib would otherwise still write the orphaned stream.
  const drop=(dict,key)=>{const raw=dict.get(PDFName.of(key));dict.delete(PDFName.of(key));if(raw instanceof PDFRef)pdf.context.delete(raw)};
  const info=pdf.getInfoDict();
  for(const key of info.keys()){info.delete(key);removed.push(key.asString().slice(1))}
  if(pdf.catalog.has(PDFName.of('Metadata'))){drop(pdf.catalog,'Metadata');removed.push('XMP')}
  let pageData=0;
  for(const page of pdf.getPages())for(const key of ['Metadata','PieceInfo'])if(page.node.has(PDFName.of(key))){drop(page.node,key);pageData++}
  if(pageData)removed.push(`頁面資料 ${pageData} 筆`);
  return {bytes:await pdf.save({useObjectStreams:true}),removed};
}

export function renderMetadata(ctx){
 $('#panel').innerHTML=`<h2 class="text-xl font-bold">PDF Metadata 清除</h2><p class="mt-1 text-sm text-slate-500">移除文件資訊（作者、標題、主旨、關鍵字、建立 / 修改者與日期）與 XMP 中繼資料。</p><div id="metaDrop" class="drop mt-5 cursor-pointer rounded-2xl p-8 text-center"></div><div id="metaInfo" class="mt-4 hidden rounded-xl border bg-slate-50 p-4 text-sm"></div><button id="metaGo" class="mt-5 rounded-lg bg-blue-600 px-5 py-2.5 text-white">清除 Metadata 並下載</button>`;
 let file=null;
 bindDrop('metaDrop',async f=>{file=f[0];setDropFileState('metaDrop',file,'application/pdf');try{const pdf=await PDFLib.PDFDocument.load(await file.arrayBuffer(),{updateMetadata:false}),xmp=pdf.catalog.has(PDFLib.PDFName.of('Metadata'));$('#metaInfo').classList.remove('hidden');$('#metaInfo').innerHTML=`原檔案：<b>${ctx.esc(file.name)}</b><br>作者：${ctx.esc(pdf.getAuthor()||'—')}　標題：${ctx.esc(pdf.getTitle()||'—')}　主旨：${ctx.esc(pdf.getSubject()||'—')}<br>建立程式：${ctx.esc(pdf.getCreator()||'—')}　PDF 產生器：${ctx.esc(pdf.getProducer()||'—')}　XMP 中繼資料：${xmp?'有':'無'}`}catch(e){toast('讀取失敗：'+e.message)}},'application/pdf',false);
 $('#metaGo').onclick=async()=>{if(!file)return toast('請先選擇 PDF');try{const {bytes,removed}=await cleanMetadata(await file.arrayBuffer());download(new Blob([bytes],{type:'application/pdf'}),file.name.replace(/\.pdf$/i,'')+'_clean.pdf');toast(removed.length?`已清除：${removed.join('、')}`:'這份 PDF 沒有可清除的 Metadata')}catch(e){toast('處理失敗：'+e.message)}};
}
