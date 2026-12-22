import {PDFDocument} from 'pdf-lib'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import {pdfBlob} from './pdfCore'
export * from './pdfCore'
export async function compressPdf(file:File,quality:'lossless'|'medium'|'small',onPage:(done:number,total:number)=>void){
 const original=await file.arrayBuffer()
 if(quality==='lossless'){
  const doc=await PDFDocument.load(original),result=pdfBlob(await doc.save({useObjectStreams:true,addDefaultPage:false}))
  return result.size<file.size?result:new Blob([original],{type:'application/pdf'})
 }
 const pdfjs=await import('pdfjs-dist');pdfjs.GlobalWorkerOptions.workerSrc=pdfWorkerUrl
 const task=pdfjs.getDocument({data:original.slice(0),useSystemFonts:true})
 const output=await PDFDocument.create()
 try{
  const source=await task.promise
  for(let pageNo=1;pageNo<=source.numPages;pageNo++){
   const sourcePage=await source.getPage(pageNo),base=sourcePage.getViewport({scale:1})
   const scale=Math.min(quality==='medium'?1.5:1,2400/Math.max(base.width,base.height))
   const viewport=sourcePage.getViewport({scale}),canvas=document.createElement('canvas')
   canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height)
   const context=canvas.getContext('2d');if(!context)throw Error('Kanvas tidak tersedia')
   await sourcePage.render({canvas,canvasContext:context,viewport,background:'#ffffff'}).promise
   const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Halaman gagal dikompres')),'image/jpeg',quality==='medium'?0.78:0.55))
   const image=await output.embedJpg(await blob.arrayBuffer()),page=output.addPage([base.width,base.height]);page.drawImage(image,{x:0,y:0,width:base.width,height:base.height})
   canvas.width=0;canvas.height=0;sourcePage.cleanup();onPage(pageNo,source.numPages)
  }
  const result=pdfBlob(await output.save({useObjectStreams:true}))
  return result.size<file.size?result:new Blob([original],{type:'application/pdf'})
 }finally{await task.destroy()}
}

