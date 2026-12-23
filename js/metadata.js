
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
