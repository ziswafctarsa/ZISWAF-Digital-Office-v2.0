import { getLetterTemplate, type LetterDraft } from './letterTemplates.ts'
import { parseText, resolveFormatting, defaultParagraphFormat, type LetterAlignment, type LetterFormatting, type RichTextRun, type ParagraphFormat, type RichParagraph } from './letterFormatting.ts'

export const A4 = {width:210,height:297,left:21,right:21,top:38.61,bottom:32.67}
export const LETTER_WIDTH=A4.width-A4.left-A4.right
export const PT_TO_MM=25.4/72
export type LetterParagraph = {text:string;alignment:LetterAlignment;bold?:boolean;gapAfter:number;runs?:RichTextRun[];format?:ParagraphFormat}

export function letterHeader(draft:LetterDraft,number:string):LetterParagraph[]{
 const f=resolveFormatting(draft.formatting),template=getLetterTemplate(draft.templateId),fields=draft.fields
 const paragraphs:LetterParagraph[]=[]
 const add=(text:string,alignment:LetterAlignment='left',gapAfter=0,bold=false)=>paragraphs.push({text,alignment,gapAfter,bold})
 const date=letterDate(draft),ref=number||'[Belum diterbitkan]',subject=fields.subject||fields.activity||'[Perihal]'
 switch(template.presentation){
  case 'invitation':
   add('Jakarta, '+date,'right',f.paragraphSpacing)
   const metaFormat={...defaultParagraphFormat(f,'left'),tabStopCm:1.4}
   paragraphs.push({text:'Nomor\t:\t'+ref,alignment:'left',gapAfter:0,format:metaFormat})
   paragraphs.push({text:'Lamp.\t:\t'+(fields.extras?.attachments||'-'),alignment:'left',gapAfter:0,format:metaFormat})
   paragraphs.push({text:'Hal\t:\t'+subject,alignment:'left',gapAfter:f.paragraphSpacing,format:metaFormat,runs:[{text:'Hal\t:\t'},{text:subject,bold:true,underline:true}]})
   add('Kepada Yth.');add(fields.recipient||'[Penerima]','left',0,true);add('Di_');paragraphs.push({text:'Tempat',alignment:'left',gapAfter:f.paragraphSpacing,format:{...defaultParagraphFormat(f,'left'),indentLeftCm:.5}});break
  case 'decision':
   add(template.id==='sk-direktur'?'KEPUTUSAN DIREKTUR':'SURAT KEPUTUSAN','center',0,true)
   add('LEMBAGA ZAKAT INFAK SEDEKAH DAN WAKAF CTARSA','center',0,true)
   add('NOMOR : '+ref,'center',0,true);add('TENTANG','center',0,true);add(subject.toUpperCase(),'center',f.paragraphSpacing,true)
   paragraphs.push({text:'BISMILLAHIRRAHMANIRRAHIM',alignment:'center',gapAfter:f.paragraphSpacing,runs:[{text:'BISMILLAHIRRAHMANIRRAHIM',italic:true}]})
   break
  case 'assignment':
   add('Jakarta, '+date,'right',f.paragraphSpacing)
   paragraphs.push({text:'SURAT TUGAS',alignment:'center',gapAfter:3,runs:[{text:'SURAT TUGAS',bold:true,underline:true}]})
   add('Nomor : '+ref,'center',f.paragraphSpacing);break
  case 'memo':
   add('MEMO INTERNAL','center',f.paragraphSpacing,true)
   add('Kepada\t: '+(fields.recipient||'[Penerima memo]'))
   add('Dari\t: '+(fields.extras?.memoFrom||'[Pengirim memo]'))
   add('Perihal\t: '+subject)
   add('Lampiran\t: '+(fields.extras?.attachments||'-'))
   add('Tanggal\t: '+date,'left',f.paragraphSpacing);break
  case 'agreement':
   add('PERJANJIAN PELAKSANAAN PROGRAM','center',0,true)
   add(subject.toUpperCase(),'center',0,true);add('ANTARA','center',0,true)
   add('LEMBAGA AMIL ZAKAT, INFAK, SEDEKAH DAN WAKAF (ZISWAF) CTARSA','center',0,true)
   add('DENGAN','center',0,true);add((fields.recipient||'[Pihak kedua]').toUpperCase(),'center',f.paragraphSpacing,true)
   add('Nomor ZISWAF CTARSA : '+ref,'center',0)
   add('Nomor pihak kedua : '+(fields.extras?.partnerNumber||'[Nomor pihak kedua]'),'center',f.paragraphSpacing);break
  case 'work-order':
   add('SURAT PERINTAH KERJA','center',3,true);add('No. SPK. '+ref,'center',f.paragraphSpacing);break
  default:
   add('Jakarta, '+date,'right',f.paragraphSpacing)
   add('Nomor\t:\t'+ref);add('Perihal\t:\t'+subject,'left',f.paragraphSpacing)
   add('Kepada Yth.');add(fields.recipient||'[Penerima]','left',0,true);add('di tempat','left',f.paragraphSpacing)
 }
 return paragraphs
}
function letterDate(draft:LetterDraft){
 return draft.fields.documentDate?new Intl.DateTimeFormat('id-ID',{dateStyle:'long',timeZone:'UTC'}).format(new Date(draft.fields.documentDate+'T00:00:00Z')):'[Tanggal surat]'
}
export function letterParagraphs(draft:LetterDraft,number:string):LetterParagraph[] {
 const f=resolveFormatting(draft.formatting)
 const paragraphs=letterHeader(draft,number)
 if(draft.richBody){
  for(const paragraph of draft.richBody)paragraphs.push({text:paragraph.runs.map(run=>run.text).join(''),runs:paragraph.runs,alignment:paragraph.format.alignment,gapAfter:paragraph.format.paragraphSpacing,format:paragraph.format})
 }else draft.body.split('\n').forEach(line=>{
  if(line.trim()!=='')paragraphs.push({text:line,alignment:draft.alignment,gapAfter:0})
  else if(paragraphs.length)paragraphs[paragraphs.length-1].gapAfter+=f.paragraphSpacing
 })
 return paragraphs
}
export type LetterTable={headers:string[];rows:string[][];widths:number[]}
export function letterTable(draft:LetterDraft):LetterTable|null{
 const kind=getLetterTemplate(draft.templateId).presentation
 if(kind==='assignment'){
  const people=(draft.fields.extras?.taskPeople||'').split('\n').filter(line=>line.trim()).map((line,index)=>[String(index+1),...line.split('|').map(value=>value.trim()).slice(0,2)])
  return {headers:['NO','NAMA','JABATAN'],rows:people.length?people.map(row=>[row[0],row[1]||'[Nama]',row[2]||'[Jabatan]']):[['1','[Nama petugas]','[Jabatan]']],widths:[.1,.4,.5]}
 }
 if(kind==='memo'&&draft.fields.extras?.memoTable?.trim()){
  const rows=draft.fields.extras.memoTable.split('\n').filter(line=>line.trim()).map((line,index)=>[String(index+1),...line.split('|').map(value=>value.trim()).slice(0,4)])
  return {headers:['NO','SPESIFIKASI','JUMLAH','PENAWARAN','KETERANGAN'],rows:rows.map(row=>Array.from({length:5},(_,i)=>row[i]||'')),widths:[.08,.28,.14,.25,.25]}
 }
 return null
}
export function letterClosing(draft:LetterDraft):LetterParagraph[]{
 const kind=getLetterTemplate(draft.templateId).presentation,f=resolveFormatting(draft.formatting)
 const p=(text:string,alignment:LetterAlignment='left',italic=false):LetterParagraph=>({text,alignment,gapAfter:f.paragraphSpacing,runs:italic?[{text,italic:true}]:undefined})
 if(kind==='assignment')return [p('Demikian surat tugas ini dibuat untuk dipergunakan sebagaimana mestinya.'),p('Wassalamu’alaikum Warahmatullahi Wabarakatuh','left',true)]
 if(kind==='memo')return [p('Demikian laporan atas proses tersebut kami ajukan untuk mendapatkan persetujuan. Atas perhatian dan persetujuannya, kami ucapkan terima kasih.')]
 if(kind==='decision')return [p('Ditetapkan di : Jakarta','right'),p('Pada tanggal : '+letterDate(draft)+(draft.fields.extras?.hijriDate?' M / '+draft.fields.extras.hijriDate+' H':''),'right')]
 if(kind==='work-order')return [p('Jakarta, '+letterDate(draft),'right')]
 return []
}
export type SignatureColumn={label:string;name:string;position:string;image:boolean}
export function signatureColumns(draft:LetterDraft):SignatureColumn[]{
 const kind=getLetterTemplate(draft.templateId).presentation,fields=draft.fields,extra=fields.extras||{}
 const primary=(label:string):SignatureColumn=>({label,name:fields.signer||'[Nama penandatangan]',position:fields.position||'[Jabatan]',image:true})
 const secondary=(label:string,index:number):SignatureColumn=>({label,name:extra['signer'+index]||'[Nama penandatangan]',position:extra['position'+index]||'[Jabatan]',image:false})
 if(kind==='memo')return [primary('Disetujui'),secondary('Diperiksa',2),secondary('Disusun',3)]
 if(kind==='agreement')return [primary('PIHAK PERTAMA'),secondary('PIHAK KEDUA',2)]
 if(kind==='work-order')return [primary('PEMBERI TUGAS'),secondary('PENERIMA TUGAS',2)]
 if(kind==='decision')return [primary('LEMBAGA ZISWAF CTARSA')]
 if(kind==='assignment'||kind==='invitation')return [primary('LEMBAGA AMIL ZAKAT INFAK SEDEKAH & WAKAF ZISWAF CTARSA')]
 return [primary('Hormat kami,')]
}
export const SIGNATURE_NAME_PLACEHOLDER='[Nama penandatangan]'
export const SIGNATURE_POSITION_PLACEHOLDER='[Jabatan]'
export function signatureValue(text:string,placeholder:string){return text===placeholder?'':text}
export function signatureParagraphText(p:RichParagraph|undefined){return p?.runs.map(run=>run.text).join('')||''}
export function signatureParagraphs(draft:LetterDraft,index:number):RichParagraph[]{
 const columns=signatureColumns(draft),column=columns[index],f=resolveFormatting(draft.formatting)
 const alignment=columns.length>1||getLetterTemplate(draft.templateId).presentation==='assignment'?'center':f.signatureAlignment
 const previous=draft.signatureRich?.[index]
 if(previous?.length===2&&signatureValue(signatureParagraphText(previous[0]),SIGNATURE_NAME_PLACEHOLDER)===signatureValue(column.name,SIGNATURE_NAME_PLACEHOLDER)&&signatureValue(signatureParagraphText(previous[1]),SIGNATURE_POSITION_PLACEHOLDER)===signatureValue(column.position,SIGNATURE_POSITION_PLACEHOLDER))return previous
 return [
  {runs:[{text:column.name,font:f.font,fontSize:f.fontSize,bold:true}],format:defaultParagraphFormat(f,alignment)},
  {runs:[{text:column.position,font:f.font,fontSize:f.fontSize}],format:defaultParagraphFormat(f,alignment)}
 ]
}
export function letterAfterSignature(draft:LetterDraft):LetterParagraph[]{
 if(getLetterTemplate(draft.templateId).presentation!=='decision'||!draft.fields.extras?.copies?.trim())return []
 return [{text:'Tembusan:',alignment:'left',bold:true,gapAfter:0},...draft.fields.extras.copies.split('\n').filter(line=>line.trim()).map((line,index)=>({text:(index+1)+'. '+line,alignment:'left' as const,gapAfter:0}))]
}

export type LetterText = RichTextRun & {x:number;y:number}
export type LetterImage = {dataUrl:string;x:number;y:number;width:number;height:number}
export type LetterBox={x:number;y:number;width:number;height:number;fill?:string}
export type LetterPage = {text:LetterText[];images:LetterImage[];boxes:LetterBox[]}
type MeasuredPart=RichTextRun&{width:number}
type Line = {parts:MeasuredPart[];width:number}
type Measure = (part:RichTextRun)=>number

function wrapText(text:string,width:number,measure:Measure,bold=false,rich?:RichTextRun[],firstWidth=width):Line[] {
 const lines:Line[]=[]
 let line:Line={parts:[],width:0}
 const finish=()=>{
  while(line.parts.at(-1)?.text.trim()==='')line.width-=line.parts.pop()!.width
  lines.push(line);line={parts:[],width:0}
 }
 const add=(part:RichTextRun)=>{
  const available=()=>lines.length?width:firstWidth
  const w=measure(part)
  if(line.width+w>available()&&line.parts.length)finish()
  if(part.text.trim()===''&&!line.parts.length)return
  if(w<=available()){line.parts.push({...part,width:w});line.width+=w;return}
  for(const char of part.text){
   const charWidth=measure({...part,text:char})
   if(line.width+charWidth>available()&&line.parts.length)finish()
   line.parts.push({...part,text:char,width:charWidth});line.width+=charWidth
  }
 }
 for(const part of rich||parseText(text,bold))for(const token of part.text.match(/\S+| +/g)||[])add({...part,text:token})
 if(line.parts.length||!lines.length)finish()
 return lines
}

function placeLine(line:Line,x:number,y:number,width:number,alignment:LetterAlignment,justify:boolean,baseSize=11):LetterText[] {
 const maxSize=Math.max(...(line.parts.length?line.parts.map(part=>part.fontSize||baseSize):[baseSize]))
 const offset=alignment==='right'?width-line.width:alignment==='center'?(width-line.width)/2:0
 const spaces=justify?line.parts.filter(part=>part.text.trim()==='').length:0
 const distribute=spaces?Math.max(0,width-line.width)/spaces:0
 let cursor=x+Math.max(0,offset)
 return line.parts.flatMap(part=>{
  const position={text:part.text,bold:part.bold,italic:part.italic,font:part.font,fontSize:part.fontSize,underline:part.underline,strike:part.strike,x:cursor,y:y+(maxSize-(part.fontSize||baseSize))*PT_TO_MM*.8}
  cursor+=part.width+(part.text.trim()===''?distribute:0)
  return part.text.trim()===''?[]:[position]
 })
}

function splitTabRuns(runs:RichTextRun[]):RichTextRun[][] {
 const cells:RichTextRun[][]=[[]]
 for(const run of runs){
  run.text.split('\t').forEach((text,index)=>{if(index)cells.push([]);if(text)cells.at(-1)!.push({...run,text})})
 }
 if(cells.length===2&&cells[1].map(run=>run.text).join('').trimStart().startsWith(':')){
  const source=cells[1]
  const rest:RichTextRun[]=[]
  let colon:RichTextRun|undefined
  for(const run of source){
   if(!colon){
    const text=run.text.trimStart()
    if(!text)continue
    colon={...run,text:':'}
    if(text.slice(1).trimStart())rest.push({...run,text:text.slice(1).trimStart()})
   }else rest.push(run)
  }
  cells.splice(1,1,colon?[colon]:[],rest)
 }
 return cells
}
function tabbedRow(p:LetterParagraph,format:LetterFormatting,measure:Measure,width:number) {
 const cells=splitTabRuns(p.runs||parseText(p.text,p.bold))
 const first=Math.min(width-12,(p.format?.tabStopCm??format.tabStopCm)*10)
 const colon=cells.length>=3&&cells[1].map(run=>run.text).join('').trim()===':'
 const starts=cells.map((_,index)=>index===0?0:index===1?first:colon?Math.min(width-8,first+4+(index-2)*12.7):Math.min(width-8,first+(index-1)*12.7))
 if(starts.some((start,index)=>index>0&&start<=starts[index-1]))return null
 return cells.map((cell,index)=>{
  const cellWidth=(starts[index+1]??width)-starts[index]
  return {start:starts[index],width:cellWidth,lines:wrapText('',Math.max(1,cellWidth-(index<cells.length-1?1:0)),measure,false,cell)}
 })
}
export function layoutLetter(draft:LetterDraft,number:string,measure:Measure):LetterPage[] {
 const f=resolveFormatting(draft.formatting)
 const height=f.fontSize*PT_TO_MM*f.lineSpacing
 const bottom=A4.height-A4.bottom
 const pages:LetterPage[]=[{text:[],images:[],boxes:[]}]
 let page=pages[0],y=A4.top
 const newPage=()=>{page={text:[],images:[],boxes:[]};pages.push(page);y=A4.top}
 const ensure=(amount:number)=>{if(y+amount>bottom+.01&&y>A4.top)newPage()}
 const paragraph=(p:LetterParagraph)=>{
  const left=Math.max(0,(p.format?.indentLeftCm||0)*10),right=Math.max(0,(p.format?.indentRightCm||0)*10)
  const width=Math.max(20,LETTER_WIDTH-left-right)
  const firstIndent=Math.max(-left,Math.min(width-20,(p.format?.firstLineCm||0)*10))
  const spacing=p.format?.lineSpacing??f.lineSpacing
  const lineHeight=(lines:Line[])=>{const sizes=lines.flatMap(line=>line.parts.map(part=>part.fontSize||f.fontSize));return Math.max(...(sizes.length?sizes:[f.fontSize]))*PT_TO_MM*spacing}
  const row=p.text.includes('\t')?tabbedRow(p,f,measure,width):null
  if(row){
   const count=Math.max(...row.map(cell=>cell.lines.length))
   for(let index=0;index<count;index++){
    const lines=row.flatMap(cell=>cell.lines[index]?[cell.lines[index]]:[])
    const rowHeight=lineHeight(lines)
    ensure(rowHeight)
    for(const cell of row){const line=cell.lines[index];if(line)page.text.push(...placeLine(line,A4.left+left+cell.start,y,cell.width,'left',false,f.fontSize))}
    y+=rowHeight
   }
  }else{
   const runs=p.runs?.map(run=>({...run,text:run.text.replaceAll('\t',' ')}))
   const lines=wrapText(p.text.replaceAll('\t',' '),width,measure,p.bold,runs,width-firstIndent)
   lines.forEach((line,index)=>{
    const rowHeight=lineHeight([line])
    ensure(rowHeight)
    const indent=index===0?firstIndent:0
    page.text.push(...placeLine(line,A4.left+left+indent,y,width-indent,p.alignment,p.alignment==='justify'&&index<lines.length-1,f.fontSize));y+=rowHeight
   })
  }
  y+=p.gapAfter*PT_TO_MM
 }
 for(const p of letterParagraphs(draft,number))paragraph(p)
 const table=letterTable(draft)
 if(table){
  y+=3
  const row=(values:string[],header=false)=>{
   const cells=values.map((text,index)=>wrapText(text,LETTER_WIDTH*table.widths[index]-4,measure,header))
   const count=Math.max(...cells.map(cell=>cell.length))
   let offset=0
   while(offset<count){
    if(bottom-y<height+4){newPage();if(!header)row(table.headers,true)}
    const capacity=Math.max(1,Math.floor((bottom-y-4)/height))
    const lineCount=Math.min(count-offset,capacity)
    const rowHeight=lineCount*height+4
    let x=A4.left
    cells.forEach((cell,index)=>{
     const width=LETTER_WIDTH*table.widths[index]
     page.boxes.push({x,y,width,height:rowHeight,fill:header?'#D8E8D0':undefined})
     cell.slice(offset,offset+lineCount).forEach((line,lineIndex)=>page.text.push(...placeLine(line,x+2,y+2+lineIndex*height,width-4,header||index===0?'center':'left',false,f.fontSize)))
     x+=width
    })
    y+=rowHeight;offset+=lineCount
    if(offset<count){newPage();if(!header)row(table.headers,true)}
   }
  }
  row(table.headers,true)
  for(const values of table.rows)row(values)
  y+=3
 }
 for(const p of letterClosing(draft))paragraph(p)
 const columns=signatureColumns(draft)
 const signAlign=columns.length>1?'center':getLetterTemplate(draft.templateId).presentation==='assignment'?'center':f.signatureAlignment
 const image=f.signatureImage
 const imageHeight=f.signatureHeightCm*10
 const colWidth=LETTER_WIDTH/columns.length
 const imageWidth=image?Math.min(colWidth-8,60,imageHeight*image.width/image.height):0
 const actualHeight=image?imageWidth*image.height/image.width:imageHeight
 const blocks=columns.map((col,index)=>{
  const rich=signatureParagraphs(draft,index)
  const labels=wrapText(col.label,colWidth-4,measure,true)
  const name=rich[0],position=rich[1]
  const linesFor=(p:RichParagraph)=>{
   const left=Math.min(colWidth*.3,Math.max(0,p.format.indentLeftCm*10)),right=Math.min(colWidth*.3,Math.max(0,p.format.indentRightCm*10))
   const width=colWidth-4-left-right
   const lines=wrapText('',width,measure,false,p.runs)
   const heights=lines.map(line=>Math.max(...(line.parts.length?line.parts.map(part=>part.fontSize||f.fontSize):[f.fontSize]))*PT_TO_MM*p.format.lineSpacing)
   return {lines,left,width,heights,total:heights.reduce((sum,value)=>sum+value,0)+p.format.paragraphSpacing*PT_TO_MM,format:p.format}
  }
  return {col,labels,name:linesFor(name),position:linesFor(position)}
 })
 const headings=Math.max(...blocks.map(b=>b.labels.length))
 const textHeight=Math.max(...blocks.map(b=>b.name.total+b.position.total))
 ensure(5+headings*height+textHeight+imageHeight)
 y+=5
 const headingY=y,nameY=y+headings*height+imageHeight
 blocks.forEach((block,index)=>{
  const x=A4.left+index*colWidth
  block.labels.forEach((line,i)=>page.text.push(...placeLine(line,x+2,headingY+i*height,colWidth-4,signAlign,false,f.fontSize)))
  if(image&&block.col.image){
   const imageX=signAlign==='left'?x:x+(signAlign==='center'?(colWidth-imageWidth)/2:colWidth-imageWidth)
   page.images.push({dataUrl:image.dataUrl,x:imageX,y:headingY+headings*height,width:imageWidth,height:actualHeight})
  }
  let textY=nameY
  for(const item of [block.name,block.position]){
   item.lines.forEach((line,i)=>{page.text.push(...placeLine(line,x+2+item.left,textY,item.width,item.format.alignment,item.format.alignment==='justify'&&i<item.lines.length-1,f.fontSize));textY+=item.heights[i]})
   textY+=item.format.paragraphSpacing*PT_TO_MM
  }
 })
 y=nameY+textHeight+4
 for(const p of letterAfterSignature(draft))paragraph(p)
 return pages
}


