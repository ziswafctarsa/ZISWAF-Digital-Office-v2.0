import {useEffect,useMemo,useState} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {OfficeCategory,OfficeProfile} from '../lib/officeBackend'

type ArchiveRecord={id:string;source_key:string;source_name:string;source_row:number|null;record_kind:'document'|'file';category_id:string;original_number:string;original_type:string;mapped_type:string;subject:string;party:string;document_date:string|null;raw_date:string;flags:string[];raw?:Record<string,string>;attachments?:{id:string;url:string;name:string;verification:string;evidence:string}[]}
type ArchiveInput=Omit<ArchiveRecord,'id'>
type ArchiveRegister={categoryId:string;search:string}
type Release={environment:'staging'|'production';writes_enabled:boolean;updated_at:string}
const columns='id,source_key,source_name,source_row,record_kind,category_id,original_number,original_type,mapped_type,subject,party,document_date,raw_date,flags'
const validFile=(data:unknown):data is {format:string;records:ArchiveInput[]}=>{
 if(!data||typeof data!=='object')return false
 const d=data as {format?:unknown;records?:unknown}
 return d.format==='ziswaf-historical-archive-v1'&&Array.isArray(d.records)&&d.records.length>0&&d.records.every(r=>r&&typeof r.source_key==='string'&&typeof r.source_name==='string'&&typeof r.category_id==='string'&&typeof r.subject==='string'&&r.raw&&typeof r.raw==='object'&&Array.isArray(r.attachments)&&Array.isArray(r.flags))&&new Set(d.records.map(r=>r.source_key)).size===d.records.length
}
const safeLink=(id:string)=>/^[A-Za-z0-9_-]{10,150}$/.test(id)?'https://drive.google.com/file/d/'+id+'/view':''

export function HistoricalArchive({client,profile,categories,release,refresh,register}:{client:SupabaseClient;profile:OfficeProfile;categories:OfficeCategory[];release:Release|null;refresh:number;register?:ArchiveRegister}){
 const [records,setRecords]=useState<ArchiveRecord[]>([]),[selected,setSelected]=useState<ArchiveRecord|null>(null),[query,setQuery]=useState(''),[category,setCategory]=useState(''),[kind,setKind]=useState(''),[pagination,setPagination]=useState({search:'',offset:0}),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[file,setFile]=useState<ArchiveInput[]>([]),[revision,setRevision]=useState(0),[loading,setLoading]=useState(true)
 const registerCategory=register?.categoryId
 const search=(register?.search??query).trim().toLowerCase()
 const pageSize=50
 if(pagination.search!==search)setPagination({search,offset:0})
 const setOffset=(offset:number)=>setPagination({search,offset})

 useEffect(()=>{
  const controller=new AbortController()
  setLoading(true)
  setError('')
  void(async()=>{
   try{
    const all:ArchiveRecord[]=[]
    for(let i=0;;i+=1000){
     const request=client.from('historical_archive').select(columns).order('source_key').range(i,i+999).abortSignal(controller.signal)
     const {data,error}=await (registerCategory?request.eq('category_id',registerCategory):request)
     if(error)throw error
     all.push(...(data as ArchiveRecord[]))
     if(data.length<1000)break
    }
    if(!controller.signal.aborted)setRecords(all)
   }catch(e){
    if(!controller.signal.aborted)setError((e as Error).message||'Arsip belum tersedia.')
   }finally{
    if(!controller.signal.aborted)setLoading(false)
   }
  })()
  return()=>controller.abort()
 },[client,revision,refresh,registerCategory])
 const filtered=useMemo(()=>records.filter(r=>(!category||r.category_id===category)&&(!kind||r.record_kind===kind)&&[r.original_number,r.subject,r.party,r.original_type,r.mapped_type].join(' ').toLowerCase().includes(search)),[records,category,kind,search])
 const offset=Math.min(pagination.offset,Math.max(0,Math.floor((filtered.length-1)/pageSize)*pageSize))
 const load=async(data:File|undefined)=>{if(!data)return;setFile([]);setMessage('');setError('');try{if(data.size>30_000_000)throw Error('Paket arsip maksimal 30 MB.');const value:unknown=JSON.parse(await data.text());if(!validFile(value))throw Error('Format paket arsip tidak valid atau ID sumber berulang.');if(release?.environment==='staging'&&value.records.some(r=>!r.source_key.startsWith('demo:')))throw Error('Staging hanya menerima arsip DEMO.');setFile(value.records)}catch(e){setError((e as Error).message)}}
 const importArchive=async()=>{setBusy(true);setError('');setMessage('');const batch=crypto.randomUUID();let processed=0,changed=0;try{for(let i=0;i<file.length;i+=50){const response=await client.rpc('office_archive_import',{p_batch:batch,p_records:file.slice(i,i+50)});if(response.error)throw response.error;processed+=response.data.processed;changed+=response.data.changed;setMessage(`${processed}/${file.length} diproses · ${changed} perubahan.`)}setFile([]);setRevision(n=>n+1);setMessage(`Paket selesai. ${processed} record diproses, ${changed} baru atau diperbarui.`)}catch(e){setError(`${processed} record telah diproses. ${String((e as Error).message||'Impor gagal')}. Paket dapat diulang dengan ID sumber yang sama.`);setRevision(n=>n+1)}finally{setBusy(false)}}
 const open=async(id:string)=>{setError('');const response=await client.from('historical_archive').select(columns+',raw,attachments').eq('id',id).single();if(response.error){setError(response.error.message);return}setSelected(response.data as unknown as ArchiveRecord)}
 const label=(id:string)=>categories.find(c=>c.id===id)?.label||id
 return <>
  {!register&&profile.role_id==='administrator'&&<section className="panel ops-panel"><h2>Impor arsip historis</h2><p>Mempertahankan nomor asli, data sumber dan penanda kualitas. Identitas sumber memastikan impor ulang memperbarui record yang sama tanpa membuat duplikat.</p><p>Lingkungan {release?.environment||'belum terverifikasi'} · {release?.writes_enabled?'operasional terbuka':'freeze / belum siap'}</p><label className="migration-upload">Pilih paket arsip JSON<input type="file" accept="application/json,.json" disabled={busy} onChange={e=>{void load(e.target.files?.[0]);e.target.value=''}}/></label><button className="primary" disabled={!file.length||busy||!release} onClick={importArchive}>{busy?'Mengimpor…':`Impor ${file.length} record`}</button>{message&&<p role="status">{message}</p>}</section>}
  <section className="panel ops-panel" aria-labelledby="historical-list-title"><h2 id="historical-list-title">{register?'Arsip hasil migrasi':'Arsip historis'}</h2><p>{records.filter(r=>r.record_kind==='document').length} catatan spreadsheet · {records.filter(r=>r.record_kind==='file').length} inventaris file.</p>{error&&<p role="alert">{error}</p>}<div className="ops-filters">{!register&&<><label>Cari<input value={query} onChange={e=>{setQuery(e.target.value);setOffset(0)}} placeholder="Nomor, pihak atau perihal"/></label><label>Register<select value={category} onChange={e=>{setCategory(e.target.value);setOffset(0)}}><option value="">Semua register</option>{categories.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select></label></>}<label>Sumber<select value={kind} onChange={e=>{setKind(e.target.value);setOffset(0)}}><option value="">Semua sumber</option><option value="document">Spreadsheet</option><option value="file">Inventaris file</option></select></label></div>{loading?<p role="status">Memuat arsip…</p>:<><div className="table-scroll"><table><thead><tr><th>Nomor & perihal</th><th>Register</th><th>Pihak</th><th>Tanggal</th><th>Kualitas data</th></tr></thead><tbody>{filtered.slice(offset,offset+pageSize).map(r=><tr key={r.id}><td><button className="letter-cell" onClick={()=>void open(r.id)}><span><strong>{r.subject||'Perihal belum tercatat'}</strong><small>{r.original_number||'Nomor belum tercatat'}</small></span></button></td><td>{label(r.category_id)} · {r.mapped_type||r.original_type||'Belum terklasifikasi'}</td><td>{r.party||'Belum tercatat'}</td><td>{r.document_date||'Belum terverifikasi'}</td><td>{r.flags.length?r.flags.join(' · '):'Lengkap'}</td></tr>)}</tbody></table></div>{!filtered.length&&<p>Tidak ada arsip yang cocok.</p>}<div className="stage03-actions"><button className="secondary" disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-pageSize))}>Sebelumnya</button><span>{filtered.length?offset+1:0}–{Math.min(offset+pageSize,filtered.length)} dari {filtered.length}</span><button className="secondary" disabled={offset+pageSize>=filtered.length} onClick={()=>setOffset(offset+pageSize)}>Berikutnya</button></div></>}</section>
  {selected&&<div className="overlay" onClick={()=>setSelected(null)}><section role="dialog" aria-modal="true" aria-label="Detail arsip historis" className="modal wide" onClick={e=>e.stopPropagation()}><header className="modal-head"><div><h2>{selected.subject||'Arsip historis'}</h2><p>{selected.original_number||'Nomor belum tercatat'}</p></div><button className="secondary" onClick={()=>setSelected(null)}>Tutup</button></header><div className="detail-body stage03-dialog"><p>{selected.flags.join(' · ')}</p><h3>File sumber</h3>{selected.attachments?.map(a=><p key={a.id}>{safeLink(a.id)?<a href={safeLink(a.id)} target="_blank" rel="noopener noreferrer">{a.name||'Buka file Drive'}</a>:a.name} · {a.verification} · {a.evidence}</p>)}<h3>Data sumber asli</h3><dl>{Object.entries(selected.raw||{}).map(([k,v])=><div key={k}><dt>{k}</dt><dd style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{String(v)||'—'}</dd></div>)}</dl></div></section></div>}
 </>
}

