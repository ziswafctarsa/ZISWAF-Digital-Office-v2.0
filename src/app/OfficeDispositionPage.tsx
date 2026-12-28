import {useCallback,useEffect,useMemo,useState,type FormEvent} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import {jsPDF} from 'jspdf'
import {CheckCircle2,ClipboardList,Download,FileText,Plus,Send} from 'lucide-react'
import {formatDate} from '../features/demo'
import {downloadBlob,documentFilename} from '../features/letterExport'
import type {DispositionSheetData} from '../features/secretariat'
import type {OfficeCategory,OfficeDocument,OfficeProfile} from '../lib/officeBackend'

type Person = {id:string;display_name:string}
type DispositionRow = {
 id:string
 document_id:string
 sender_id:string
 recipient_id:string
 instructions:string
 state:'open'|'completed'
 created_at:string
}

const priorityOptions=['Penting','Sangat Penting','Rahasia']
const todayWib=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta'}).format(new Date())

function newSheet(doc:OfficeDocument|undefined):DispositionSheetData{
 return {
  from:doc?.party||'',
  number:doc?.number||'',
  letterDate:doc?.document_date||'',
  other:'',
  receivedDate:todayWib(),
  agendaNumber:'',
  priority:[],
  subject:doc?.subject||'',
  officer:'',
  initials:'',
  issuedDate:todayWib(),
  notes:'',
  followUp:'',
 }
}

type DisplayField={text:string;x:number;y:number;width:number;size?:number;lines?:number}
function fieldsFor(sheet:DispositionSheetData,target:string):DisplayField[]{
 const date=(value:string)=>value?formatDate(value):''
 return [
  {text:sheet.from,x:218,y:150,width:185},
  {text:sheet.number,x:218,y:171,width:185},
  {text:date(sheet.letterDate),x:218,y:192,width:185},
  {text:sheet.other,x:218,y:212,width:185,lines:2},
  {text:date(sheet.receivedDate),x:535,y:187,width:310},
  {text:sheet.agendaNumber,x:535,y:207,width:310},
  ...sheet.priority.map(value=>({text:'X',x:({Penting:466,'Sangat Penting':558,Rahasia:684}[value]||464),y:248,width:12,size:10})),
  {text:sheet.subject,x:190,y:295,width:650,lines:1},
  {text:sheet.officer,x:417,y:350,width:135,lines:2},
  {text:sheet.initials,x:569,y:350,width:74,lines:2},
  {text:date(sheet.issuedDate),x:658,y:350,width:190},
  {text:sheet.notes,x:119,y:450,width:723,lines:5},
  {text:target+(sheet.followUp?' — '+sheet.followUp:''),x:417,y:550,width:424,lines:3},
 ]
}

async function exportSheet(sheet:DispositionSheetData,target:string){
 const response=await fetch('/brand/disposition-sheet.png')
 if(!response.ok)throw Error('Aset lembar disposisi tidak ditemukan.')
 const doc=new jsPDF({unit:'mm',format:[210,165],orientation:'landscape',compress:true})
 doc.addImage(new Uint8Array(await response.arrayBuffer()),'PNG',0,0,210,165)
 doc.setFont('helvetica','normal');doc.setTextColor(22,35,48)
 const overflow:DisplayField[]=[]
 for(const field of fieldsFor(sheet,target)){
  doc.setFontSize((field.size||13)*595.28/993)
  const lines=doc.splitTextToSize(field.text,field.width/993*210) as string[]
  doc.text(lines.slice(0,field.lines||1),field.x/993*210,field.y/780*165,{baseline:'top'})
  if(lines.length>(field.lines||1))overflow.push({...field,text:lines.slice(field.lines||1).join(' ')})
 }
 if(overflow.length){
  doc.addPage('a4','portrait');doc.setFontSize(15);doc.text('Lampiran Lembar Disposisi',18,20)
  let y=34;doc.setFontSize(11)
  for(const field of overflow){
   const lines=doc.splitTextToSize(field.text,174) as string[]
   for(const line of lines){if(y>278){doc.addPage('a4','portrait');y=20}doc.text(line,18,y);y+=6}
   y+=4
  }
 }
 downloadBlob(doc.output('blob'),documentFilename('Disposisi - '+(sheet.subject||sheet.number),'pdf'))
}

export function OfficeDispositionPage({client,profile,documents,categories,writesEnabled,refresh,onOpen,onChanged,onCreateIncoming}:{
 client:SupabaseClient
 profile:OfficeProfile
 documents:OfficeDocument[]
 categories:OfficeCategory[]
 writesEnabled:boolean
 refresh:number
 onOpen:(document:OfficeDocument)=>void
 onChanged:()=>void
 onCreateIncoming:()=>void
}){
 const [tab,setTab]=useState<'queue'|'sheet'>('queue')
 const [rows,setRows]=useState<DispositionRow[]>([])
 const [directory,setDirectory]=useState<Person[]>([])
 const [loading,setLoading]=useState(true)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [message,setMessage]=useState('')

 const activeDocs=useMemo(()=>[...documents.filter(d=>d.status!=='archived')].sort((a,b)=>{
  if(a.category_id==='incoming'&&b.category_id!=='incoming')return -1
  if(b.category_id==='incoming'&&a.category_id!=='incoming')return 1
  return b.document_date.localeCompare(a.document_date)
 }),[documents])

 const [selectedDocId,setSelectedDocId]=useState(()=>activeDocs[0]?.id||'')
 const [recipientId,setRecipientId]=useState('')
 const [instructions,setInstructions]=useState('')
 const [sheetDocId,setSheetDocId]=useState(()=>activeDocs[0]?.id||'')
 const [sheet,setSheet]=useState<DispositionSheetData>(()=>newSheet(activeDocs[0]))
 const [sheetTarget,setSheetTarget]=useState('')
 const [sheetMessage,setSheetMessage]=useState('')

 const canDispatch=writesEnabled&&['administrator','secretariat','leadership'].includes(profile.role_id)

 useEffect(()=>{
  if(!selectedDocId&&activeDocs[0])setSelectedDocId(activeDocs[0].id)
  if(!sheetDocId&&activeDocs[0]){setSheetDocId(activeDocs[0].id);setSheet(newSheet(activeDocs[0]))}
 },[activeDocs,selectedDocId,sheetDocId])

 const loadDispositions=useCallback(async(signal?:AbortSignal)=>{
  const q=client.from('dispositions').select('id,document_id,sender_id,recipient_id,instructions,state,created_at').order('created_at',{ascending:false})
  const res=await (signal?q.abortSignal(signal):q)
  if(signal?.aborted)return
  if(res.error)throw res.error
  setRows((res.data||[]) as DispositionRow[])
 },[client])

 useEffect(()=>{
  const controller=new AbortController()
  setLoading(true);setError('')
  void loadDispositions(controller.signal).catch(()=>{
   if(!controller.signal.aborted)setError('Daftar disposisi belum dapat dimuat.')
  }).finally(()=>{
   if(!controller.signal.aborted)setLoading(false)
  })
  return()=>controller.abort()
 },[loadDispositions,refresh])

 useEffect(()=>{
  if(!canDispatch)return
  const controller=new AbortController()
  void client.rpc('office_recipients').abortSignal(controller.signal).then(res=>{
   if(controller.signal.aborted)return
   if(res.error)setError('Daftar penerima disposisi belum dapat dimuat.')
   else setDirectory((res.data||[]) as Person[])
  })
  return()=>controller.abort()
 },[client,canDispatch,refresh])

 const nameFor=(id:string)=>directory.find(p=>p.id===id)?.display_name||(id===profile.id?profile.display_name:'Penerima')
 const catLabel=(id:string)=>categories.find(c=>c.id===id)?.label||id

 const sendDisposition=async(e:FormEvent)=>{
  e.preventDefault()
  if(!selectedDocId||!recipientId||!instructions.trim()||busy)return
  setBusy(true);setError('');setMessage('')
  try{
   const res=await client.rpc('office_disposition',{
    p_id:crypto.randomUUID(),
    p_document:selectedDocId,
    p_recipient:recipientId,
    p_instructions:instructions.trim(),
    p_complete:false,
   })
   if(res.error)throw res.error
   setInstructions('')
   setMessage('Disposisi berhasil dikirim.')
   onChanged()
   await loadDispositions()
  }catch(err){
   setError((err as Error).message||'Disposisi gagal dikirim.')
  }finally{
   setBusy(false)
  }
 }

 const completeDisposition=async(row:DispositionRow)=>{
  setBusy(true);setError('');setMessage('')
  try{
   const res=await client.rpc('office_disposition',{
    p_id:row.id,
    p_document:row.document_id,
    p_recipient:row.recipient_id,
    p_instructions:'',
    p_complete:true,
   })
   if(res.error)throw res.error
   setMessage('Disposisi ditandai selesai.')
   onChanged()
   await loadDispositions()
  }catch(err){
   setError((err as Error).message||'Disposisi gagal diselesaikan.')
  }finally{
   setBusy(false)
  }
 }

 const pickSheetDoc=(id:string)=>{
  setSheetDocId(id)
  const doc=activeDocs.find(d=>d.id===id)
  if(doc)setSheet(old=>({...old,from:doc.party,number:doc.number||'',letterDate:doc.document_date,subject:doc.subject}))
 }

 const setSheetField=<K extends keyof DispositionSheetData,>(key:K,value:DispositionSheetData[K])=>setSheet(old=>({...old,[key]:value}))

 const openRows=rows.filter(r=>r.state==='open')
 const doneRows=rows.filter(r=>r.state==='completed')

 return <>
  <div className="filters" role="tablist" aria-label="Mode disposisi" style={{padding:'0 0 12px'}}>
   <button type="button" role="tab" aria-selected={tab==='queue'} className={tab==='queue'?'primary':'secondary'} onClick={()=>setTab('queue')}>
    <ClipboardList size={16}/> Daftar &amp; kirim disposisi ({openRows.length})
   </button>
   <button type="button" role="tab" aria-selected={tab==='sheet'} className={tab==='sheet'?'primary':'secondary'} onClick={()=>setTab('sheet')}>
    <FileText size={16}/> Lembar disposisi resmi (PDF)
   </button>
  </div>

  {tab==='queue'?<>
   {canDispatch&&<section className="panel ops-panel">
    <h2><Send size={18}/> Buat disposisi baru</h2>
    {error&&<p role="alert" className="office-auth-message">{error}</p>}
    {message&&<p role="status" className="drive-notice">{message}</p>}
    {!activeDocs.length?<div className="empty" style={{padding:'20px 12px'}}>
     <p>Belum ada dokumen aktif untuk didisposisikan. Catat Surat Masuk terlebih dahulu.</p>
     <button type="button" className="primary" onClick={onCreateIncoming}><Plus size={16}/> Catat Surat Masuk</button>
    </div>:<form className="stage03-dialog" style={{overflow:'visible',maxHeight:'none'}} onSubmit={sendDisposition}>
     <div className="stage03-fields">
      <label>Dokumen sumber
       <select value={selectedDocId} onChange={e=>setSelectedDocId(e.target.value)} required>
        <option value="">Pilih dokumen</option>
        {activeDocs.map(doc=><option key={doc.id} value={doc.id}>[{catLabel(doc.category_id)}] {doc.subject}{doc.number?' ('+doc.number+')':''}</option>)}
       </select>
      </label>
      <label>Tujuan disposisi
       <select value={recipientId} onChange={e=>setRecipientId(e.target.value)} required>
        <option value="">Pilih penerima</option>
        {directory.map(person=><option key={person.id} value={person.id}>{person.display_name}</option>)}
       </select>
      </label>
     </div>
     <label>Instruksi / arahan disposisi
      <textarea rows={3} required maxLength={5000} value={instructions} onChange={e=>setInstructions(e.target.value)} placeholder="Tuliskan arahan atau tindak lanjut yang diminta…"/>
     </label>
     <div className="stage03-actions">
      <button type="submit" className="primary" disabled={busy||!selectedDocId||!recipientId||!instructions.trim()}>{busy?'Mengirim…':'Kirim disposisi'}</button>
      <button type="button" className="secondary" onClick={()=>setTab('sheet')}><FileText size={15}/> Buka lembar cetak PDF</button>
     </div>
    </form>}
   </section>}

   <section className="panel ops-panel">
    <h2>Disposisi aktif ({openRows.length})</h2>
    {loading?<p role="status" className="muted-small">Memuat disposisi…</p>:!openRows.length?<p className="muted-small">Belum ada disposisi terbuka.</p>:<div className="disposition-list">
     {openRows.map(row=>{
      const doc=documents.find(d=>d.id===row.document_id)
      const canComplete=writesEnabled&&(profile.role_id==='administrator'||row.recipient_id===profile.id)
      return <div className="module-row disposition-row" key={row.id}>
       <span className="context-icon blue"><ClipboardList size={18}/></span>
       <div>
        {doc?<button type="button" className="inline-link" onClick={()=>onOpen(doc)}>{doc.subject}</button>:<b>Dokumen</b>}
        <small>{nameFor(row.sender_id)} → {nameFor(row.recipient_id)} · {new Date(row.created_at).toLocaleDateString('id-ID')}</small>
        <p>{row.instructions}</p>
       </div>
       <div className="stage03-actions" style={{margin:0}}>
        {doc&&<button type="button" className="secondary" onClick={()=>onOpen(doc)}>Buka detail</button>}
        {canComplete&&<button type="button" className="primary" disabled={busy} onClick={()=>void completeDisposition(row)}><CheckCircle2 size={15}/> Tandai selesai</button>}
       </div>
      </div>
     })}
    </div>}
   </section>

   {doneRows.length>0&&<section className="panel ops-panel">
    <h2>Riwayat disposisi selesai ({doneRows.length})</h2>
    {doneRows.slice(0,15).map(row=>{
     const doc=documents.find(d=>d.id===row.document_id)
     return <div className="module-row disposition-row" key={row.id}>
      <span className="context-icon green"><CheckCircle2 size={18}/></span>
      <div>
       {doc?<button type="button" className="inline-link" onClick={()=>onOpen(doc)}>{doc.subject}</button>:<b>Dokumen</b>}
       <small>{nameFor(row.sender_id)} → {nameFor(row.recipient_id)} · Selesai</small>
       <p>{row.instructions}</p>
      </div>
     </div>
    })}
   </section>}
  </>:<div className="disposition-workspace">
   <form className="panel editor-form" onSubmit={e=>{e.preventDefault();void exportSheet(sheet,sheetTarget).catch(()=>setSheetMessage('PDF disposisi gagal dibuat.'))}}>
    <h2>Lembar disposisi ZISWAF CTARSA</h2>
    <label>Ambil data dari dokumen (opsional)
     <select value={sheetDocId} onChange={e=>pickSheetDoc(e.target.value)}>
      <option value="">Isi manual</option>
      {activeDocs.map(doc=><option key={doc.id} value={doc.id}>[{catLabel(doc.category_id)}] {doc.subject}</option>)}
     </select>
    </label>
    <div className="composer-fields">
     <label>Surat dari<input value={sheet.from} onChange={e=>setSheetField('from',e.target.value)}/></label>
     <label>No. Surat<input value={sheet.number} onChange={e=>setSheetField('number',e.target.value)}/></label>
     <label>Tgl. Surat<input type="date" value={sheet.letterDate} onChange={e=>setSheetField('letterDate',e.target.value)}/></label>
     <label>Tgl. diterima<input type="date" value={sheet.receivedDate} onChange={e=>setSheetField('receivedDate',e.target.value)}/></label>
     <label>No. Agenda<input value={sheet.agendaNumber} onChange={e=>setSheetField('agendaNumber',e.target.value)}/></label>
     <label>Lainnya<input value={sheet.other} onChange={e=>setSheetField('other',e.target.value)}/></label>
    </div>
    <fieldset className="disposition-priority"><legend>Sifat surat</legend>
     {priorityOptions.map(option=><label key={option}><input type="checkbox" checked={sheet.priority.includes(option)} onChange={e=>setSheetField('priority',e.target.checked?[...sheet.priority,option]:sheet.priority.filter(v=>v!==option))}/>{option}</label>)}
    </fieldset>
    <label>Perihal<input value={sheet.subject} onChange={e=>setSheetField('subject',e.target.value)}/></label>
    <div className="composer-fields">
     <label>Petugas otoritatif<input value={sheet.officer} onChange={e=>setSheetField('officer',e.target.value)}/></label>
     <label>Paraf<input value={sheet.initials} onChange={e=>setSheetField('initials',e.target.value)}/></label>
     <label>Tgl terbit disposisi<input type="date" value={sheet.issuedDate} onChange={e=>setSheetField('issuedDate',e.target.value)}/></label>
     <label>Penerima mandatori<input value={sheetTarget} onChange={e=>setSheetTarget(e.target.value)} placeholder="Nama penerima atau divisi"/></label>
    </div>
    <label>Catatan / arahan Direktur<textarea rows={4} value={sheet.notes} onChange={e=>setSheetField('notes',e.target.value)}/></label>
    <label>Tindak lanjut<textarea rows={3} value={sheet.followUp} onChange={e=>setSheetField('followUp',e.target.value)}/></label>
    {sheetMessage&&<p role="alert" className="paper-overflow">{sheetMessage}</p>}
    <button className="primary" type="submit"><Download size={16}/> Unduh PDF lembar disposisi</button>
   </form>
   <section className="panel disposition-preview">
    <div className="preview-toolbar">
     <div><b>Pratinjau lembar disposisi</b><p className="composer-hint">Desain resmi ZISWAF CTARSA</p></div>
     <button type="button" className="secondary" onClick={()=>void exportSheet(sheet,sheetTarget).catch(()=>setSheetMessage('PDF disposisi gagal dibuat.'))}><Download size={16}/> Unduh PDF</button>
    </div>
    <div className="disposition-paper-shell">
     <article className="disposition-paper" aria-label="Pratinjau lembar disposisi">
      <img src="/brand/disposition-sheet.png" alt="Lembar disposisi resmi ZISWAF CTARSA"/>
      {fieldsFor(sheet,sheetTarget).map((field,i)=><span className="disposition-overlay" key={i} style={{left:field.x/993*100+'%',top:field.y/780*100+'%',width:field.width/993*100+'%',fontSize:(field.size||13)/993*100+'cqw',WebkitLineClamp:field.lines||1}}>{field.text}</span>)}
     </article>
    </div>
   </section>
  </div>}
 </>
}
