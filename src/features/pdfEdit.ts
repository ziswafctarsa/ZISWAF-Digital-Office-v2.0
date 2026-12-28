import {PDFDocument,StandardFonts,rgb} from 'pdf-lib'
import {pdfBlob} from './pdfCore'

export type PdfFontFamily = 'helvetica' | 'times' | 'courier'

export type PdfTextEdit = {
 id:string
 pageIndex:number
 isNew?:boolean
 origX:number
 origY:number
 origW:number
 origH:number
 x:number
 y:number
 text:string
 originalText:string
 fontFamily:PdfFontFamily
 bold:boolean
 italic:boolean
 fontSize:number
 color:string
 bgColor:string
}

export type PdfImageOverlay = {
 id:string
 pageIndex:number
 name:string
 dataUrl:string
 mime:'image/png'|'image/jpeg'
 bytes:Uint8Array
 x:number
 y:number
 width:number
 height:number
 aspect:number
}

export function detectPdfFont(fontName:string,cssFamily?:string):{fontFamily:PdfFontFamily;bold:boolean;italic:boolean}{
 const raw=`${fontName||''} ${cssFamily||''}`.toLowerCase()
 const bold=/bold|black|heavy|semibold|demi|700|800|900/.test(raw)
 const italic=/italic|oblique|slant/.test(raw)
 if(/courier|mono|consolas|menlo|fixed/.test(raw))return {fontFamily:'courier',bold,italic}
 if(/times|serif|georgia|cambria|garamond|palatino|minion/.test(raw)&&!/sans-serif/.test(raw))return {fontFamily:'times',bold,italic}
 return {fontFamily:'helvetica',bold,italic}
}

export function cssFontFor(fontFamily:PdfFontFamily):string{
 if(fontFamily==='times')return 'Georgia, "Times New Roman", Times, serif'
 if(fontFamily==='courier')return '"Courier New", Courier, monospace'
 return 'Helvetica, Arial, "Plus Jakarta Sans Variable", sans-serif'
}

function standardFontKey(fontFamily:PdfFontFamily,bold:boolean,italic:boolean){
 if(fontFamily==='times'){
  if(bold&&italic)return StandardFonts.TimesRomanBoldItalic
  if(bold)return StandardFonts.TimesRomanBold
  if(italic)return StandardFonts.TimesRomanItalic
  return StandardFonts.TimesRoman
 }
 if(fontFamily==='courier'){
  if(bold&&italic)return StandardFonts.CourierBoldOblique
  if(bold)return StandardFonts.CourierBold
  if(italic)return StandardFonts.CourierOblique
  return StandardFonts.Courier
 }
 if(bold&&italic)return StandardFonts.HelveticaBoldOblique
 if(bold)return StandardFonts.HelveticaBold
 if(italic)return StandardFonts.HelveticaOblique
 return StandardFonts.Helvetica
}

function parseHexRgb(hex:string){
 const clean=hex.replace('#','').trim()
 if(clean.length===6){
  const r=parseInt(clean.slice(0,2),16)/255
  const g=parseInt(clean.slice(2,4),16)/255
  const b=parseInt(clean.slice(4,6),16)/255
  if(![r,g,b].some(Number.isNaN))return rgb(r,g,b)
 }
 return rgb(0.08,0.12,0.18)
}

function sanitizeWinAnsi(text:string):string{
 return text
  .replace(/[\u2018\u2019]/g,"'")
  .replace(/[\u201C\u201D]/g,'"')
  .replace(/[\u2013\u2014]/g,'-')
  .replace(/\u2026/g,'...')
  .replace(/\u00A0/g,' ')
  .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g,' ')
}

export async function applyPdfEdits(
 originalBytes:ArrayBuffer,
 textEdits:PdfTextEdit[],
 imageOverlays:PdfImageOverlay[],
):Promise<Blob>{
 const doc=await PDFDocument.load(originalBytes)
 const pages=doc.getPages()
 const fontCache=new Map<string,Awaited<ReturnType<typeof doc.embedFont>>>()

 const getFont=async(family:PdfFontFamily,bold:boolean,italic:boolean)=>{
  const key=standardFontKey(family,bold,italic)
  let embedded=fontCache.get(key)
  if(!embedded){
   embedded=await doc.embedFont(key)
   fontCache.set(key,embedded)
  }
  return embedded
 }

 for(const edit of textEdits){
  const page=pages[edit.pageIndex]
  if(!page)continue
  const changed=edit.isNew||edit.text!==edit.originalText||Math.abs(edit.x-edit.origX)>0.5||Math.abs(edit.y-edit.origY)>0.5
  if(!changed)continue
  const {height:pageHeight}=page.getSize()
  if(!edit.isNew){
   const padX=2
   const padY=2.5
   const rectY=pageHeight-(edit.origY+edit.origH)-padY
   page.drawRectangle({
    x:Math.max(0,edit.origX-padX),
    y:Math.max(0,rectY),
    width:edit.origW+padX*2,
    height:edit.origH+padY*2,
    color:parseHexRgb(edit.bgColor||'#ffffff'),
   })
  }
  const cleanText=sanitizeWinAnsi(edit.text)
  if(cleanText.trim().length>0){
   const font=await getFont(edit.fontFamily,edit.bold,edit.italic)
   const lines=cleanText.split(/\r?\n/)
   const lineHeight=edit.fontSize*1.25
   lines.forEach((line,idx)=>{
    const baselineY=pageHeight-edit.y-edit.fontSize*0.85-idx*lineHeight
    page.drawText(line,{
     x:edit.x,
     y:baselineY,
     size:edit.fontSize,
     font,
     color:parseHexRgb(edit.color||'#111827'),
    })
   })
  }
 }

 for(const img of imageOverlays){
  const page=pages[img.pageIndex]
  if(!page)continue
  const {height:pageHeight}=page.getSize()
  const embedded=img.mime==='image/png'?await doc.embedPng(img.bytes):await doc.embedJpg(img.bytes)
  page.drawImage(embedded,{
   x:img.x,
   y:pageHeight-img.y-img.height,
   width:img.width,
   height:img.height,
  })
 }

 return pdfBlob(await doc.save({useObjectStreams:true}))
}
