import {createWorker,OEM,type Worker} from 'tesseract.js'
import workerUrl from 'tesseract.js/dist/worker.min.js?url'
import coreUrl from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url'
import indUrl from '@tesseract.js-data/ind/4.0.0_best_int/ind.traineddata.gz?url'
import engUrl from '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import {selectOcrPages} from './ocrPolicy'

export type Language='ind'|'eng'|'both'
export type OcrPage={page:number;text:string;confidence:number}
const languageAssets={ind:indUrl,eng:engUrl}
const absolute=(value:string)=>new URL(value,location.href).href

function interruptible<T>(promise:Promise<T>,signal:AbortSignal):Promise<T>{
  return new Promise((resolve,reject)=>{
    const abort=()=>reject(signal.reason)
    if(signal.aborted){abort();promise.catch(()=>{});return}
    signal.addEventListener('abort',abort,{once:true})
    void promise.then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort))
  })
}
function emptyCanvas(width:number,height:number){
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  return canvas
}
export function isOcrPdf(file:File){return file.type==='application/pdf'||/\.pdf$/i.test(file.name)}

export async function recognizeDocument({file,language,range,signal,onProgress,onPage}:{
  file:File;language:Language;range:string;signal:AbortSignal
  onProgress:(text:string,value:number|null)=>void;onPage:(page:OcrPage)=>void
}){
  let worker:Worker|undefined
  const engineDeadline=AbortSignal.any([signal,AbortSignal.timeout(180000)])
  const terminate=()=>{if(worker){const current=worker;worker=undefined;void current.terminate().catch(()=>{})}}
  engineDeadline.addEventListener('abort',terminate,{once:true})
  async function recognize(canvas:HTMLCanvasElement,page:number,position:number,count:number){
    try{
      engineDeadline.throwIfAborted()
      if(!worker){
        onProgress('Memuat mesin dan bahasa OCR…',null)
        const codes:('ind'|'eng')[]=language==='both'?['ind','eng']:[language]
        const models=await Promise.all(codes.map(async code=>{
          const response=await fetch(absolute(languageAssets[code]),{signal:engineDeadline})
          if(!response.ok)throw Error('Model bahasa tidak dapat dimuat.')
          return {code,data:new Uint8Array(await response.arrayBuffer())}
        }))
        const init=AbortSignal.any([engineDeadline,AbortSignal.timeout(30000)])
        const loading=new Promise<Worker>((resolve,reject)=>{
          void createWorker(models,OEM.LSTM_ONLY,{
            workerPath:absolute(workerUrl),corePath:absolute(coreUrl),workerBlobURL:false, cacheMethod:'none',
            logger:step=>{if(!engineDeadline.aborted&&step.status==='recognizing text')onProgress('Membaca halaman '+page+'…',(position+step.progress)/count)},
            errorHandler:()=>reject(Error('Mesin OCR gagal dimuat atau dijalankan.')),
          }).then(value=>{if(init.aborted)void value.terminate().catch(()=>{});else resolve(value)},reject)
        })
        worker=await interruptible(loading,init)
      }
      onProgress('Membaca halaman '+page+'…',position/count)
      const result=await interruptible(worker.recognize(canvas),engineDeadline)
      onPage({page,text:result.data.text.trim(),confidence:result.data.confidence})
    }finally{canvas.width=0;canvas.height=0}
  }

  try{
    if(isOcrPdf(file)){
      const pdfjs=await import('pdfjs-dist')
      pdfjs.GlobalWorkerOptions.workerSrc=pdfWorkerUrl
      const data=await file.arrayBuffer()
      engineDeadline.throwIfAborted()
      const task=pdfjs.getDocument({data,useSystemFonts:true})
      try{
        onProgress('Membuka PDF…',null)
        const pdf=await interruptible(task.promise,engineDeadline)
        const pages=selectOcrPages(range,pdf.numPages)
        for(const [position,pageNumber] of pages.entries()){
          const page=await interruptible(pdf.getPage(pageNumber),engineDeadline)
          try{
            const base=page.getViewport({scale:1})
            const viewport=page.getViewport({scale:Math.min(3,2600/Math.max(base.width,base.height))})
            const canvas=emptyCanvas(Math.ceil(viewport.width),Math.ceil(viewport.height))
            const render=page.render({canvas,viewport,background:'#ffffff'})
            try{await interruptible(render.promise,engineDeadline)}
            catch(error){render.cancel();await render.promise.catch(()=>{});canvas.width=0;canvas.height=0;throw error}
            await recognize(canvas,pageNumber,position,pages.length)
          }finally{page.cleanup()}
        }
      }finally{await task.destroy()}
    }else{
      const image=await createImageBitmap(file)
      try{
        engineDeadline.throwIfAborted()
        const scale=Math.min(1,2600/Math.max(image.width,image.height))
        const canvas=emptyCanvas(Math.max(1,Math.round(image.width*scale)),Math.max(1,Math.round(image.height*scale)))
        const ctx=canvas.getContext('2d')
        if(!ctx)throw Error('Gambar tidak dapat dibuka.')
        ctx.fillStyle='#ffffff'
        ctx.fillRect(0,0,canvas.width,canvas.height)
        ctx.drawImage(image,0,0,canvas.width,canvas.height)
        await recognize(canvas,1,0,1)
      }finally{image.close()}
    }
  }finally{
    engineDeadline.removeEventListener('abort',terminate)
    terminate()
  }
}
