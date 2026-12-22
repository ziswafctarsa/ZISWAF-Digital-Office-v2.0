import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Download, FileText, ImageOff } from 'lucide-react'
import type { PDFDocumentProxy, PDFDocumentLoadingTask, RenderTask } from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { attachmentPreviewKind } from './attachments'

function PdfPreview({file}:{file:File}){
 const [pdf,setPdf]=useState<PDFDocumentProxy|null>(null)
 const [page,setPage]=useState(1)
 const [error,setError]=useState('')
 const [loading,setLoading]=useState(true)
 const canvas=useRef<HTMLCanvasElement>(null)
 useEffect(()=>{
  let active=true
  let task:PDFDocumentLoadingTask|undefined
  setPdf(null);setPage(1);setError('');setLoading(true)
  void (async()=>{
   try{
    const pdfjs=await import('pdfjs-dist')
    if(!active)return
    pdfjs.GlobalWorkerOptions.workerSrc=pdfWorkerUrl
    const data=await file.arrayBuffer()
    if(!active)return
    task=pdfjs.getDocument({data,useSystemFonts:true})
    const document=await task.promise
    if(active)setPdf(document)
   }catch{if(active){setError('PDF tidak dapat dibuka. File mungkin rusak atau dilindungi sandi.');setLoading(false)}}
  })()
  return()=>{active=false;void task?.destroy().catch(()=>{})}
 },[file])
 useEffect(()=>{
  if(!pdf)return
  let active=true
  let render:RenderTask|undefined
  setLoading(true);setError('')
  void (async()=>{
   try{
    const pdfPage=await pdf.getPage(page)
    if(!active||!canvas.current)return
    const initial=pdfPage.getViewport({scale:1})
    const viewport=pdfPage.getViewport({scale:Math.min(2,1400/initial.width)})
    const element=canvas.current
    element.width=Math.ceil(viewport.width);element.height=Math.ceil(viewport.height)
    const context=element.getContext('2d')
    if(!context)throw new Error('Canvas tidak dapat digunakan')
    render=pdfPage.render({canvas:element,canvasContext:context,viewport})
    await render.promise
    if(active)setLoading(false)
   }catch{if(active){setError('Halaman PDF belum dapat ditampilkan.');setLoading(false)}}
  })()
  return()=>{active=false;render?.cancel()}
 },[pdf,page])
 return <div className="attachment-pdf">
  {pdf&&<div className="attachment-pdf-nav"><button className="icon-btn secondary" aria-label="Halaman PDF sebelumnya" disabled={page<=1||loading} onClick={()=>setPage(p=>p-1)}><ArrowLeft size={17}/></button><span>Halaman {page} dari {pdf.numPages}</span><button className="icon-btn secondary" aria-label="Halaman PDF berikutnya" disabled={page>=pdf.numPages||loading} onClick={()=>setPage(p=>p+1)}><ArrowRight size={17}/></button></div>}
  {loading&&<p className="attachment-loading" role="status">Memuat halaman PDF...</p>}
  {error&&<p className="attachment-loading" role="alert">{error}</p>}
  <canvas ref={canvas} aria-label={'Pratinjau PDF halaman '+page} hidden={loading||!!error}/>
 </div>
}

function TextPreview({file}:{file:File}){
 const [text,setText]=useState('')
 const [ready,setReady]=useState(false)
 const [error,setError]=useState(false)
 useEffect(()=>{
  let active=true
  setReady(false);setError(false)
  void file.slice(0,1024*1024).text().then(value=>{if(active){setText(value);setReady(true)}}).catch(()=>{if(active)setError(true)})
  return()=>{active=false}
 },[file])
 if(error)return <p className="attachment-loading" role="alert">Teks tidak dapat dibuka.</p>
 if(!ready)return <p className="attachment-loading" role="status">Memuat teks...</p>
 return <><pre className="attachment-text">{text}</pre>{file.size>1024*1024&&<p className="attachment-loading">Pratinjau menampilkan 1 MB pertama. Unduh file untuk membaca seluruh isi.</p>}</>
}

export function AttachmentPreview({name,file,onClose,persisted=false}:{name:string;file?:File;onClose:()=>void;persisted?:boolean}){
 const [url,setUrl]=useState('')
 const [imageError,setImageError]=useState(false)
 useEffect(()=>{
  setImageError(false)
  if(!file){setUrl('');return}
  const objectUrl=URL.createObjectURL(file)
  setUrl(objectUrl)
  return()=>URL.revokeObjectURL(objectUrl)
 },[file])
 if(!file)return <div className="empty attachment-unavailable"><FileText size={45}/><h3>Isi lampiran belum tersedia</h3><p>Lampiran ini hanya memiliki nama file. Buka pencatatan, pilih ulang file asli pada bagian Lampiran, lalu simpan.</p><button className="secondary" onClick={onClose}>Tutup</button></div>
 const kind=attachmentPreviewKind(file)
 return <div className="attachment-preview">
  <div className="attachment-preview-toolbar"><span>{file.size>=1000000?(file.size/1000000).toFixed(1)+' MB':Math.max(1,Math.round(file.size/1000))+' KB'} · {file.type||'File lampiran'}</span><a className="primary attachment-download" href={url||undefined} download={file.name} aria-disabled={!url}><Download size={16}/> Unduh file</a></div>
  {kind==='image'&&!imageError&&url&&<div className="attachment-image-frame"><img src={url} alt={'Pratinjau '+name} onError={()=>setImageError(true)}/></div>}
  {kind==='image'&&imageError&&<div className="empty"><ImageOff size={42}/><h3>Gambar tidak dapat ditampilkan</h3><p>Unduh file untuk membukanya di aplikasi gambar.</p></div>}
  {kind==='pdf'&&<PdfPreview file={file}/>}
  {kind==='text'&&<TextPreview file={file}/>}
  {kind==='download'&&<div className="empty"><FileText size={48}/><h3>Format ini perlu dibuka dengan aplikasi yang sesuai</h3><p>Unduh file asli untuk melihat isinya.</p></div>}
  <div className="attachment-preview-footer"><small>{persisted?"File tersimpan dalam arsip privat.":"File tersedia selama sesi lokal aplikasi."}</small><button className="secondary" onClick={onClose}>Tutup</button></div>
 </div>
}


