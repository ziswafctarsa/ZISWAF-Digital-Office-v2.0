import {jsPDF} from 'jspdf'
import {money,receiptRows,receiptNotes,receiptPrayer,receiptItems,receiptTotal,receiptAddress,receiptPhone,RECEIPT_MARGIN_MM,RECEIPT_NOTES_FONT_PT,type Receipt} from './receipt.ts'

const columns=['Objek ZIS','Uraian','VIA','Jumlah Zakat (Rp)']
const blue='#075A8C',green='#83AE3E',light='#E9F3F5',ink='#263748',line='#788B96'
const logo=async()=>{const response=await fetch('/brand/receipt-logo.png');if(!response.ok)throw Error('Logo bukti setor tidak tersedia.');return new Uint8Array(await response.arrayBuffer())}
const signatureDate=(date:string)=>'Jakarta, '+date.split('-').reverse().join('/')
export async function createReceiptPdf(receipt:Receipt){
 const f=receipt.fields,doc=new jsPDF({format:'a4',unit:'mm',compress:true})
 const x=RECEIPT_MARGIN_MM,w=210-2*x,bottom=297-x
 const itemWidths=[w*.22,w*.28,w*.20,w*.30]
 let y=x
 const prepareText=(size:number,bold=false,color=ink)=>{doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);doc.setTextColor(color)}
 const border=()=>{doc.setDrawColor(line);doc.setLineWidth(.18)}
 const pageBreak=()=>{doc.addPage();y=x}
 const ensure=(height:number)=>{if(y+height>bottom)pageBreak()}
 const headerHeight=31,logoWidth=w*.26,copyWidth=w*.25,identityWidth=w-logoWidth-copyWidth
 const identityX=x+logoWidth+identityWidth/2,copyX=x+w-copyWidth/2
 doc.setFillColor(blue);doc.rect(x,y,w*.72,1.4,'F');doc.setFillColor(green);doc.rect(x+w*.72,y,w*.28,1.4,'F');y+=1.4
 border();doc.rect(x,y,logoWidth,headerHeight);doc.rect(x+logoWidth,y,identityWidth,headerHeight);doc.rect(x+logoWidth+identityWidth,y,copyWidth,headerHeight)
 const imageWidth=34,imageHeight=imageWidth*169/291
 doc.addImage(await logo(),'PNG',x+(logoWidth-imageWidth)/2,y+(headerHeight-imageHeight)/2,imageWidth,imageHeight)
 prepareText(10.5,true,blue);doc.text('Lembaga ZISWAF CTARSA',identityX,y+6,{align:'center'})
 prepareText(7.5);const address=doc.splitTextToSize(receiptAddress,identityWidth-5) as string[];doc.text(address,identityX,y+12,{align:'center',lineHeightFactor:1.1});doc.text(receiptPhone,identityX,y+26,{align:'center'})
 border();doc.rect(copyX-4,y+4,8,8);prepareText(11,true,blue);doc.text('1',copyX,y+9.5,{align:'center'});prepareText(9,true);doc.text('Lembar',copyX,y+17,{align:'center'});prepareText(7.5);doc.text('Untuk Arsip Wajib Zakat',copyX,y+24,{align:'center'})
 y+=headerHeight
 doc.setFillColor(blue);doc.rect(x,y,w,9,'F');prepareText(12,true,'#FFFFFF');doc.text('BUKTI SETOR ZAKAT',105,y+6,{align:'center'});y+=9
 const row=(values:string[],widths:number[],fill?:string,bold=false,repeatHeader=false)=>{
  prepareText(10,bold);const wrapped=values.map((v,i)=>doc.splitTextToSize(v,widths[i]-5) as string[]);const height=Math.max(9.5,...wrapped.map(lines=>lines.length*4.2+4.5))
  if(y+height>bottom){pageBreak();if(repeatHeader)row(columns,itemWidths,light,true)}
  prepareText(10,bold);border();let left=x
  wrapped.forEach((lines,i)=>{if(fill){doc.setFillColor(fill);doc.rect(left,y,widths[i],height,'FD')}else doc.rect(left,y,widths[i],height,'S');doc.text(lines,left+2.5,y+6);left+=widths[i]});y+=height
 }
 receiptRows(f,receipt.number).forEach(([label,value])=>row([label,': '+value],[w*.28,w*.72]));y+=4
 row(columns,itemWidths,light,true)
 receiptItems(f).forEach(item=>row([item.object,item.description,item.via,money(Number(item.amount))],itemWidths,undefined,false,true))
 row(['Total',money(receiptTotal(f))],[w*.70,w*.30],light,true,true);row(['Terbilang: '+f.words],[w]);y+=4
 const paragraph=(s:string,sz=10)=>{prepareText(sz);const lines=doc.splitTextToSize(s,w-4) as string[];const height=lines.length*sz*.4+2;ensure(height);doc.text(lines,x+2,y+3,{lineHeightFactor:1.1});y+=height}
 paragraph(receiptPrayer(f.name));y+=3
 const half=w/2;ensure(47);row(['Pengesahan Petugas Amil','Penyetor/Wajib Zakat'],[half,half],light,true)
 const signY=y;prepareText(10);border();[f.amil,f.depositor].forEach((name,i)=>{const left=x+i*half;doc.rect(left,signY,half,34);doc.text(signatureDate(f.date),left+half/2,signY+6,{align:'center'});doc.line(left+10,signY+27,left+half-10,signY+27);doc.text(doc.splitTextToSize(name,half-14),left+half/2,signY+31,{align:'center'})});y+=38
 // The small-print notes stay below the signature, with clear spacing from the trim margin.
 prepareText(RECEIPT_NOTES_FONT_PT);const notesHeight=receiptNotes.reduce((height,note,i)=>height+(doc.splitTextToSize('*'.repeat(i+1)+' '+note,w-4) as string[]).length*RECEIPT_NOTES_FONT_PT*.4+2,0);ensure(notesHeight+3)
 border();doc.line(x,y,x+w,y);y+=2;receiptNotes.forEach((note,i)=>paragraph('*'.repeat(i+1)+' '+note,RECEIPT_NOTES_FONT_PT))
 return doc.output('blob')
}
export async function createReceiptWord(receipt:Receipt){
 const {Document,Packer,Paragraph,TextRun,ImageRun,Table,TableRow,TableCell,WidthType,AlignmentType,VerticalAlign,TableLayoutType}=await import('docx')
 const f=receipt.fields,twips=(mm:number)=>Math.round(mm*1440/25.4),pageWidth=twips(210),pageHeight=twips(297),margin=twips(RECEIPT_MARGIN_MM),contentWidth=pageWidth-2*margin
 const para=(text:string,bold=false,center=false,size=20,color='263748')=>new Paragraph({alignment:center?AlignmentType.CENTER:AlignmentType.LEFT,spacing:{after:45},children:[new TextRun({text,bold,size,font:'Arial',color})]})
 const cell=(text:string,span=1,fill?:string,bold=false)=>new TableCell({columnSpan:span,shading:fill?{fill}:undefined,children:[para(text,bold)],margins:{top:155,bottom:155,left:90,right:90},verticalAlign:VerticalAlign.CENTER})
 const table=(rows:InstanceType<typeof TableRow>[],ratios?:number[])=>new Table({width:{size:contentWidth,type:WidthType.DXA},layout:TableLayoutType.FIXED,columnWidths:ratios?.map(r=>Math.round(r*contentWidth)),rows})
 const hCell=(children:(InstanceType<typeof Paragraph>|InstanceType<typeof Table>)[],ratio:number)=>new TableCell({width:{size:Math.round(ratio*contentWidth),type:WidthType.DXA},verticalAlign:VerticalAlign.CENTER,children,margins:{top:100,bottom:100,left:100,right:100}})
 const copyNumber=new Table({alignment:AlignmentType.CENTER,width:{size:twips(8),type:WidthType.DXA},columnWidths:[twips(8)],rows:[new TableRow({children:[new TableCell({children:[para('1',true,true,23,'075A8C')]})]})]})
 const header=table([new TableRow({cantSplit:true,children:[hCell([new Paragraph({alignment:AlignmentType.CENTER,children:[new ImageRun({type:'png',data:await logo(),transformation:{width:128,height:74}})]})],.26),hCell([para('Lembaga ZISWAF CTARSA',true,true,21,'075A8C'),para(receiptAddress,false,true,15),para(receiptPhone,false,true,15)],.49),hCell([copyNumber,para('Lembar',true,true,18),para('Untuk Arsip Wajib Zakat',false,true,15)],.25)]})],[.26,.49,.25])
 const transactions=table([new TableRow({tableHeader:true,cantSplit:true,children:columns.map(c=>cell(c,1,'E9F3F5',true))}),...receiptItems(f).map(item=>new TableRow({cantSplit:true,children:[item.object,item.description,item.via,money(Number(item.amount))].map(v=>cell(v))})),new TableRow({cantSplit:true,children:[cell('Total',3,'E9F3F5',true),cell(money(receiptTotal(f)),1,'E9F3F5',true)]}),new TableRow({cantSplit:true,children:[cell('Terbilang: '+f.words,4)]})],[.22,.28,.20,.30])
 const doc=new Document({sections:[{properties:{page:{size:{width:pageWidth,height:pageHeight},margin:{top:margin,bottom:margin,left:margin,right:margin}}},children:[header,new Paragraph({alignment:AlignmentType.CENTER,shading:{fill:'075A8C'},spacing:{before:80,after:80},children:[new TextRun({text:'BUKTI SETOR ZAKAT',color:'FFFFFF',bold:true,size:24})]}),table(receiptRows(f,receipt.number).map(([label,value])=>new TableRow({cantSplit:true,children:[cell(label),cell(': '+value)]})),[.28,.72]),para(''),transactions,para(''),para(receiptPrayer(f.name)),table([new TableRow({cantSplit:true,children:['Pengesahan Petugas Amil','Penyetor/Wajib Zakat'].map((heading,i)=>new TableCell({children:[para(heading,true,true),para(signatureDate(f.date),false,true),para(''),para(''),para(''),para('________________________',false,true),para(i?f.depositor:f.amil,true,true)]}))})],[.5,.5]),new Paragraph({spacing:{before:120,after:0}}),...receiptNotes.map((note,i)=>new Paragraph({spacing:{after:25},children:[new TextRun({text:'*'.repeat(i+1)+' '+note,size:RECEIPT_NOTES_FONT_PT*2,font:'Arial',color:'263748'})]}))]}]});return Packer.toBlob(doc)
}
