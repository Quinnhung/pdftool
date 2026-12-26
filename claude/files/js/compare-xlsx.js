// 差異清單 as an Excel file. An .xlsx is a zip of small XML files; writing them here keeps a whole
// spreadsheet library out of the app.
export const KIND={mod:'修改',add:'新增',del:'刪除'};
export const IGNORED={header:'頁首、頁尾與頁碼',space:'空白與換行',width:'全形與半形',letters:'英文大小寫'};

const HEAD='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN='http://schemas.openxmlformats.org/spreadsheetml/2006/main',REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships',PKG='http://schemas.openxmlformats.org/package/2006';
// Letters XML does not allow are left out; a cell holds at most 32,767 letters.
const CELL=32000;
const cut=(s,n)=>s.length>n?s.slice(0,n).replace(/[\ud800-\udbff]$/,'')+'…':s;
const xml=s=>s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g,'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
// _x000D_ in a cell would be read as a code.
const text=s=>`<t xml:space="preserve">${xml(s.replace(/_(?=x[0-9a-f]{4}_)/gi,'_x005F_'))}</t>`;
const str=(ref,s,style)=>s?`<c r="${ref}" s="${style}" t="inlineStr"><is>${text(cut(s,CELL))}</is></c>`:`<c r="${ref}" s="${style}"/>`;
const num=(ref,n,style)=>`<c r="${ref}" s="${style}"><v>${n}</v></c>`;
const FONT='<rFont val="Microsoft JhengHei"/><family val="2"/>';
const run=(s,look='')=>s?`<r><rPr>${look}<sz val="11"/>${look.includes('strike')?'<color rgb="FFB91C1C"/>':look?'<color rgb="FF15803D"/>':'<color rgb="FF0F172A"/>'}${FONT}</rPr>${text(s)}</r>`:'';
const rich=(ref,c,style)=>`<c r="${ref}" s="${style}" t="inlineStr"><is>${run(c.before)}${run(cut(c.oldText,CELL/3|0),'<strike/>')}${run(cut(c.newText,CELL/3|0),"<u/>")}${run(c.after)}</is></c>`;

// Fonts: 0 normal, 1 bold, 2–4 the three kinds. Order of cell styles is used by number below.
const S={text:1,head:2,num:3,mod:4,add:5,del:6,label:7};
const border='<border><left style="thin"><color rgb="FFCBD5E1"/></left><right style="thin"><color rgb="FFCBD5E1"/></right><top style="thin"><color rgb="FFCBD5E1"/></top><bottom style="thin"><color rgb="FFCBD5E1"/></bottom><diagonal/></border>';
const font=(color,bold)=>`<font>${bold?'<b/>':''}<sz val="11"/><color rgb="FF${color}"/><name val="Microsoft JhengHei"/><family val="2"/></font>`;
const fill=c=>`<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/><bgColor indexed="64"/></patternFill></fill>`;
const xf=(f,b,fi,h)=>`<xf numFmtId="0" fontId="${f}" fillId="${fi}" borderId="${b}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment ${h?`horizontal="${h}" `:''}vertical="top" wrapText="1"/></xf>`;
const STYLES=`${HEAD}<styleSheet xmlns="${MAIN}"><fonts count="5">${font('0F172A')}${font('0F172A',true)}${font('92400E')}${font('166534')}${font('991B1B')}</fonts><fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill('F1F5F9')}${fill('FEF3C7')}${fill('DCFCE7')}${fill('FEE2E2')}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>${border}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${xf(0,1,0)}${xf(1,1,2)}${xf(0,1,0,'center')}${xf(2,1,3)}${xf(3,1,4)}${xf(4,1,5)}${xf(1,1,2)}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

const sheet=(cols,rows,{view='',after=''}={})=>`${HEAD}<worksheet xmlns="${MAIN}">${after?'<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>':''}<sheetViews><sheetView workbookViewId="0">${view}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="16"/><cols>${cols.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.join('')}</sheetData>${after}</worksheet>`;

const pageOf=s=>s.after?`${s.page+1} 之後`:s.page+1;
const cell=(ref,v,style)=>typeof v==='number'?num(ref,v,style):str(ref,v,style);
const stamp=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
export const countKinds=changes=>changes.reduce((n,c)=>(n[c.kind]++,n),{mod:0,add:0,del:0});

// → the files inside the .xlsx: {path: xml}
export function xlsxFiles({changes,oldFile,newFile,ignore,time=new Date()}){
  const COLS=['序號','類型','舊版頁','新版頁','原文（舊版）','改成（新版）','前後文'],L='ABCDEFG';
  const rows=[`<row r="1">${COLS.map((h,i)=>str(L[i]+1,h,S.head)).join('')}</row>`];
  changes.forEach((c,k)=>{
    const r=k+2;
    // Wrapped cells do not grow by themselves in every program, so the height is worked out.
    const wide=s=>[...s].reduce((n,x)=>n+(x.charCodeAt(0)>0x2e7f?2:1.1),0),lines=Math.max(Math.ceil(wide(c.oldText)/30),Math.ceil(wide(c.newText)/30),Math.ceil(wide(c.before+c.oldText+c.newText+c.after)/60),1);
    rows.push(`<row r="${r}" ht="${Math.min(400,lines*16+4)}" customHeight="1">${num('A'+r,c.n,S.num)}${str('B'+r,KIND[c.kind],S[c.kind])}${cell('C'+r,pageOf(c.old),S.num)}${cell('D'+r,pageOf(c.new),S.num)}${str('E'+r,c.oldText,S.text)}${str('F'+r,c.newText,S.text)}${rich('G'+r,c,S.text)}</row>`);
  });
  const last=`A1:G${changes.length+1}`,n=countKinds(changes),off=Object.keys(IGNORED).filter(k=>!ignore[k]);
  const facts=[
    ['舊版檔案',`${oldFile.name}（${oldFile.pages} 頁）`],['新版檔案',`${newFile.name}（${newFile.pages} 頁）`],['比較時間',stamp(time)],
    ['忽略',Object.keys(IGNORED).filter(k=>ignore[k]).map(k=>IGNORED[k]).join('；')||'（沒有忽略任何項目）'],
    ...(off.length?[['列入比較',off.map(k=>IGNORED[k]).join('；')]]:[]),
    ['差異',changes.length?`共 ${changes.length} 處：修改 ${n.mod}、新增 ${n.add}、刪除 ${n.del}`:'沒有差異'],
    ['沒有文字的頁',[['舊版',oldFile.blank],['新版',newFile.blank]].filter(x=>x[1]?.length).map(([a,b])=>`${a}第 ${b.join('、')} 頁`).join('；')||'無'],
    ['說明','只比較文字，不含圖片、線條和版面。整段搬到別處的文字，會列成一處刪除和一處新增。'],
    ['產生工具',"Qu's PDF 工作台（本機處理，未上傳）"]
  ];
  return {
    '[Content_Types].xml':`${HEAD}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    '_rels/.rels':`${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml':`${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets><sheet name="差異清單" sheetId="1" r:id="rId1"/><sheet name="摘要" sheetId="2" r:id="rId2"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'差異清單'!$A$1:$G$${changes.length+1}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="0">'差異清單'!$1:$1</definedName></definedNames></workbook>`,
    'xl/_rels/workbook.xml.rels':`${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml':STYLES,
    'xl/worksheets/sheet1.xml':sheet([7,8,9,9,32,32,64],rows,{view:'<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/>',after:`<autoFilter ref="${last}"/><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>`}),
    'xl/worksheets/sheet2.xml':sheet([16,70],facts.map(([a,b],i)=>`<row r="${i+1}">${str('A'+(i+1),a,S.label)}${str('B'+(i+1),b,S.text)}</row>`))
  };
}
export async function makeXlsx(JSZip,info){
  const zip=new JSZip();
  for(const [path,xmlText] of Object.entries(xlsxFiles(info)))zip.file(path,xmlText);
  return new Blob([await zip.generateAsync({type:'arraybuffer',compression:'DEFLATE'})],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
// 文件管制程序書_第2版.pdf + 文件管制程序書_第3版.pdf → 比較_文件管制程序書_第2版_第3版.xlsx
export function xlsxName(oldName,newName){
  const base=s=>s.replace(/\.pdf$/i,'').replace(/[\\/:*?"<>|]/g,'_'),a=base(oldName),b=base(newName);
  let same=0;while(same<a.length&&a[same]===b[same])same++;
  const at=Math.max(a.lastIndexOf('_',same-1),a.lastIndexOf(' ',same-1),a.lastIndexOf('-',same-1))+1;
  const rest=at>1&&at<b.length?b.slice(at):b;
  return `比較_${cut(a,80)}${a===b?'':'_'+cut(rest,60)}.xlsx`;
}
