import {useEffect,useRef,useState,type FormEvent} from 'react'
import {isOcrPdf,recognizeDocument,type Language,type OcrPage} from './ocrEngine'

const maxSize=50_000_000
const kind=(file:File)=>isOcrPdf(file)||/\.(png|jpe?g|webp)$/i.test(file.name)||/^image\/(png|jpeg|webp)$/.test(file.type)
const pageText=(pages:OcrPage[])=>pages.map(p=>'Halaman '+p.page+'\n'+(p.text||'[Tidak ada teks terbaca]')).join('\n\n')

async function demoFile(pdf:boolean){
  const canvas=document.createElement('canvas')
  canvas.width=1200
  canvas.height=650
  const ctx=canvas.getContext('2d')
  if(!ctx)throw Error('Gambar DEMO belum bisa dibuat.')
  ctx.fillStyle='white';ctx.fillRect(0,0,1200,650)
  ctx.fillStyle='#111';ctx.font='bold 56px Arial';ctx.fillText('DOKUMEN DEMO ZISWAF',70,145)
  ctx.font='40px Arial'
  ctx.fillText('Rapat koordinasi program pendidikan.',70,265)
  ctx.fillText('Catatan ini adalah data fiktif untuk uji OCR.',70,360)
  const image=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Gambar DEMO gagal dibuat.')),'image/png'))
  if(!pdf)return new File([image],'DEMO-OCR-ZISWAF.png',{type:'image/png'})
  const {PDFDocument}=await import('pdf-lib')
  const doc=await PDFDocument.create()
  const embedded=await doc.embedPng(await image.arrayBuffer())
  const page=doc.addPage([600,325])
  page.drawImage(embedded,{x:0,y:0,width:600,height:325})
  return new File([new Uint8Array(await doc.save())],'DEMO-OCR-ZISWAF.pdf',{type:'application/pdf'})
}

export function DocumentOcr(){
  const [file,setFile]=useState<File|null>(null)
  const [language,setLanguage]=useState<Language>('ind')
  const [range,setRange]=useState('1')
  const [busy,setBusy]=useState(false)
  const [progress,setProgress]=useState<{label:string;value:number|null}|null>(null)
  const [pages,setPages]=useState<OcrPage[]>([])
  const [text,setText]=useState('')
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [complete,setComplete]=useState(false)
  const controller=useRef<AbortController|null>(null)
  const fileInput=useRef<HTMLInputElement>(null)
  useEffect(()=>()=>controller.current?.abort(),[])

  function select(candidate:File|null,fromDemo=false){
    if(fromDemo&&fileInput.current)fileInput.current.value=''
    setFile(null);setError('');setPages([]);setText('');setNotice('');setProgress(null);setComplete(false);setRange('1')
    if(!candidate)return
    if(!kind(candidate)||candidate.size<1||candidate.size>maxSize){
      setError('Pilih PDF, PNG, JPG, atau WebP hingga 50 MB.')
      if(fileInput.current)fileInput.current.value=''
      return
    }
    setFile(candidate)
  }

  async function sample(pdf:boolean){
    setBusy(true)
    try{select(await demoFile(pdf),true)}
    catch{setError('Dokumen DEMO belum dapat dibuat.')}
    finally{setBusy(false)}
  }

  async function run(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    if(!file||busy)return
    const job=new AbortController()
    controller.current=job
    setBusy(true);setPages([]);setText('');setError('');setNotice('');setComplete(false)
    setProgress({label:'Menyiapkan dokumen…',value:null})
    const results:OcrPage[]=[]
    try{
      await recognizeDocument({file,language,range,signal:job.signal,
        onProgress:(label,value)=>setProgress({label,value}),
        onPage:page=>{results.push(page);setPages([...results]);setText(pageText(results))},
      })
      setComplete(true)
      setNotice(results.some(p=>p.text)?'OCR selesai. Periksa hasil sebelum digunakan.':'OCR selesai, tetapi tidak menemukan teks yang terbaca.')
    }catch(reason){
      if(job.signal.aborted)setNotice('OCR dihentikan. Halaman yang sudah terbaca tetap tersedia.')
      else if(reason instanceof DOMException&&reason.name==='TimeoutError')setError('Waktu OCR habis. Coba jumlah halaman yang lebih sedikit.')
      else if(reason instanceof Error&&reason.name==='PasswordException')setError('PDF terkunci. Gunakan PDF yang bisa dibuka tanpa kata sandi.')
      else setError(reason instanceof Error?reason.message:'Dokumen belum bisa dibaca. Coba file lain.')
    }finally{
      if(controller.current===job){controller.current=null;setProgress(null);setBusy(false)}
    }
  }

  async function copy(){
    try{await navigator.clipboard.writeText(text);setNotice('Teks disalin.')}
    catch{setNotice('Penyalinan otomatis gagal. Blok teks atau gunakan Unduh TXT.')}
  }

  function download(){
    const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}))
    const link=document.createElement('a')
    link.href=url
    link.download=(file?.name.replace(/\.[^.]+$/,'')||'dokumen')+'-OCR.txt'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  }

  return <section className="panel office-planning" aria-label="OCR dokumen">
    <p>Baca teks dari scan PDF atau gambar. File dan hasil diproses di browser tanpa dikirim ke server atau disimpan ke register.</p>
    <form className="office-planning-form" onSubmit={run}>
      <div className="stage03-fields">
        <label>File dokumen<input ref={fileInput} type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
          disabled={busy} onChange={event=>select(event.target.files?.[0]||null)}/></label>
        <label>Bahasa OCR<select value={language} disabled={busy} onChange={event=>setLanguage(event.target.value as Language)}>
          <option value="ind">Indonesia</option><option value="eng">Inggris</option><option value="both">Indonesia dan Inggris</option>
        </select></label>
        {file&&isOcrPdf(file)&&<label>Halaman PDF<input value={range} disabled={busy} onChange={event=>setRange(event.target.value)}
          maxLength={18} required placeholder="1 atau 2-5"/></label>}
      </div>
      {file&&<p>{file.name}</p>}
      <div className="stage03-actions">
        <button className="primary" disabled={busy||!file}>Baca teks</button>
        {busy&&controller.current&&<button type="button" className="secondary" onClick={()=>controller.current?.abort()}>Hentikan OCR</button>}
        <button type="button" className="secondary" disabled={busy} onClick={()=>void sample(false)}>Pakai gambar DEMO</button>
        <button type="button" className="secondary" disabled={busy} onClick={()=>void sample(true)}>Pakai PDF DEMO</button>
      </div>
    </form>
    {error&&<p role="alert" className="office-auth-message">{error}</p>}
    {notice&&<p role="status">{notice}</p>}
    {progress&&<div role="status"><p>{progress.label}</p><progress aria-label="Progres OCR" max={1} value={progress.value??undefined}/></div>}
    {!!pages.length&&<div className="office-planning-form">
      <h2>Hasil OCR {complete?'':'(sementara)'}</h2>
      <p>{pages.map(page=>'Halaman '+page.page+' · estimasi '+Math.round(page.confidence)+'%').join(' | ')}</p>
      <label>Teks hasil OCR<textarea rows={12} value={text} readOnly={busy} onChange={event=>setText(event.target.value)}/></label>
      <div className="stage03-actions">
        <button type="button" className="secondary" disabled={!text||busy} onClick={()=>void copy()}>Salin teks</button>
        <button type="button" className="secondary" disabled={!text||busy} onClick={download}>Unduh TXT</button>
      </div>
    </div>}
  </section>
}
