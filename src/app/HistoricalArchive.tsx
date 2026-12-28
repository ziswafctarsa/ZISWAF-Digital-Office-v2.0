import {useEffect,useMemo,useState} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import {officeStatusLabels,type OfficeDocument,type OfficeRelease} from '../lib/officeBackend'
import {FileText} from 'lucide-react'

type ArchiveRecord={id:string;source_key:string;source_name:string;source_row:number|null;record_kind:'document'|'file';category_id:string;original_number:string;original_type:string;mapped_type:string;subject:string;party:string;document_date:string|null;raw_date:string;flags:string[];raw?:Record<string,string>;attachments?:{id:string;url:string;name:string;verification:string;evidence:string}[]}
type ArchiveInput=Omit<ArchiveRecord,'id'>
const columns='id,source_key,source_name,source_row,record_kind,category_id,original_number,original_type,mapped_type,subject,party,document_date,raw_date,flags'
const validFile=(data:unknown):data is {format:string;records:ArchiveInput[]}=>{
 if(!data||typeof data!=='object')return false
 const d=data as {format?:unknown;records?:unknown}
 return d.format==='ziswaf-historical-archive-v1'&&Array.isArray(d.records)&&d.records.length>0&&d.records.every(r=>r&&typeof r.source_key==='string'&&typeof r.source_name==='string'&&typeof r.category_id==='string'&&typeof r.subject==='string'&&r.raw&&typeof r.raw==='object'&&Array.isArray(r.attachments)&&Array.isArray(r.flags))&&new Set(d.records.map(r=>r.source_key)).size===d.records.length
}
const safeLink=(id:string)=>/^[A-Za-z0-9_-]{10,150}$/.test(id)?'https://drive.google.com/file/d/'+id+'/view':''

export function HistoricalArchiveImport({client,release}:{client:SupabaseClient;release:OfficeRelease}){
 const [error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[file,setFile]=useState<ArchiveInput[]>([])
 const load=async(data:File|undefined)=>{if(!data)return;setFile([]);setMessage('');setError('');try{if(data.size>30_000_000)throw Error('Paket arsip maksimal 30 MB.');const value:unknown=JSON.parse(await data.text());if(!validFile(value))throw Error('Format paket arsip tidak valid atau ID sumber berulang.');if(release?.environment==='staging'&&value.records.some(r=>!r.source_key.startsWith('demo:')))throw Error('Staging hanya menerima arsip DEMO.');setFile(value.records)}catch(e){setError((e as Error).message)}}
 const importArchive=async()=>{setBusy(true);setError('');setMessage('');const batch=crypto.randomUUID();let processed=0,changed=0;try{for(let i=0;i<file.length;i+=50){const response=await client.rpc('office_archive_import',{p_batch:batch,p_records:file.slice(i,i+50)});if(response.error)throw response.error;processed+=response.data.processed;changed+=response.data.changed;setMessage(`${processed}/${file.length} diproses · ${changed} perubahan.`)}setFile([]);setMessage(`Paket selesai. ${processed} record diproses, ${changed} baru atau diperbarui.`)}catch(e){setError(`${processed} record telah diproses. ${String((e as Error).message||'Impor gagal')}. Paket dapat diulang dengan ID sumber yang sama.`)}finally{setBusy(false)}}
 return <section className="panel ops-panel"><h2>Impor arsip historis</h2><p>Mempertahankan nomor asli, data sumber dan penanda kualitas. Identitas sumber memastikan impor ulang memperbarui record yang sama tanpa membuat duplikat.</p><p>Lingkungan {release?.environment||'belum terverifikasi'} · {release?.writes_enabled?'operasional terbuka':'freeze / belum siap'}</p><label className="migration-upload">Pilih paket arsip JSON<input type="file" accept="application/json,.json" disabled={busy} onChange={e=>{void load(e.target.files?.[0]);e.target.value=''}}/></label><button className="primary" disabled={!file.length||busy||!release} onClick={importArchive}>{busy?'Mengimpor…':`Impor ${file.length} record`}</button>{message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}</section>
}

const normalize=(value:string)=>value.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const pageSize=50
const fieldLabels:Record<string,string>={
 file_name:'Nama file',folder:'Folder asal',mime_type:'Tipe file',modified_time:'Terakhir diubah',
 nomor:'Nomor surat',perihal:'Perihal',tanggal:'Tanggal surat',tglSurat:'Tanggal surat',
 tglTerima:'Tanggal diterima',berkasNama:'Nama berkas',berkasUrl:'Tautan sumber',berkasFileId:'ID berkas',
}

type CurrentRegister={documents:OfficeDocument[];status:string;typeFor:(document:OfficeDocument)=>string;open:(document:OfficeDocument)=>void}

export function RegisterHistory({client,categoryId,registerLabel,query,refresh,categoryLabels,current}:{client:SupabaseClient;categoryId?:string;registerLabel:string;query:string;refresh:number;categoryLabels?:Record<string,string>;current?:CurrentRegister}){
 const [records,setRecords]=useState<ArchiveRecord[]>([])
 const [selected,setSelected]=useState<ArchiveRecord|null>(null)
 const [kind,setKind]=useState('')
 const [loading,setLoading]=useState(true)
 const [error,setError]=useState('')
 const scope=JSON.stringify([query,current?.status??null])
 const [pagination,setPagination]=useState({scope,offset:0})
 if(pagination.scope!==scope)setPagination({scope,offset:0})
 const setOffset=(offset:number)=>setPagination({scope,offset})

 useEffect(()=>{
  const controller=new AbortController()
  setLoading(true)
  setError('')
  void(async()=>{
   try{
    const all:ArchiveRecord[]=[]
    for(let i=0;;i+=1000){
     const request=client.from('historical_archive').select(columns+',attachments')
      .order('document_date',{ascending:false,nullsFirst:false}).order('source_key')
      .range(i,i+999).abortSignal(controller.signal)
     const {data,error}=await (categoryId?request.eq('category_id',categoryId):request)
     if(error)throw error
     all.push(...(data as unknown as ArchiveRecord[]))
     if(data.length<1000)break
    }
    if(!controller.signal.aborted)setRecords(all)
   }catch{
    if(!controller.signal.aborted){setRecords([]);setError('Riwayat belum bisa dimuat. Coba muat ulang.')}
   }finally{
    if(!controller.signal.aborted)setLoading(false)
   }
  })()
  return()=>controller.abort()
 },[client,categoryId,refresh])

 const filtered=useMemo(()=>{
  const search=normalize(query)
  const words=search.split(' ').filter(Boolean)
  return records.filter(record=>{
   if(kind&&record.record_kind!==kind)return false
   if(!words.length)return true
   const fields=[record.original_number,record.subject,record.party,record.original_type,record.mapped_type,
    ...(record.attachments||[]).map(attachment=>attachment.name)].filter(Boolean)
   const text=normalize(fields.join(' '))
   const number=normalize(record.original_number).replaceAll(' ','')
   if(words.every(word=>/^\d+$/.test(word)))return number.includes(search.replaceAll(' ',''))||text.includes(search)
   return words.every(word=>text.includes(word))||number.includes(search.replaceAll(' ',''))
  })
 },[records,kind,query])
 const showHistory=!current||!current.status||current.status==='history'
 const rows=[
  ...(current?.documents||[]).map(document=>({date:document.document_date,document,record:null})),
  ...(showHistory?filtered:[]).map(record=>({date:record.document_date||'',document:null,record})),
 ]
 if(current)rows.sort((a,b)=>b.date.localeCompare(a.date))
 const offset=Math.min(pagination.offset,Math.max(0,Math.floor((rows.length-1)/pageSize)*pageSize))

 const open=async(id:string)=>{
  setError('')
  const request=client.from('historical_archive').select(columns+',raw,attachments').eq('id',id)
  if(categoryId)request.eq('category_id',categoryId)
  const response=await request.single()
  if(response.error){setError('Detail riwayat belum bisa dibuka. Coba lagi.');return}
  setSelected(response.data as unknown as ArchiveRecord)
 }

 return <section className={current?'register-results':'panel ops-panel'} aria-label={current?'Dokumen dan riwayat':'Riwayat '+registerLabel}>
  {!current&&<>
   <h2>Riwayat {registerLabel}</h2>
   <div className="ops-filters"><label>Sumber<select value={kind} onChange={e=>{setKind(e.target.value);setOffset(0)}}>
    <option value="">Semua sumber</option><option value="document">Register lama</option><option value="file">Inventaris Drive</option>
   </select></label></div>
  </>}
  {error&&showHistory&&<p role="alert">{error}</p>}
  {loading&&showHistory&&<p role="status">Memuat riwayat…</p>}
  {(!loading||!showHistory||current?.documents.length)?<>
   <div className="table-scroll"><table><thead><tr>
    <th>Nomor dan perihal</th><th>Pengirim / penerima</th>{current&&<th>Jenis</th>}<th>Tanggal surat</th>
    {!categoryId&&<th>Register</th>}<th>{current?'Status atau sumber':'Sumber'}</th>
   </tr></thead>
    <tbody>{rows.slice(offset,offset+pageSize).map(({document,record,date})=>document&&current?
     <tr key={'current-'+document.id}>
      <td><button className="letter-cell" onClick={()=>current.open(document)}><span className="file-icon blue"><FileText size={17}/></span>
       <span><strong>{document.subject}</strong><small>{document.number||'Draf'}</small></span>
      </button></td>
      <td data-label="Pengirim / penerima">{document.party||'—'}</td><td data-label="Jenis">{current.typeFor(document)}</td>
      <td data-label="Tanggal surat">{date||'—'}</td>{!categoryId&&<td data-label="Register">{categoryLabels?.[document.category_id]||document.category_id}</td>}
      <td data-label="Status"><span className={'badge '+document.status}><i/>{officeStatusLabels[document.status]||document.status}</span></td>
     </tr>:record&&<tr key={'history-'+record.id}>
      <td><button className="letter-cell" onClick={()=>void open(record.id)}>{current&&<span className="file-icon blue"><FileText size={17}/></span>}<span>
       <strong>{record.subject||'Perihal belum tercatat'}</strong><small>{record.original_number||'Nomor belum tercatat'}</small>
      </span></button></td>
      <td data-label="Pengirim / penerima">{record.party||'—'}</td>{current&&<td data-label="Jenis">{record.mapped_type||record.original_type||'—'}</td>}
      <td data-label="Tanggal surat">{date||'—'}</td>{!categoryId&&<td data-label="Register">{categoryLabels?.[record.category_id]||record.category_id}</td>}
      <td data-label="Sumber">{current&&<span className="badge archived">Riwayat</span>}{' '}{record.record_kind==='file'?'Inventaris Drive':'Register lama'}</td>
     </tr>)}</tbody>
   </table></div>
   {!rows.length&&!error&&<p className="muted-small">{current?'Tidak ada dokumen yang cocok.':'Tidak ada riwayat yang cocok.'}</p>}
   <div className="stage03-actions register-pagination">
    <button className="secondary" disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-pageSize))}>Sebelumnya</button>
    <span>{rows.length?offset+1:0}–{Math.min(offset+pageSize,rows.length)} dari {rows.length}</span>
    <button className="secondary" disabled={offset+pageSize>=rows.length} onClick={()=>setOffset(offset+pageSize)}>Berikutnya</button>
   </div>
  </>:null}
  {selected&&<div className="overlay" onClick={()=>setSelected(null)}>
   <section role="dialog" aria-modal="true" aria-label="Detail riwayat surat" className="modal wide" onClick={e=>e.stopPropagation()}>
    <header className="modal-head"><div><h2>{selected.subject||'Riwayat surat'}</h2>
     <p>{categoryId?registerLabel:categoryLabels?.[selected.category_id]||selected.category_id} · {selected.original_number||'Nomor belum tercatat'}</p>
    </div><button className="secondary" onClick={()=>setSelected(null)}>Tutup</button></header>
    <div className="detail-body stage03-dialog">
     {selected.flags.length>0&&<p>{selected.flags.map(flag=>flag==='Inventaris file; belum dicocokkan dengan record spreadsheet'?'File dari folder Drive. Pasangan di register lama belum terverifikasi.':flag).join(' · ')}</p>}
     <h3>File sumber</h3>
     {selected.attachments?.length?selected.attachments.map((attachment,index)=>{
      const href=safeLink(attachment.id)
      return <p key={attachment.id+'-'+index}>
       {href?<a href={href} target="_blank" rel="noopener noreferrer">{attachment.name||'Buka file Drive'}</a>:attachment.name}
       {attachment.verification!=='verified'&&' · Akses file perlu diperiksa'}
      </p>
     }):<p>Tautan file belum tercatat.</p>}
     <h3>Data sumber asli</h3>
     <dl>{Object.entries(selected.raw||{}).filter(([,value])=>value).map(([key,value])=><div key={key}>
      <dt>{fieldLabels[key]||key}</dt><dd style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{String(value)}</dd>
     </div>)}</dl>
    </div>
   </section>
  </div>}
 </section>
}
