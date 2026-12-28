import {useEffect,useMemo,useState} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import {Archive,Bell,ChartColumn,Download,ShieldCheck,Database} from 'lucide-react'
import {officeStatusLabels,canReadRegisterHistory,type OfficeCategory,type OfficeDocument,type OfficeProfile} from '../lib/officeBackend'
import {downloadBlob} from '../features/letterExport'
import {AnimatedNumber} from '../components/AnimatedNumber'

type Audit={id:string;document_id:string|null;actor_id:string|null;event:string;created_at:string}
type Disposition={id:string;document_id:string;recipient_id:string;instructions:string;state:string;created_at:string}
type Backup={id:string;created_at:string;verified_at:string|null;counts:Record<string,number>}
export function csvCell(value:unknown){let s=String(value??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
export function officeCsv(rows:unknown[][]){return '\ufeff'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')}
export function operationalCounts(documents:OfficeDocument[]){return Object.fromEntries(Object.keys(officeStatusLabels).map(s=>[s,documents.filter(d=>d.status===s).length]))}
const dateLabel=(d:string)=>new Date(d).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})
export function MigrationSummary({client,refresh,categories,onOpen}:{client:SupabaseClient;refresh:number;categories:OfficeCategory[];onOpen:(categoryId:string)=>void}){
 const [counts,setCounts]=useState<{total:number;letters:number;files:number}|null>(null)
 const [failed,setFailed]=useState(false)

 useEffect(()=>{
  const controller=new AbortController()
  setCounts(null)
  setFailed(false)
  const count=()=>client.from('historical_archive').select('id',{count:'exact',head:true}).abortSignal(controller.signal)
  void Promise.all([count(),count().eq('record_kind','document'),count().eq('record_kind','file')]).then(([total,letters,files])=>{
   if(controller.signal.aborted)return
   if(total.error||letters.error||files.error||total.count===null||letters.count===null||files.count===null){
    setFailed(true)
    return
   }
   setCounts({total:total.count,letters:letters.count,files:files.count})
  })
  return()=>controller.abort()
 },[client,refresh])

 return <section className="panel ops-panel" aria-labelledby="migration-summary-title">
  <h2 id="migration-summary-title"><Archive size={20}/> Riwayat persuratan</h2>
  {counts&&<p><strong><AnimatedNumber value={counts.total} trigger={refresh}/> entri</strong> · <AnimatedNumber value={counts.letters} trigger={refresh}/> baris persuratan · <AnimatedNumber value={counts.files} trigger={refresh}/> entri inventaris file Drive</p>}
  {failed&&<p role="status">Jumlah riwayat belum bisa dimuat.</p>}
  {!counts&&!failed&&<p role="status">Memuat jumlah riwayat…</p>}
  <div className="stage03-actions">{categories.map(category=><button key={category.id} className="secondary" onClick={()=>onOpen(category.id)}>Riwayat {category.label}</button>)}</div>
 </section>
}

export function Operations({client,profile,documents,categories,onOpen,onOpenHistory,page,refresh}:{client:SupabaseClient;profile:OfficeProfile;documents:OfficeDocument[];categories:OfficeCategory[];onOpen:(doc:OfficeDocument)=>void;onOpenHistory:(categoryId:string)=>void;page:string;refresh:number}){
 const [audit,setAudit]=useState<Audit[]>([]),[dispositions,setDispositions]=useState<Disposition[]>([]),[backups,setBackups]=useState<Backup[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[category,setCategory]=useState(''),[status,setStatus]=useState(''),[from,setFrom]=useState(''),[to,setTo]=useState('')
 const admin=profile.role_id==='administrator',auditAllowed=admin||profile.role_id==='reviewer'
 const reload=async()=>{setError('');try{
  if(page==='dashboard'||page==='notifications'){const r=await client.from('dispositions').select('id,document_id,recipient_id,instructions,state,created_at').eq('recipient_id',profile.id).eq('state','open').order('created_at',{ascending:false});if(r.error)throw r.error;setDispositions(r.data||[])}
  if(page==='audit'&&auditAllowed){const r=await client.from('audit_events').select('id,document_id,actor_id,event,created_at').order('created_at',{ascending:false}).limit(200);if(r.error)throw r.error;setAudit(r.data||[])}
  if(page==='backup'&&admin){const r=await client.rpc('office_backup_list');if(r.error)throw r.error;setBackups(r.data||[])}
 }catch(e){setError((e as Error).message||'Data operasional gagal dimuat.')}}
 useEffect(()=>{void reload()},[client,profile.id,page,refresh])
 const counts=operationalCounts(documents)
 const filtered=useMemo(()=>documents.filter(d=>(!category||d.category_id===category)&&(!status||d.status===status)&&(!from||d.document_date>=from)&&(!to||d.document_date<=to)),[documents,category,status,from,to])
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta'}).format(new Date())
 const deadline=new Date(today+'T00:00:00Z');deadline.setUTCDate(deadline.getUTCDate()+30)
 const ending=documents.filter(d=>d.expires_on&&d.status==='approved'&&d.expires_on<=deadline.toISOString().slice(0,10))
 const pending=documents.filter(d=>d.status==='pending'&&(admin||profile.role_id==='leadership'||d.created_by===profile.id))
 const find=(id:string)=>documents.find(d=>d.id===id)
 const label=(id:string)=>categories.find(c=>c.id===id)?.label||id
 const exportReport=()=>downloadBlob(new Blob([officeCsv([['Nomor','Register','Perihal','Pihak','Tanggal','Status','Berlaku hingga'],...filtered.map(d=>[d.number,label(d.category_id),d.subject,d.party,d.document_date,officeStatusLabels[d.status],d.expires_on])])],{type:'text/csv;charset=utf-8'}),'laporan-persuratan-'+today+'.csv')
 const backup=async(id?:string)=>{setBusy(true);setError('');setMessage('');try{const r=await client.rpc(id?'office_backup_verify':'office_backup_create',id?{p_id:id}:{});if(r.error)throw r.error;setMessage(id?'Restore terisolasi berhasil. Jumlah setiap tabel cocok.':'Snapshot metadata berhasil disimpan secara privat.');await reload()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 const notices=<section className="panel ops-panel"><h2><Bell size={19}/> Notifikasi operasional</h2><div className="ops-notices">{pending.map(d=><button key={d.id} className="ops-notice" onClick={()=>onOpen(d)}><strong>Menunggu persetujuan</strong><span>{d.subject}</span></button>)}{dispositions.map(d=>{const doc=find(d.document_id);return doc&&<button key={d.id} className="ops-notice" onClick={()=>onOpen(doc)}><strong>Disposisi terbuka</strong><span>{doc.subject} · {d.instructions}</span></button>})}{ending.map(d=><button key={d.id} className="ops-notice" onClick={()=>onOpen(d)}><strong>{d.expires_on!<today?'Lewat jatuh tempo':'Jatuh tempo dalam 30 hari'}</strong><span>{d.subject} · {d.expires_on}</span></button>)}{!pending.length&&!dispositions.length&&!ending.length&&<p>Belum ada tindak lanjut yang diperlukan.</p>}</div></section>
 if(page==='dashboard')return <><section className="ops-metrics">{Object.entries(counts).map(([key,value])=><div className="panel ops-metric" key={key}><small>{officeStatusLabels[key]}</small><strong><AnimatedNumber value={value} trigger={refresh}/></strong></div>)}</section>{(admin||profile.role_id==='secretariat')&&<MigrationSummary client={client} refresh={refresh} categories={categories.filter(category=>canReadRegisterHistory(profile.role_id,category.id))} onOpen={onOpenHistory}/>}{notices}{error&&<p role="alert">{error}</p>}</>
 if(page==='notifications')return <>{notices}{error&&<p role="alert">{error}</p>}</>
 if(page==='reports')return <section className="panel ops-panel"><h2><ChartColumn size={20}/> Laporan persuratan</h2><div className="ops-filters"><label>Register<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">Semua</option>{categories.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select></label><label>Status<select value={status} onChange={e=>setStatus(e.target.value)}><option value="">Semua</option>{Object.entries(officeStatusLabels).map(([key,value])=><option key={key} value={key}>{value}</option>)}</select></label><label>Tanggal awal<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>Tanggal akhir<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label></div><div className="stage03-actions"><strong><AnimatedNumber value={filtered.length} trigger={refresh} duration={360}/> dokumen</strong><button className="primary" onClick={exportReport}><Download size={16}/> Ekspor CSV Excel</button></div><div className="table-scroll"><table><thead><tr><th>Register</th><th>Jumlah</th></tr></thead><tbody>{categories.map(c=><tr key={c.id}><td>{c.label}</td><td><AnimatedNumber value={filtered.filter(d=>d.category_id===c.id).length} trigger={refresh} duration={400}/></td></tr>)}</tbody></table></div><div className="table-scroll"><table><thead><tr><th>Nomor</th><th>Perihal</th><th>Tanggal</th><th>Status</th></tr></thead><tbody>{filtered.map(d=><tr key={d.id}><td>{d.number||'Draf'}</td><td><button className="text-btn" onClick={()=>onOpen(d)}>{d.subject}</button></td><td>{d.document_date}</td><td>{officeStatusLabels[d.status]}</td></tr>)}</tbody></table></div></section>
 if(page==='audit'&&auditAllowed)return <section className="panel ops-panel"><h2><ShieldCheck size={20}/> Jejak audit</h2><p>200 aktivitas terbaru dalam cakupan akses.</p><button className="secondary" onClick={()=>downloadBlob(new Blob([officeCsv([['Tanggal','Peristiwa','Dokumen','Aktor'],...audit.map(a=>[dateLabel(a.created_at),a.event,find(a.document_id||'')?.subject||a.document_id,a.actor_id])])],{type:'text/csv;charset=utf-8'}),'audit-'+today+'.csv')}><Download size={16}/> Ekspor audit</button>{error&&<p role="alert">{error}</p>}<div className="table-scroll"><table><thead><tr><th>Waktu</th><th>Peristiwa</th><th>Dokumen</th><th>Aktor</th></tr></thead><tbody>{audit.map(a=><tr key={a.id}><td>{dateLabel(a.created_at)}</td><td>{a.event}</td><td>{find(a.document_id||'')?.subject||a.document_id||'Sistem'}</td><td>{a.actor_id===profile.id?profile.display_name:a.actor_id||'Sistem'}</td></tr>)}</tbody></table></div></section>
 if(page==='backup'&&admin)return <section className="panel ops-panel"><h2><Database size={20}/> Cadangan metadata</h2><p>Snapshot privat database operasional. Uji restore menggunakan tabel sementara dan memverifikasi setiap jumlah baris. File asli tetap tersedia di Drive.</p><button className="primary" disabled={busy} onClick={()=>backup()}>Buat snapshot</button>{message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}<div className="table-scroll"><table><thead><tr><th>Dibuat</th><th>Jumlah baris</th><th>Restore terverifikasi</th><th>Aksi</th></tr></thead><tbody>{backups.map(b=><tr key={b.id}><td>{dateLabel(b.created_at)}</td><td>{Object.values(b.counts).reduce((a,v)=>a+v,0)}</td><td>{b.verified_at?dateLabel(b.verified_at):'Belum'}</td><td><button className="secondary" disabled={busy} onClick={()=>backup(b.id)}>Uji restore</button></td></tr>)}</tbody></table></div></section>
 return null
}
