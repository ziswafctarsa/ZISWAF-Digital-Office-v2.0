import { jsPDF } from 'jspdf'
import { A4, layoutLetter, letterParagraphs, letterTable, letterClosing, signatureColumns, signatureParagraphs, signatureParagraphText, letterAfterSignature, LETTER_WIDTH, PT_TO_MM, type LetterPage } from './letterLayout.ts'
import { parseText, resolveFormatting, type TextPart, type RichTextRun, type LetterFont, type ParagraphFormat } from './letterFormatting.ts'
import { getLetterTemplate, type LetterDraft } from './letterTemplates.ts'

const fonts:Record<LetterFont,string>={Arial:'helvetica','Times New Roman':'times','Courier New':'courier'}
function pdfStyle(part:TextPart) {
 return part.bold&&part.italic?'bolditalic':part.bold?'bold':part.italic?'italic':'normal'
}
function preparePdf(draft:LetterDraft) {
 const f=resolveFormatting(draft.formatting)
 const doc=new jsPDF({unit:'mm',format:'a4',compress:true})
 doc.setFontSize(f.fontSize)
 return {doc,format:f}
}
export function previewLetter(draft:LetterDraft,number:string):LetterPage[] {
 const {doc,format}=preparePdf(draft)
 return layoutLetter(draft,number,part=>{
  doc.setFont(fonts[part.font||format.font],pdfStyle(part));doc.setFontSize(part.fontSize||format.fontSize)
  return doc.getTextWidth(part.text)
 })
}
async function letterheadBytes() {
 const response=await fetch('/brand/letterhead.png')
 if(!response.ok)throw new Error('Kop surat tidak dapat ditemukan.')
 return new Uint8Array(await response.arrayBuffer())
}
function base64ImageBytes(dataUrl:string) {
 return Uint8Array.from(atob(dataUrl.split(',')[1]),character=>character.charCodeAt(0))
}
export function documentFilename(subject:string,extension:'pdf'|'docx') {
 const safe=subject.trim().replace(/[<>:"/\\|?*\u0000-\u001f]/g,'-').replace(/[. ]+$/,'').slice(0,100)||'Surat ZISWAF'
 return safe+'.'+extension
}
export function downloadBlob(blob:Blob,filename:string) {
 const url=URL.createObjectURL(blob)
 const link=document.createElement('a')
 link.href=url;link.download=filename;link.click()
 window.setTimeout(()=>URL.revokeObjectURL(url),1000)
}
export async function createLetterPdf(draft:LetterDraft,number:string) {
 const {doc,format}=preparePdf(draft)
 const background=await letterheadBytes()
 const pages=previewLetter(draft,number)
 doc.setProperties({title:draft.fields.subject||'Surat ZISWAF',author:'ZISWAF CTARSA'})
 for(const [index,page] of pages.entries()){
  if(index)doc.addPage()
  doc.addImage(background,'PNG',0,0,A4.width,A4.height,'letterhead','FAST')
  doc.setFont('helvetica','bold');doc.setFontSize(8);doc.setTextColor(82,98,122)
  doc.text('DRAF',A4.left,14,{baseline:'top'})
  doc.setFontSize(format.fontSize);doc.setTextColor(21,21,21)
  for(const box of page.boxes){doc.setDrawColor(40,40,40);doc.setLineWidth(.2);if(box.fill){doc.setFillColor(box.fill);doc.rect(box.x,box.y,box.width,box.height,'FD')}else doc.rect(box.x,box.y,box.width,box.height,'S')}
  for(const text of page.text){
   doc.setFont(fonts[text.font||format.font],pdfStyle(text));doc.setFontSize(text.fontSize||format.fontSize)
   doc.text(text.text,text.x,text.y,{baseline:'top'})
   const runHeight=(text.fontSize||format.fontSize)*PT_TO_MM
   if(text.underline||text.strike){doc.setLineWidth(.15);const y=text.y+runHeight*(text.strike?.5:.95);doc.line(text.x,y,text.x+doc.getTextWidth(text.text),y)}
  }
  for(const image of page.images)doc.addImage(image.dataUrl,'PNG',image.x,image.y,image.width,image.height)
 }
 return doc.output('blob')
}

export async function createLetterDocx(draft:LetterDraft,number:string) {
 const word=await import('docx')
 const {Document,Packer,Paragraph,TextRun,ImageRun,Header,Tab,TabStopType,AlignmentType,HorizontalPositionRelativeFrom,VerticalPositionRelativeFrom,Table,TableRow,TableCell,WidthType,BorderStyle,TableLayoutType}=word
 const f=resolveFormatting(draft.formatting)
 const background=await letterheadBytes()
 const mmToTwip=(value:number)=>Math.round(value/PT_TO_MM*20)
 const mmToPixel=(value:number)=>Math.round(value*96/25.4)
 const alignments={left:AlignmentType.LEFT,center:AlignmentType.CENTER,right:AlignmentType.RIGHT,justify:AlignmentType.JUSTIFIED}
 const run=(part:RichTextRun)=>new TextRun({
  font:part.font||f.font,size:(part.fontSize||f.fontSize)*2,bold:part.bold,italics:part.italic,underline:part.underline?{}:undefined,strike:part.strike,
  children:part.text.split('\t').flatMap((text,index)=>index?[new Tab(),text]:[text])
 })
 const paragraph=(text:string,alignment:keyof typeof alignments,gapAfter=0,bold=false,keepNext=false,rich?:RichTextRun[],pf?:ParagraphFormat)=>new Paragraph({
  alignment:alignments[alignment],
  spacing:{line:Math.round((pf?.lineSpacing??f.lineSpacing)*240),after:Math.round(gapAfter*20),before:0},
  indent:pf?{left:mmToTwip(pf.indentLeftCm*10),right:mmToTwip(pf.indentRightCm*10),firstLine:pf.firstLineCm>=0?mmToTwip(pf.firstLineCm*10):undefined,hanging:pf.firstLineCm<0?mmToTwip(-pf.firstLineCm*10):undefined}:undefined,
  tabStops:[{type:TabStopType.LEFT,position:mmToTwip((pf?.tabStopCm??f.tabStopCm)*10)},{type:TabStopType.LEFT,position:mmToTwip((pf?.tabStopCm??f.tabStopCm)*10+4)}],keepNext,
  children:(rich||parseText(text,bold)).map(part=>run({...part,text:part.text.replace(/\t:[ ]+/g,'\t:\t')}))
 })
 const children:(InstanceType<typeof Paragraph>|InstanceType<typeof Table>)[]=letterParagraphs(draft,number).map(p=>paragraph(p.text,p.alignment,p.gapAfter,p.bold,false,p.runs,p.format))
 const table=letterTable(draft)
 const totalWidth=mmToTwip(LETTER_WIDTH)
 if(table){
  const widths=table.widths.map(value=>Math.round(value*totalWidth))
  children.push(new Table({width:{size:totalWidth,type:WidthType.DXA},columnWidths:widths,layout:TableLayoutType.FIXED,rows:[table.headers,...table.rows].map((values,rowIndex)=>new TableRow({tableHeader:rowIndex===0,children:values.map((value,index)=>new TableCell({width:{size:widths[index],type:WidthType.DXA},shading:rowIndex===0?{fill:'D8E8D0'}:undefined,children:[paragraph(value,rowIndex===0||index===0?'center':'left',0,rowIndex===0)]}))}))}))
 }
 children.push(...letterClosing(draft).map(p=>paragraph(p.text,p.alignment,p.gapAfter,p.bold,false,p.runs,p.format)))
 const columns=signatureColumns(draft)
 const sign=columns.length>1?'center':getLetterTemplate(draft.templateId).presentation==='assignment'?'center':f.signatureAlignment
 const image=f.signatureImage,imageHeight=f.signatureHeightCm*10
 const columnWidth=LETTER_WIDTH/columns.length
 const block=(column:typeof columns[number],index:number)=>{
  const parts=[new Paragraph({alignment:alignments[sign],spacing:{before:mmToTwip(5),after:column.image&&image?0:mmToTwip(imageHeight),line:Math.round(f.lineSpacing*240)},keepNext:true,children:[run({text:column.label,bold:true})]})]
  if(column.image&&image){
   const width=Math.min(columnWidth-8,60,imageHeight*image.width/image.height),height=width*image.height/image.width
   parts.push(new Paragraph({alignment:alignments[sign],keepNext:true,spacing:{before:0,after:Math.max(0,mmToTwip(imageHeight-height))},children:[new ImageRun({type:'png',data:base64ImageBytes(image.dataUrl),transformation:{width:mmToPixel(width),height:mmToPixel(height)}})]}))
  }
  const rich=signatureParagraphs(draft,index)
  rich.forEach((p,i)=>parts.push(paragraph(signatureParagraphText(p),p.format.alignment,p.format.paragraphSpacing,false,i===0,p.runs,p.format)))
  return parts
 }
 if(columns.length===1)children.push(...block(columns[0],0))
 else{
  const border={style:BorderStyle.NONE,size:0,color:'FFFFFF'}
  children.push(new Table({width:{size:totalWidth,type:WidthType.DXA},columnWidths:columns.map(()=>Math.round(totalWidth/columns.length)),layout:TableLayoutType.FIXED,borders:{top:border,bottom:border,left:border,right:border,insideHorizontal:border,insideVertical:border},rows:[new TableRow({children:columns.map((column,index)=>new TableCell({width:{size:Math.round(totalWidth/columns.length),type:WidthType.DXA},children:block(column,index)}))})]}))
 }
 children.push(...letterAfterSignature(draft).map(p=>paragraph(p.text,p.alignment,p.gapAfter,p.bold)))
 const header=new Header({children:[new Paragraph({
  spacing:{before:0,after:0},
  children:[
   new ImageRun({type:'png',data:background,transformation:{width:mmToPixel(A4.width),height:mmToPixel(A4.height)},floating:{
    behindDocument:true,allowOverlap:true,
    horizontalPosition:{relative:HorizontalPositionRelativeFrom.PAGE,offset:0},
    verticalPosition:{relative:VerticalPositionRelativeFrom.PAGE,offset:0}
   }}),
   new TextRun({text:'DRAF',font:'Arial',bold:true,size:16,color:'52627A'})
  ]
 })]})
 const document=new Document({
  title:draft.fields.subject||'Surat ZISWAF',creator:'ZISWAF CTARSA',
  styles:{default:{document:{run:{font:f.font,size:f.fontSize*2},paragraph:{spacing:{line:Math.round(f.lineSpacing*240),after:0}}}}},
  sections:[{
   properties:{page:{size:{width:mmToTwip(A4.width),height:mmToTwip(A4.height)},margin:{left:mmToTwip(A4.left),right:mmToTwip(A4.right),top:mmToTwip(A4.top),bottom:mmToTwip(A4.bottom),header:mmToTwip(14),footer:0}}},
   headers:{default:header},children
  }]
 })
 return Packer.toBlob(document)
}

