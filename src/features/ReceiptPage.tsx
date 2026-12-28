import {useEffect, useRef, useState, type FormEvent} from 'react'
import {Download,ReceiptText,Plus,Trash2} from 'lucide-react'
import {downloadBlob} from './letterExport'
import {amountWords,LAST_RECEIPT_NUMBER,money,nextReceiptNumber,receiptNotes,receiptPrayer,receiptRows,receiptItems,receiptTotal,receiptAddress,receiptPhone,emptyReceiptItem,type Receipt,type ReceiptFields,type ReceiptItem} from './receipt'
import {createReceiptPdf,createReceiptWord} from './receiptExport'

const storageKey='ziswaf.receipts.v1'
function loadReceipts():Receipt[]{try{return JSON.parse(localStorage.getItem(storageKey)||'[]') as Receipt[]}catch{return []}}
function blank():ReceiptFields{
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta'}).format(new Date())
 const item={...emptyReceiptItem(),description:'Zakat Fitrah'}
 return {date,period:new Intl.DateTimeFormat('id-ID',{month:'long',year:'numeric',timeZone:'Asia/Jakarta'}).format(new Date()),name:'',npwz:'',npwp:'',address:'',contact:'',...item,items:[item],words:'',amil:'',depositor:''}
}
const personalInputs:[Exclude<keyof ReceiptFields,'items'>,string,boolean?][]=[['date','Tanggal setor',true],['period','Periode',true],['name','Nama muzaki',true],['npwz','NPWZ (opsional)'],['npwp','NPWP (opsional)'],['address','Alamat',true],['contact','Telepon/Email',true]]
const signerInputs:[Exclude<keyof ReceiptFields,'items'>,string,boolean?][]=[['words','Terbilang'],['amil','Nama petugas amil',true],['depositor','Nama penyetor (jika berbeda)']]
const itemInputs:[keyof ReceiptItem,string][]=[['object','Objek ZIS'],['description','Uraian / Jenis zakat'],['via','VIA / Kanal pembayaran'],['amount','Jumlah zakat (Rp)']]

export type ReceiptStorage = {
 list(signal:AbortSignal):Promise<Receipt[]>
 lastNumber?(signal:AbortSignal):Promise<string|null>
 issue(id:string,fields:ReceiptFields):Promise<Receipt>
 cancel?(id:string,reason:string):Promise<Receipt>
}

export function ReceiptPage({storage,writesEnabled=true}:{storage?:ReceiptStorage;writesEnabled?:boolean}={}){
 const [records,setRecords]=useState(()=>storage?[]:loadReceipts()),[fields,setFields]=useState(blank),[selected,setSelected]=useState<Receipt|null>(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[fullSize,setFullSize]=useState(false)
 const [loading,setLoading]=useState(Boolean(storage)),[listError,setListError]=useState('')
 const [lastIssuedNumber,setLastIssuedNumber]=useState<string|null>(null)
 const [cancelReason,setCancelReason]=useState<string|null>(null)
 const pending=useRef<{data:string;id:string}|null>(null)
 const editingLocked=Boolean(selected)||busy||!writesEnabled
 useEffect(()=>{
  if(!storage)return
  const controller=new AbortController()
  setLoading(true)
  setListError('')
  void storage.list(controller.signal).then(
   result=>{if(!controller.signal.aborted)setRecords(result)},
   ()=>{if(!controller.signal.aborted)setListError('Arsip penerbitan belum dapat dimuat.')},
  ).finally(()=>{if(!controller.signal.aborted)setLoading(false)})
  if(storage.lastNumber)void storage.lastNumber(controller.signal).then(number=>{if(!controller.signal.aborted)setLastIssuedNumber(current=>current||number)},()=>{})
  return ()=>controller.abort()
 },[storage])
 const actual=selected?.fields||fields
 const items=receiptItems(actual),total=receiptTotal(actual)
 const last=lastIssuedNumber||records[0]?.number||(storage?'':LAST_RECEIPT_NUMBER)
 let next='';try{next=nextReceiptNumber(last,fields.date)}catch{/* Display validation on issue. */}
 const number=selected?.number||(storage?'[Nomor diberikan saat terbit]':next||'[Nomor belum tersedia]')
 const change=(key:Exclude<keyof ReceiptFields,'items'>,value:string)=>setFields(old=>({...old,[key]:value}))
 const changeItems=(update:(items:ReceiptItem[])=>ReceiptItem[])=>setFields(old=>{const updated=update(receiptItems(old));const result={...old,...updated[0],items:updated};return {...result,words:amountWords(receiptTotal(result))}})
 const changeItem=(index:number,key:keyof ReceiptItem,value:string)=>changeItems(old=>old.map((item,i)=>i===index?{...item,[key]:value}:item))
 const issue=async(e:FormEvent)=>{
  e.preventDefault();setMessage('')
  if(!writesEnabled||busy||selected)return
  setBusy(true)
  try{
   if(items.some(item=>!item.object.trim()||!item.description.trim()||!item.via.trim()||!Number.isSafeInteger(Number(item.amount))||Number(item.amount)<=0)||!amountWords(total))throw Error('Lengkapi setiap baris zakat. Jumlah harus berupa rupiah bulat yang positif.')
   const complete={...fields,words:fields.words.trim()||amountWords(total),depositor:fields.depositor.trim()||fields.name}
   if(storage){
    const data=JSON.stringify(complete)
    if(pending.current?.data!==data)pending.current={data,id:crypto.randomUUID()}
    const receipt=await storage.issue(pending.current.id,complete)
    pending.current=null
    setRecords(latest=>[receipt,...latest.filter(item=>item.number!==receipt.number)])
    setSelected(receipt)
    setFields(blank())
    setLastIssuedNumber(receipt.number)
    setMessage('Bukti Setor Zakat diterbitkan dan disimpan di database.')
    return
   }
   const latest=loadReceipts()
   const record={number:nextReceiptNumber(latest[0]?.number||LAST_RECEIPT_NUMBER,fields.date),fields:complete}
   const updated=[record,...latest];localStorage.setItem(storageKey,JSON.stringify(updated));setRecords(updated);setSelected(record);setFields(blank());setMessage('Bukti Setor Zakat diterbitkan dan disimpan pada browser ini.')
  }catch(error){setMessage(error instanceof Error?error.message:'Penerbitan gagal.')}
  finally{setBusy(false)}
 }
 const download=async(format:'pdf'|'docx')=>{if(!selected||selected.cancelledAt)return;setBusy(true);setMessage('');try{const blob=await(format==='pdf'?createReceiptPdf(selected):createReceiptWord(selected));downloadBlob(blob,`Bukti-Setor-Zakat-${selected.number.split('/')[0]}.${format}`)}catch{setMessage('Unduhan gagal. Silakan coba kembali.')}finally{setBusy(false)}}
 const resetDraft=()=>{
  pending.current=null
  setSelected(null);setFields(blank());setCancelReason(null);setMessage('')
 }
 const cancel=async()=>{
  if(!selected?.id||!storage?.cancel||busy||!writesEnabled||selected.cancelledAt||!cancelReason?.trim())return
  setBusy(true);setMessage('')
  try{
   const cancelled=await storage.cancel(selected.id,cancelReason)
   setRecords(latest=>latest.map(item=>item.number===cancelled.number?cancelled:item))
   setSelected(cancelled);setCancelReason(null)
   setMessage('Bukti dibatalkan. Nomor dan riwayat penerbitannya tetap tercatat.')
  }catch(error){setMessage(error instanceof Error?error.message:'Pembatalan gagal.')}
  finally{setBusy(false)}
 }
 const correction=()=>{
  if(!selected?.cancelledAt)return
  const copy=structuredClone(selected.fields)
  resetDraft()
  setFields(copy)
  setMessage('Draf koreksi siap diedit. Nomor baru diberikan saat diterbitkan.')
 }
 const renderField=([key,label,required]:typeof personalInputs[number])=><label key={key} className={['address','words'].includes(key)?'full':undefined}>{label}
  {key==='words'?<textarea rows={3} value={actual.words} disabled={editingLocked} onChange={e=>change('words',e.target.value)}/>
   :<input type={key==='date'?'date':'text'} required={required} value={actual[key]} disabled={editingLocked} onChange={e=>change(key,e.target.value)}/>}
 </label>
 return <>
  <div className="page-heading"><div>{!storage&&<h1>Bukti Setor Zakat</h1>}<p>Terbitkan bukti setoran, lihat arsip, dan unduh dokumen.</p></div><button className="secondary" disabled={busy||!writesEnabled} onClick={resetDraft}><Plus size={16}/> Setoran baru</button></div>
  <div className="receipt-workspace">
   <form className="panel editor-form receipt-form" onSubmit={issue}>
    <h2>{selected?.cancelledAt?'Bukti dibatalkan':selected?'Bukti telah diterbitkan':'Data setoran'}</h2><p>Nomor terakhir: {loading?'Memuat…':last||'Belum tersedia'}</p><div className="receipt-next">{number}</div>
    <div className="form-grid">{personalInputs.map(renderField)}</div>
    <fieldset className="receipt-items"><legend>Rincian zakat</legend>
     {items.map((item,index)=><div className="receipt-item-editor" key={index}>
      <div className="receipt-item-heading"><strong>Setoran {index+1}</strong>{!editingLocked&&items.length>1&&<button className="icon-btn" type="button" aria-label={'Hapus setoran '+(index+1)} onClick={()=>changeItems(old=>old.filter((_,i)=>i!==index))}><Trash2 size={16}/></button>}</div>
      <div className="form-grid">{itemInputs.map(([key,label])=><label key={key}>{label}<input aria-label={`${label} setoran ${index+1}`} type={key==='amount'?'number':'text'} min={key==='amount'?1:undefined} step={key==='amount'?1:undefined} required value={item[key]} disabled={editingLocked} onChange={e=>changeItem(index,key,e.target.value)}/></label>)}</div>
     </div>)}
     {!selected&&<button className="secondary" type="button" disabled={editingLocked||Boolean(storage)&&items.length>=50} onClick={()=>changeItems(old=>[...old,emptyReceiptItem()])}><Plus size={16}/> Tambah baris zakat</button>}
     <div className="receipt-total"><span>Total setoran</span><strong>{money(total)}</strong></div>
    </fieldset>
    <div className="form-grid">{signerInputs.map(renderField)}</div>
    {selected?<div className="editor-actions">
     {!selected.cancelledAt&&<>
      <button type="button" className="primary" disabled={busy} onClick={()=>void download('pdf')}><Download size={16}/> Unduh PDF</button>
      <button type="button" className="secondary" disabled={busy} onClick={()=>void download('docx')}><Download size={16}/> Unduh Word</button>
      {storage?.cancel&&selected.id&&<button type="button" className="secondary" disabled={busy||!writesEnabled} onClick={()=>{setCancelReason('');setMessage('')}}>Batalkan bukti</button>}
     </>}
     {selected.cancelledAt&&<button type="button" className="primary" disabled={busy||!writesEnabled} onClick={correction}>Buat draf koreksi</button>}
     <button type="button" className="secondary" disabled={busy} onClick={()=>{setSelected(null);setCancelReason(null);setMessage('')}}>Kembali ke draf</button>
    </div>:<div className="editor-actions">
     <button className="primary" type="submit" disabled={busy||loading||!writesEnabled}><ReceiptText size={16}/> Terbitkan Bukti Setor Zakat</button>
     <button type="button" className="secondary" disabled={busy||!writesEnabled} onClick={resetDraft}>Kosongkan draf</button>
    </div>}
    {selected?.cancelledAt&&<p><strong>Alasan pembatalan</strong> · {selected.cancellationReason}</p>}
    {cancelReason!==null&&selected&&!selected.cancelledAt&&<section className="receipt-cancel" aria-label="Pembatalan bukti setor">
     <h3>Batalkan {selected.number}</h3>
     <p>Nomor ini tetap tercatat dengan status Dibatalkan. Gunakan draf koreksi untuk menerbitkan bukti dengan nomor baru.</p>
     <label>Alasan pembatalan<textarea rows={3} maxLength={500} value={cancelReason} onChange={e=>setCancelReason(e.target.value)}/></label>
     <div className="editor-actions"><button type="button" className="secondary" disabled={busy} onClick={()=>setCancelReason(null)}>Kembali</button>
      <button type="button" className="primary" disabled={busy||cancelReason.trim().length<3} onClick={()=>void cancel()}>Konfirmasi pembatalan</button></div>
    </section>}
    {message&&<p role="status">{message}</p>}{!writesEnabled&&<p>Penerbitan dijeda selama freeze.</p>}<small>{storage?'Database memberikan nomor saat bukti diterbitkan.':'Data dan urutan nomor tersimpan pada browser ini.'}</small>
   </form>
   <section className="receipt-preview panel"><div className="receipt-preview-heading"><h2>Pratinjau</h2><small>A4 · Margin 20 mm</small><button className="secondary receipt-zoom" type="button" aria-pressed={fullSize} onClick={()=>setFullSize(!fullSize)}>{fullSize?"Sesuaikan layar":"Ukuran asli (100%)"}</button></div><div className={"receipt-sheet-scroll"+(fullSize?" receipt-sheet-full":"")}><div className="receipt-sheet">
    <article className="receipt-paper">
     <header className="receipt-letterhead"><div className="receipt-head-logo"><img src="/brand/receipt-logo.png" alt="ZISWAF CTARSA"/></div><div className="receipt-head-identity"><b>Lembaga ZISWAF CTARSA</b><small>{receiptAddress}</small><small>{receiptPhone}</small></div><div className="receipt-head-copy"><b>1</b><strong>Lembar</strong><small>Untuk Arsip Wajib Zakat</small></div></header>
     <h3>BUKTI SETOR ZAKAT</h3>{!selected&&<p className="receipt-draft">DRAF</p>}{selected?.cancelledAt&&<p className="receipt-draft">DIBATALKAN</p>}
     <table className="receipt-ident"><tbody>{receiptRows(actual,number).map(([label,value])=><tr key={label}><th>{label}</th><td>: {value||'—'}</td></tr>)}</tbody></table>
     <table className="receipt-table"><colgroup><col style={{width:'22%'}}/><col style={{width:'28%'}}/><col style={{width:'20%'}}/><col style={{width:'30%'}}/></colgroup><thead><tr>{['Objek ZIS','Uraian','VIA','Jumlah Zakat (Rp)'].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{items.map((item,index)=><tr key={index}><td>{item.object}</td><td>{item.description}</td><td>{item.via}</td><td>{money(Number(item.amount)||0)}</td></tr>)}<tr><th colSpan={3}>Total</th><th>{money(total)}</th></tr></tbody></table>
     <p className="receipt-words"><strong>Terbilang:</strong> {actual.words||'—'}</p><p className="receipt-prayer">{receiptPrayer(actual.name)}</p>
     <div className="receipt-signatures">{[['Pengesahan Petugas Amil',actual.amil],['Penyetor/Wajib Zakat',actual.depositor||actual.name]].map(([label,name])=><div key={label}><b>{label}</b><p>Jakarta, {actual.date.split('-').reverse().join('/')}</p><div className="receipt-signature-space"/><span>{name||'________________'}</span></div>)}</div>
     <div className="receipt-notes">{receiptNotes.map((note,i)=><p key={note}>{'*'.repeat(i+1)} {note.includes("pencucian uang")?<>{note.split("pencucian uang")[0]}<span className="receipt-note-phrase">pencucian uang</span>{note.split("pencucian uang")[1]}</>:note}</p>)}</div>
    </article>
   </div></div></section>
  </div>
  <section className="panel receipt-history"><h2>Arsip penerbitan{storage?'':' lokal'} ({records.length})</h2>{loading?<p role="status">Memuat arsip penerbitan…</p>:listError?<p role="alert">{listError}</p>:records.length?records.map(record=><button key={record.number} className="secondary" disabled={busy} onClick={()=>{setSelected(record);setCancelReason(null);setMessage('')}}>{record.number} · {record.fields.name} · {money(receiptTotal(record.fields))}{record.cancelledAt&&' · Dibatalkan'}</button>):<p>Belum ada bukti setoran yang diterbitkan.</p>}</section>
 </>
}
