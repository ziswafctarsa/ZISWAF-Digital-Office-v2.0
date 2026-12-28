import {useEffect,useRef,useState,type PointerEvent as ReactPointerEvent} from 'react'
import {ChevronLeft,ChevronRight,Download,ImagePlus,RotateCcw,Trash2,Type,Upload} from 'lucide-react'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import {isUploadSizeWithinLimit} from '../domain/policy'
import {downloadBlob} from './letterExport'
import {applyPdfEdits,cssFontFor,detectPdfFont,type PdfFontFamily,type PdfImageOverlay,type PdfTextEdit} from './pdfEdit'

type PageDim = {width:number;height:number}

function sampleBackgroundHex(ctx:CanvasRenderingContext2D,xPx:number,yPx:number,wPx:number,hPx:number):string{
 try{
  const sx=Math.max(0,Math.min(ctx.canvas.width-1,Math.round(xPx-2)))
  const sy=Math.max(0,Math.min(ctx.canvas.height-1,Math.round(yPx-2)))
  const sample1=ctx.getImageData(sx,sy,1,1).data
  const sx2=Math.max(0,Math.min(ctx.canvas.width-1,Math.round(xPx+wPx+2)))
  const sy2=Math.max(0,Math.min(ctx.canvas.height-1,Math.round(yPx+hPx+2)))
  const sample2=ctx.getImageData(sx2,sy2,1,1).data
  const lum1=sample1[0]*0.299+sample1[1]*0.587+sample1[2]*0.114
  const lum2=sample2[0]*0.299+sample2[1]*0.587+sample2[2]*0.114
  const pick=lum1>=lum2?sample1:sample2
  const toHex=(n:number)=>n.toString(16).padStart(2,'0')
  return `#${toHex(pick[0])}${toHex(pick[1])}${toHex(pick[2])}`
 }catch{
  return '#ffffff'
 }
}

export function PdfEditor(){
 const [file,setFile]=useState<File|null>(null)
 const [bytes,setBytes]=useState<ArrayBuffer|null>(null)
 const [pageCount,setPageCount]=useState(0)
 const [pageIndex,setPageIndex]=useState(0)
 const [pageDim,setPageDim]=useState<PageDim>({width:595.28,height:841.89})
 const [textEdits,setTextEdits]=useState<PdfTextEdit[]>([])
 const [images,setImages]=useState<PdfImageOverlay[]>([])
 const [extractedPages,setExtractedPages]=useState<Set<number>>(()=>new Set())
 const [selectedTextId,setSelectedTextId]=useState<string|null>(null)
 const [selectedImageId,setSelectedImageId]=useState<string|null>(null)
 const [busy,setBusy]=useState(false)
 const [saving,setSaving]=useState(false)
 const [message,setMessage]=useState('')
 const canvasRef=useRef<HTMLCanvasElement>(null)
 const stageRef=useRef<HTMLDivElement>(null)
 const imageInputRef=useRef<HTMLInputElement>(null)
 const dragRef=useRef<{
  kind:'text'|'image'|'resize'
  id:string
  startClientX:number
  startClientY:number
  origX:number
  origY:number
  origW:number
  origH:number
  aspect:number
 }|null>(null)

 const loadFile=async(picked:File|undefined)=>{
  if(!picked)return
  if(!isUploadSizeWithinLimit(picked.size)){
   setMessage('Ukuran file PDF harus 1 byte hingga 50 MB.')
   return
  }
  setBusy(true);setMessage('')
  try{
   const buf=await picked.arrayBuffer()
   setFile(picked)
   setBytes(buf)
   setPageIndex(0)
   setTextEdits([])
   setImages([])
   setExtractedPages(new Set())
   setSelectedTextId(null)
   setSelectedImageId(null)
  }catch{
   setMessage('File PDF tidak dapat dibaca.')
  }finally{
   setBusy(false)
  }
 }

 useEffect(()=>{
  if(!bytes)return
  let cancelled=false
  const render=async()=>{
   setBusy(true)
   try{
    const pdfjs=await import('pdfjs-dist')
    pdfjs.GlobalWorkerOptions.workerSrc=pdfWorkerUrl
    const task=pdfjs.getDocument({data:bytes.slice(0),useSystemFonts:true})
    const doc=await task.promise
    if(cancelled){await task.destroy();return}
    setPageCount(doc.numPages)
    const page=await doc.getPage(pageIndex+1)
    const base=page.getViewport({scale:1})
    setPageDim({width:base.width,height:base.height})
    const renderScale=Math.min(2,1400/Math.max(base.width,base.height))
    const viewport=page.getViewport({scale:renderScale})
    const canvas=canvasRef.current
    if(canvas){
     canvas.width=Math.ceil(viewport.width)
     canvas.height=Math.ceil(viewport.height)
     const ctx=canvas.getContext('2d')
     if(ctx){
      await page.render({canvas,canvasContext:ctx,viewport,background:'#ffffff'}).promise
      if(!cancelled&&!extractedPages.has(pageIndex)){
       const tc=await page.getTextContent()
       const styles=(tc.styles||{}) as Record<string,{fontFamily?:string}>
       type RawRun = {str:string;x:number;y:number;w:number;h:number;fontSize:number;fontName:string;cssFamily?:string}
       const runs:RawRun[]=[]
       for(const raw of tc.items){
        if(!('str' in raw)||!raw.str.trim())continue
        const tx=raw.transform
        const fontSize=Math.max(6,Math.hypot(tx[2],tx[3])||Math.hypot(tx[0],tx[1])||11)
        const h=Math.max(fontSize*1.15,raw.height||fontSize*1.15)
        const w=Math.max(8,raw.width||raw.str.length*fontSize*0.52)
        const x=tx[4]
        const y=base.height-tx[5]-fontSize*0.88
        runs.push({str:raw.str,x,y,w,h,fontSize,fontName:raw.fontName||'',cssFamily:styles[raw.fontName||'']?.fontFamily})
       }
       // Gabungkan potongan teks pada baris & font yang sama agar nyaman diedit seperti Acrobat
       runs.sort((a,b)=>Math.abs(a.y-b.y)<=3?a.x-b.x:a.y-b.y)
       const grouped:PdfTextEdit[]=[]
       for(const run of runs){
        const prev=grouped[grouped.length-1]
        const detected=detectPdfFont(run.fontName,run.cssFamily)
        const sameLine=prev&&Math.abs(prev.origY-run.y)<=Math.max(3,run.fontSize*0.35)&&Math.abs(prev.fontSize-run.fontSize)<=1.5
        const gap=prev?run.x-(prev.origX+prev.origW):999
        if(sameLine&&gap>=-4&&gap<=run.fontSize*1.8&&prev.fontFamily===detected.fontFamily&&prev.bold===detected.bold){
         const joiner=gap>run.fontSize*0.18&&!prev.text.endsWith(' ')&&!run.str.startsWith(' ')?' ':''
         prev.text+=joiner+run.str
         prev.originalText=prev.text
         prev.origW=Math.max(prev.origW,run.x+run.w-prev.origX)
         prev.origH=Math.max(prev.origH,run.h)
        }else{
         const bg=sampleBackgroundHex(ctx,run.x*renderScale,run.y*renderScale,run.w*renderScale,run.h*renderScale)
         grouped.push({
          id:`p${pageIndex}-${grouped.length}-${Math.round(run.x)}-${Math.round(run.y)}`,
          pageIndex,
          origX:run.x,
          origY:run.y,
          origW:run.w,
          origH:run.h,
          x:run.x,
          y:run.y,
          text:run.str,
          originalText:run.str,
          fontFamily:detected.fontFamily,
          bold:detected.bold,
          italic:detected.italic,
          fontSize:Math.round(run.fontSize*10)/10,
          color:'#111827',
          bgColor:bg,
         })
        }
       }
       setTextEdits(old=>[...old.filter(item=>item.pageIndex!==pageIndex||item.isNew),...grouped])
       setExtractedPages(old=>new Set(old).add(pageIndex))
      }
     }
    }
    page.cleanup()
    await task.destroy()
   }catch{
    if(!cancelled)setMessage('Halaman PDF gagal dimuat.')
   }finally{
    if(!cancelled)setBusy(false)
   }
  }
  void render()
  return()=>{cancelled=true}
 },[bytes,pageIndex])

 const pageTexts=textEdits.filter(t=>t.pageIndex===pageIndex)
 const pageImages=images.filter(i=>i.pageIndex===pageIndex)
 const selectedText=textEdits.find(t=>t.id===selectedTextId)||null
 const selectedImage=images.find(i=>i.id===selectedImageId)||null

 const updateText=(id:string,patch:Partial<PdfTextEdit>)=>{
  setTextEdits(old=>old.map(item=>item.id===id?{...item,...patch}:item))
 }
 const updateImage=(id:string,patch:Partial<PdfImageOverlay>)=>{
  setImages(old=>old.map(item=>item.id===id?{...item,...patch}:item))
 }

 const addNewText=()=>{
  const id=crypto.randomUUID()
  const item:PdfTextEdit={
   id,pageIndex,isNew:true,
   origX:60,origY:60,origW:180,origH:20,
   x:60,y:60,
   text:'Teks baru',originalText:'',
   fontFamily:'helvetica',bold:false,italic:false,fontSize:12,
   color:'#111827',bgColor:'#ffffff',
  }
  setTextEdits(old=>[...old,item])
  setSelectedTextId(id)
  setSelectedImageId(null)
 }

 const addPhoto=async(picked:File|undefined)=>{
  if(!picked)return
  if(!['image/png','image/jpeg'].includes(picked.type)){
   setMessage('Gunakan foto format PNG atau JPG.')
   return
  }
  if(picked.size>20_000_000){
   setMessage('Ukuran foto maksimal 20 MB.')
   return
  }
  setMessage('')
  try{
   const rawBytes=new Uint8Array(await picked.arrayBuffer())
   const dataUrl=await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(String(reader.result))
    reader.onerror=()=>reject(new Error('Gagal membaca foto'))
    reader.readAsDataURL(picked)
   })
   const bitmap=await createImageBitmap(picked)
   const aspect=bitmap.width/Math.max(1,bitmap.height)
   bitmap.close()
   const width=Math.min(180,pageDim.width*0.35)
   const height=width/aspect
   const id=crypto.randomUUID()
   setImages(old=>[...old,{
    id,pageIndex,name:picked.name,dataUrl,
    mime:picked.type as 'image/png'|'image/jpeg',
    bytes:rawBytes,
    x:Math.max(24,(pageDim.width-width)/2),
    y:Math.max(24,(pageDim.height-height)/3),
    width,height,aspect,
   }])
   setSelectedImageId(id)
   setSelectedTextId(null)
  }catch{
   setMessage('Foto tidak dapat dimuat.')
  }
 }

 const startDrag=(e:ReactPointerEvent,kind:'text'|'image'|'resize',id:string,x:number,y:number,w:number,h:number,aspect=1)=>{
  e.stopPropagation()
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  dragRef.current={kind,id,startClientX:e.clientX,startClientY:e.clientY,origX:x,origY:y,origW:w,origH:h,aspect}
 }

 const onPointerMove=(e:ReactPointerEvent)=>{
  const drag=dragRef.current
  const stage=stageRef.current
  if(!drag||!stage)return
  const rect=stage.getBoundingClientRect()
  if(!rect.width||!rect.height)return
  const dx=((e.clientX-drag.startClientX)/rect.width)*pageDim.width
  const dy=((e.clientY-drag.startClientY)/rect.height)*pageDim.height
  if(drag.kind==='text'){
   updateText(drag.id,{
    x:Math.max(0,Math.min(pageDim.width-20,drag.origX+dx)),
    y:Math.max(0,Math.min(pageDim.height-14,drag.origY+dy)),
   })
  }else if(drag.kind==='image'){
   updateImage(drag.id,{
    x:Math.max(0,Math.min(pageDim.width-drag.origW,drag.origX+dx)),
    y:Math.max(0,Math.min(pageDim.height-drag.origH,drag.origY+dy)),
   })
  }else if(drag.kind==='resize'){
   const nextW=Math.max(28,Math.min(pageDim.width-drag.origX,drag.origW+dx))
   const nextH=nextW/drag.aspect
   updateImage(drag.id,{width:nextW,height:nextH})
  }
 }

 const endDrag=()=>{dragRef.current=null}

 const savePdf=async()=>{
  if(!bytes)return
  setSaving(true);setMessage('')
  try{
   const blob=await applyPdfEdits(bytes,textEdits,images)
   const baseName=(file?.name||'dokumen').replace(/\.pdf$/i,'')
   downloadBlob(blob,`${baseName}-edit.pdf`)
   setMessage('PDF hasil edit berhasil diunduh.')
  }catch(err){
   setMessage((err as Error).message||'PDF gagal disimpan.')
  }finally{
   setSaving(false)
  }
 }

 const modifiedCount=textEdits.filter(t=>t.isNew||t.text!==t.originalText||Math.abs(t.x-t.origX)>0.5||Math.abs(t.y-t.origY)>0.5).length+images.length

 return <div className="pdf-editor">
  {!file?<label className="satset-picker">
   <Upload size={26}/>
   <strong>Pilih file PDF untuk diedit</strong>
   <small>Klik tulisan langsung di dalam PDF untuk mengubah teks mengikuti font asli, atau tambahkan foto &amp; teks baru.</small>
   <input type="file" accept=".pdf,application/pdf" onChange={e=>{void loadFile(e.target.files?.[0]);e.target.value=''}}/>
  </label>:<>
   <div className="pdf-editor-bar">
    <div className="pdf-editor-group">
     <button type="button" className="secondary" onClick={addNewText}><Type size={15}/> Tambah teks</button>
     <button type="button" className="secondary" onClick={()=>imageInputRef.current?.click()}><ImagePlus size={15}/> Tambah foto</button>
     <input ref={imageInputRef} type="file" accept="image/png,image/jpeg" hidden onChange={e=>{void addPhoto(e.target.files?.[0]);e.target.value=''}}/>
     <label className="secondary" style={{cursor:'pointer',margin:0}}>
      <Upload size={15}/> Ganti PDF
      <input type="file" accept=".pdf,application/pdf" hidden onChange={e=>{void loadFile(e.target.files?.[0]);e.target.value=''}}/>
     </label>
    </div>
    <div className="pdf-editor-group">
     {pageCount>1&&<div className="pdf-page-nav">
      <button type="button" className="icon-btn" aria-label="Halaman sebelumnya" disabled={busy||pageIndex<=0} onClick={()=>{setPageIndex(i=>i-1);setSelectedTextId(null);setSelectedImageId(null)}}><ChevronLeft size={17}/></button>
      <span>Hal {pageIndex+1} / {pageCount}</span>
      <button type="button" className="icon-btn" aria-label="Halaman berikutnya" disabled={busy||pageIndex>=pageCount-1} onClick={()=>{setPageIndex(i=>i+1);setSelectedTextId(null);setSelectedImageId(null)}}><ChevronRight size={17}/></button>
     </div>}
     <button type="button" className="primary" disabled={saving||busy} onClick={()=>void savePdf()}>
      <Download size={15}/> {saving?'Menyimpan…':`Simpan & Unduh PDF${modifiedCount?` (${modifiedCount})`:''}`}
     </button>
    </div>
   </div>

   {message&&<p role="status" className="drive-notice">{message}</p>}

   {selectedText&&<div className="pdf-inspector">
    <label className="pdf-inspector-text">Teks terpilih (font otomatis mengikuti PDF)
     <textarea rows={2} value={selectedText.text} onChange={e=>updateText(selectedText.id,{text:e.target.value})}/>
    </label>
    <div className="pdf-inspector-controls">
     <label>Font
      <select value={selectedText.fontFamily} onChange={e=>updateText(selectedText.id,{fontFamily:e.target.value as PdfFontFamily})}>
       <option value="helvetica">Sans-serif (Helvetica / Arial)</option>
       <option value="times">Serif (Times New Roman)</option>
       <option value="courier">Monospace (Courier)</option>
      </select>
     </label>
     <label>Ukuran
      <input type="number" min={6} max={72} step={0.5} value={selectedText.fontSize} onChange={e=>updateText(selectedText.id,{fontSize:Math.max(6,Number(e.target.value)||11)})}/>
     </label>
     <label>Warna
      <input type="color" value={selectedText.color} onChange={e=>updateText(selectedText.id,{color:e.target.value})}/>
     </label>
     <button type="button" className={selectedText.bold?'primary':'secondary'} onClick={()=>updateText(selectedText.id,{bold:!selectedText.bold})}><b>B</b></button>
     <button type="button" className={selectedText.italic?'primary':'secondary'} onClick={()=>updateText(selectedText.id,{italic:!selectedText.italic})}><i>I</i></button>
     {!selectedText.isNew&&<button type="button" className="secondary" onClick={()=>updateText(selectedText.id,{text:selectedText.originalText,x:selectedText.origX,y:selectedText.origY})}><RotateCcw size={14}/> Asli</button>}
     {selectedText.isNew&&<button type="button" className="secondary" onClick={()=>{setTextEdits(old=>old.filter(t=>t.id!==selectedText.id));setSelectedTextId(null)}}><Trash2 size={14}/> Hapus</button>}
    </div>
   </div>}

   {selectedImage&&<div className="pdf-inspector">
    <div className="pdf-inspector-controls">
     <strong>Foto: {selectedImage.name}</strong>
     <label style={{minWidth:150}}>Ukuran foto
      <input type="range" min={30} max={Math.round(pageDim.width)} value={Math.round(selectedImage.width)} onChange={e=>{
       const nextW=Number(e.target.value)
       updateImage(selectedImage.id,{width:nextW,height:nextW/selectedImage.aspect})
      }}/>
     </label>
     <button type="button" className="secondary" onClick={()=>{setImages(old=>old.filter(i=>i.id!==selectedImage.id));setSelectedImageId(null)}}><Trash2 size={14}/> Hapus foto</button>
    </div>
   </div>}

   <p className="composer-hint">Klik langsung teks mana saja di halaman PDF di bawah untuk mengedit, atau seret teks/foto untuk memindahkan posisinya.</p>

   <div className="pdf-stage-wrap">
    <div ref={stageRef} className="pdf-stage" style={{aspectRatio:`${pageDim.width} / ${pageDim.height}`}} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag} onClick={()=>{setSelectedTextId(null);setSelectedImageId(null)}}>
     <canvas ref={canvasRef} className="pdf-canvas"/>
     {pageTexts.map(item=>{
      const edited=item.isNew||item.text!==item.originalText||Math.abs(item.x-item.origX)>0.5||Math.abs(item.y-item.origY)>0.5
      const selected=selectedTextId===item.id
      return <div key={item.id}>
       {edited&&!item.isNew&&<span aria-hidden="true" className="pdf-text-mask" style={{
        left:`${(item.origX-2)/pageDim.width*100}%`,
        top:`${(item.origY-1.5)/pageDim.height*100}%`,
        width:`${(item.origW+4)/pageDim.width*100}%`,
        height:`${(item.origH+3)/pageDim.height*100}%`,
        background:item.bgColor||'#ffffff',
       }}/>}
       <button type="button" className={'pdf-text-box '+(selected?'selected ':'')+(edited?'edited':'')}
        style={{
         left:`${item.x/pageDim.width*100}%`,
         top:`${item.y/pageDim.height*100}%`,
         minWidth:`${item.origW/pageDim.width*100}%`,
         minHeight:`${item.origH/pageDim.height*100}%`,
         fontFamily:cssFontFor(item.fontFamily),
         fontWeight:item.bold?700:400,
         fontStyle:item.italic?'italic':'normal',
         fontSize:`${item.fontSize/pageDim.width*100}cqw`,
         color:edited?item.color:'transparent',
        }}
        onPointerDown={e=>{
         setSelectedTextId(item.id);setSelectedImageId(null)
         if(selected||item.isNew)startDrag(e,'text',item.id,item.x,item.y,item.origW,item.origH)
        }}
        onClick={e=>{e.stopPropagation();setSelectedTextId(item.id);setSelectedImageId(null)}}
       >{item.text||' '}</button>
      </div>
     })}
     {pageImages.map(img=>{
      const selected=selectedImageId===img.id
      return <div key={img.id} className={'pdf-image-box '+(selected?'selected':'')}
       style={{
        left:`${img.x/pageDim.width*100}%`,
        top:`${img.y/pageDim.height*100}%`,
        width:`${img.width/pageDim.width*100}%`,
        height:`${img.height/pageDim.height*100}%`,
       }}
       onPointerDown={e=>{setSelectedImageId(img.id);setSelectedTextId(null);startDrag(e,'image',img.id,img.x,img.y,img.width,img.height,img.aspect)}}
       onClick={e=>{e.stopPropagation();setSelectedImageId(img.id);setSelectedTextId(null)}}
      >
       <img src={img.dataUrl} alt={img.name} draggable={false}/>
       {selected&&<span className="pdf-resize-handle" title="Ubah ukuran" onPointerDown={e=>startDrag(e,'resize',img.id,img.x,img.y,img.width,img.height,img.aspect)}/>}
      </div>
     })}
    </div>
   </div>
  </>}
 </div>
}
