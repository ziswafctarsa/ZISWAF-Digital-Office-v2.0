import { useState } from 'react'
import { jsPDF } from 'jspdf'
import { ClipboardList, CheckCircle2, Download, Plus, Pencil, ArrowLeft } from 'lucide-react'
import type { Letter } from './demo'
import { formatDate } from './demo'
import type { Disposition, DispositionSheetData } from './secretariat'
import { downloadBlob, documentFilename } from './letterExport'

const priorityOptions=['Penting','Sangat Penting','Rahasia']
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta'}).format(new Date())
function newSheet(letter:Letter|undefined):DispositionSheetData{
 return {from:letter?.party||'',number:letter?.number||'',letterDate:letter?.date||'',other:'',receivedDate:today(),agendaNumber:'',priority:[],subject:letter?.subject||'',officer:'',initials:'',issuedDate:today(),notes:'',followUp:''}
}
type DisplayField={text:string;x:number;y:number;width:number;size?:number;lines?:number}
function fieldsFor(sheet:DispositionSheetData,target:string):DisplayField[]{
 const date=(value:string)=>value?formatDate(value):''
 return [
  {text:sheet.from,x:218,y:150,width:185},{text:sheet.number,x:218,y:171,width:185},{text:date(sheet.letterDate),x:218,y:192,width:185},{text:sheet.other,x:218,y:212,width:185,lines:2},
  {text:date(sheet.receivedDate),x:535,y:187,width:310},{text:sheet.agendaNumber,x:535,y:207,width:310},
  ...sheet.priority.map(value=>({text:'X',x:({Penting:466,'Sangat Penting':558,Rahasia:684}[value]||464),y:248,width:12,size:10})),
  {text:sheet.subject,x:190,y:295,width:650,lines:1},
  {text:sheet.officer,x:417,y:350,width:135,lines:2},{text:sheet.initials,x:569,y:350,width:74,lines:2},{text:date(sheet.issuedDate),x:658,y:350,width:190},
  {text:sheet.notes,x:119,y:450,width:723,lines:5},{text:target+(sheet.followUp?' — '+sheet.followUp:''),x:417,y:550,width:424,lines:3}
 ]
}
function SheetPreview({sheet,target}:{sheet:DispositionSheetData;target:string}){
 return <div className="disposition-paper-shell"><article className="disposition-paper" aria-label="Pratinjau lembar disposisi"><img src="/brand/disposition-sheet.png" alt="Lembar disposisi resmi ZISWAF CTARSA"/>{fieldsFor(sheet,target).map((field,i)=><span className="disposition-overlay" key={i} style={{left:field.x/993*100+'%',top:field.y/780*100+'%',width:field.width/993*100+'%',fontSize:(field.size||13)/993*100+'cqw',WebkitLineClamp:field.lines||1}}>{field.text}</span>)}</article></div>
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
type Props={letters:Letter[];dispositions:Disposition[];setDispositions:(rows:Disposition[])=>void;onDetail:(id:string)=>void}
export function DispositionPage({letters,dispositions,setDispositions,onDetail}:Props){
 const [current,setCurrent]=useState<Disposition|null>(null)
 const [message,setMessage]=useState('')
 const editable=current?.sheet
 const open=(record?:Disposition)=>{
  const letter=letters.find(item=>item.id===record?.letterId)||(record?undefined:letters.find(item=>item.category==='incoming')||letters[0])
  const sheet=record?.sheet||{...newSheet(letter),notes:record?.instruction||''}
  setCurrent(record?{...record,sheet}:{id:crypto.randomUUID(),letterId:letter?.id||'',target:'',due:today(),instruction:'',done:false,sheet})
  setMessage('')
 }
 const setField=<K extends keyof DispositionSheetData,>(key:K,value:DispositionSheetData[K])=>setCurrent(old=>old?.sheet?{...old,sheet:{...old.sheet,[key]:value}}:old)
 const selectLetter=(id:string)=>{
  const letter=letters.find(item=>item.id===id)
  setCurrent(old=>old?.sheet?{...old,letterId:id,sheet:{...old.sheet,from:letter?.party||'',number:letter?.number||'',letterDate:letter?.date||'',subject:letter?.subject||''}}:old)
 }
 const save=()=>{
  if(!current||!editable)return
  if(!current.letterId||!current.target.trim()||!editable.subject.trim()||!current.due){setMessage('Lengkapi dokumen, perihal, penerima mandatori, dan tenggat.');return}
  const record={...current,instruction:editable.notes||editable.followUp}
  setDispositions(dispositions.some(row=>row.id===record.id)?dispositions.map(row=>row.id===record.id?record:row):[record,...dispositions])
  setCurrent(null)
 }
 return <>
  <div className="page-heading"><div><h1>Disposisi Surat</h1><p>Lembar disposisi digital ZISWAF CTARSA.</p></div><button className="primary" onClick={()=>open()}><Plus size={17}/> Buat disposisi</button></div>
  {current&&editable?<><button className="text-btn back" onClick={()=>setCurrent(null)}><ArrowLeft size={16}/> Kembali ke daftar</button><div className="disposition-workspace">
   <form className="panel editor-form" onSubmit={e=>{e.preventDefault();save()}}>
    <h2>Isi lembar disposisi</h2>
    <label>Dokumen sumber<select value={current.letterId} onChange={e=>selectLetter(e.target.value)} required><option value="">Pilih dokumen</option>{letters.map(letter=><option key={letter.id} value={letter.id}>{letter.subject}</option>)}</select></label>
    <div className="composer-fields">
     <label>Surat dari<input value={editable.from} onChange={e=>setField('from',e.target.value)}/></label>
     <label>No. Surat<input value={editable.number} onChange={e=>setField('number',e.target.value)}/></label>
     <label>Tgl. Surat<input type="date" value={editable.letterDate} onChange={e=>setField('letterDate',e.target.value)}/></label>
     <label>Tgl. diterima<input type="date" value={editable.receivedDate} onChange={e=>setField('receivedDate',e.target.value)}/></label>
     <label>No. Agenda<input value={editable.agendaNumber} onChange={e=>setField('agendaNumber',e.target.value)}/></label>
     <label>Lainnya<input value={editable.other} onChange={e=>setField('other',e.target.value)}/></label>
    </div>
    <fieldset className="disposition-priority"><legend>Sifat surat</legend>{priorityOptions.map(option=><label key={option}><input type="checkbox" checked={editable.priority.includes(option)} onChange={e=>setField('priority',e.target.checked?[...editable.priority,option]:editable.priority.filter(value=>value!==option))}/>{option}</label>)}</fieldset>
    <label>Perihal<input value={editable.subject} required onChange={e=>setField('subject',e.target.value)}/></label>
    <div className="composer-fields">
     <label>Petugas otoritatif<input value={editable.officer} onChange={e=>setField('officer',e.target.value)}/></label>
     <label>Paraf<input value={editable.initials} onChange={e=>setField('initials',e.target.value)}/></label>
     <label>Tgl terbit disposisi<input type="date" value={editable.issuedDate} onChange={e=>setField('issuedDate',e.target.value)}/></label>
     <label>Tenggat tindak lanjut<input type="date" value={current.due} required onChange={e=>setCurrent({...current,due:e.target.value})}/></label>
    </div>
    <label>Catatan / arahan Direktur<textarea rows={4} value={editable.notes} onChange={e=>setField('notes',e.target.value)}/></label>
    <label>Penerima mandatori<input required value={current.target} onChange={e=>setCurrent({...current,target:e.target.value})}/></label>
    <label>Tindak lanjut<textarea rows={3} value={editable.followUp} onChange={e=>setField('followUp',e.target.value)}/></label>
    {message&&<p role="alert" className="paper-overflow">{message}</p>}
    <button className="primary" type="submit">Simpan disposisi</button>
   </form>
   <section className="panel disposition-preview"><div className="preview-toolbar"><div><b>Pratinjau lembar disposisi</b><p className="composer-hint">Desain asli ZISWAF CTARSA</p></div><button className="secondary" onClick={()=>void exportSheet(editable,current.target).catch(()=>setMessage('PDF disposisi gagal dibuat.'))}><Download size={16}/> Unduh PDF</button></div><SheetPreview sheet={editable} target={current.target}/></section>
  </div></>:<section className="panel module-panel"><h2>Daftar tindak lanjut</h2>{!dispositions.length&&<p className="muted-small">Belum ada disposisi.</p>}{dispositions.map(row=><div className="module-row disposition-row" key={row.id}><span className="context-icon blue"><ClipboardList size={20}/></span><div><button className="inline-link" onClick={()=>onDetail(row.letterId)}>{row.sheet?.subject||letters.find(letter=>letter.id===row.letterId)?.subject||'Dokumen'}</button><small>{row.target} · Tenggat {formatDate(row.due)}</small><p>{row.instruction}</p></div><button className="secondary" onClick={()=>open(row)}><Pencil size={15}/> Buka lembar</button><button className={row.done?'secondary':'primary'} onClick={()=>setDispositions(dispositions.map(item=>item.id===row.id?{...item,done:!item.done}:item))}>{row.done?<><CheckCircle2 size={15}/> Selesai</>:'Tandai selesai'}</button></div>)}</section>}
 </>
}

