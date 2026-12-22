import {PDFDocument,degrees} from 'pdf-lib'

export type PdfOperation='merge'|'split'|'compress'|'rotate'|'images'
export function parsePages(value:string,pageCount:number):number[]{
 if(!value.trim())return Array.from({length:pageCount},(_,i)=>i)
 const pages=new Set<number>()
 for(const part of value.split(',')){
  const match=part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/)
  if(!match)throw Error('Format halaman tidak valid. Gunakan 1,3-5.')
  const first=Number(match[1]),last=Number(match[2]||match[1])
  if(first<1||last<first||last>pageCount)throw Error('Nomor halaman di luar dokumen.')
  for(let i=first;i<=last;i++)pages.add(i-1)
 }
 return [...pages]
}
export const pdfBlob=(data:Uint8Array)=>new Blob([new Uint8Array(data)],{type:'application/pdf'})
export async function mergePdfs(files:File[]){
 const output=await PDFDocument.create()
 for(const file of files){const source=await PDFDocument.load(await file.arrayBuffer());for(const page of await output.copyPages(source,source.getPageIndices()))output.addPage(page)}
 return pdfBlob(await output.save({useObjectStreams:true}))
}
export async function extractPdf(file:File,range:string){
 const source=await PDFDocument.load(await file.arrayBuffer()),output=await PDFDocument.create()
 for(const page of await output.copyPages(source,parsePages(range,source.getPageCount())))output.addPage(page)
 return pdfBlob(await output.save({useObjectStreams:true}))
}
export async function rotatePdf(file:File,range:string,angle:number){
 const source=await PDFDocument.load(await file.arrayBuffer())
 for(const i of parsePages(range,source.getPageCount())){const page=source.getPage(i);page.setRotation(degrees((page.getRotation().angle+angle)%360))}
 return pdfBlob(await source.save({useObjectStreams:true}))
}
export async function imagePdf(files:File[]){
 const output=await PDFDocument.create()
 for(const file of files){
  const bytes=await file.arrayBuffer()
  const image=file.type==='image/png'||/\.png$/i.test(file.name)?await output.embedPng(bytes):await output.embedJpg(bytes)
  const portrait=image.width<=image.height,page=output.addPage(portrait?[595.28,841.89]:[841.89,595.28])
  const {width,height}=page.getSize(),scale=Math.min((width-40)/image.width,(height-40)/image.height)
  page.drawImage(image,{x:(width-image.width*scale)/2,y:(height-image.height*scale)/2,width:image.width*scale,height:image.height*scale})
 }
 return pdfBlob(await output.save({useObjectStreams:true}))
}

