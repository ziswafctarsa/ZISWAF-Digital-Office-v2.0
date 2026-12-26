import {useCallback,useEffect,useMemo,useState,type FormEvent} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import {offsetDay,wibDay} from '../domain/officeCalendar'
import {officeStatusLabels,type OfficeDocument,type OfficeProfile} from '../lib/officeBackend'

const progressLabels={open:'Belum ditindaklanjuti',in_progress:'Dalam tindak lanjut',completed:'Selesai'}
type Progress=keyof typeof progressLabels
type Tracking={document_id:string;progress:Progress;next_review:string|null;notes:string;revision:number}
type Draft={doc:OfficeDocument;revision:number|null;progress:Progress;next_review:string;notes:string}
type Category='contract'|'proposal'
const allowed=(doc:OfficeDocument,profile:OfficeProfile)=>['administrator','secretariat','leadership'].includes(profile.role_id)||(profile.role_id==='staff'&&(doc.created_by===profile.id||doc.assigned_to===profile.id))

export function MonitoringWorkspace({client,profile,documents,writesEnabled,refresh,onOpen}:{
  client:SupabaseClient;profile:OfficeProfile;documents:OfficeDocument[];writesEnabled:boolean;refresh:number;onOpen:(document:OfficeDocument)=>void
}){
  const [category,setCategory]=useState<Category>('contract')
  const [search,setSearch]=useState('')
  const [filter,setFilter]=useState('all')
  const [page,setPage]=useState(0)
  const [items,setItems]=useState<Map<string,Tracking>|null>(null)
  const [draft,setDraft]=useState<Draft|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [message,setMessage]=useState('')
  const data=useMemo(()=>documents.filter(doc=>doc.category_id==='contract'||doc.category_id==='proposal'),[documents])

  const reload=useCallback(async(signal:AbortSignal)=>{
    const records=new Map<string,Tracking>()
    const size=200
    for(let offset=0;;offset+=size){
      const result=await client.from('office_document_monitoring').select('document_id,progress,next_review,notes,revision')
        .order('document_id').range(offset,offset+size-1).abortSignal(signal)
      if(signal.aborted)return
      if(result.error)throw result.error
      for(const item of (result.data||[]) as Tracking[])records.set(item.document_id,item)
      if((result.data?.length||0)<size)break
    }
    setItems(records)
  },[client])
  useEffect(()=>{
    const controller=new AbortController()
    setError('')
    void reload(controller.signal).catch((reason:Error)=>{if(!controller.signal.aborted)setError(reason.message||'Monitoring belum dapat dimuat.')})
    return()=>controller.abort()
  },[reload,refresh])

  function edit(doc:OfficeDocument){
    const existing=items?.get(doc.id)
    setError('')
    setMessage('')
    setDraft({doc,revision:existing?.revision??null,progress:existing?.progress||'open',next_review:existing?.next_review||'',notes:existing?.notes||''})
  }
  function change(change:Partial<Draft>){setDraft(previous=>previous?{...previous,...change}:null)}
  async function save(event:FormEvent){
    event.preventDefault()
    if(!draft||busy||!writesEnabled)return
    setBusy(true)
    setError('')
    setMessage('')
    try{
      const result=await client.rpc('office_monitoring_save',{p_document:draft.doc.id,p_revision:draft.revision,p_progress:draft.progress,p_next_review:draft.next_review||null,p_notes:draft.notes})
      if(result.error)throw result.error
      const item=result.data as Tracking
      setItems(current=>new Map(current).set(item.document_id,item))
      setDraft(null)
      setPage(0)
      setMessage('Monitoring tersimpan.')
    }catch(reason){setError((reason as Error).message||'Monitoring belum tersimpan.')}
    finally{setBusy(false)}
  }

  const today=wibDay(), soon=offsetDay(today,30)
  function summarize(doc:OfficeDocument){
    const item=items?.get(doc.id)
    const progress=item?.progress||'open'
    const review=item?.next_review||null
    const expired=doc.category_id==='contract'&&!!doc.expires_on&&doc.expires_on<today&&doc.status==='approved'
    const near=doc.category_id==='contract'&&!!doc.expires_on&&doc.expires_on>=today&&doc.expires_on<=soon&&doc.status==='approved'
    const overdue=!!review&&review<today&&progress!=='completed'&&doc.status!=='archived'
    return {doc,item,progress,review,expired,near,overdue}
  }
  const rows=data.filter(doc=>doc.category_id===category).map(summarize)
  const visible=rows.filter(row=>[row.doc.subject,row.doc.party,row.doc.number].join(' ').toLowerCase().includes(search.trim().toLowerCase())&&
    (filter==='all'||(filter==='overdue'?row.overdue:filter==='expiry'?row.expired||row.near:row.progress===filter)))
  const pageSize=25
  const current=Math.min(page,Math.max(0,Math.ceil(visible.length/pageSize)-1))

  return <section className="panel office-planning" aria-label="Monitoring kontrak dan proposal">
    <div className="stage03-actions">
      <label>Register monitoring<select value={category} onChange={e=>{setCategory(e.target.value as Category);setFilter('all');setPage(0);setDraft(null)}}>
        <option value="contract">Surat Kontraktual</option><option value="proposal">Proposal Bantuan</option>
      </select></label>
      <label>Cari dokumen monitoring<input value={search} onChange={e=>{setSearch(e.target.value);setPage(0)}} placeholder="Nomor, perihal, atau pihak"/></label>
      <label>Filter monitoring<select value={filter} onChange={e=>{setFilter(e.target.value);setPage(0)}}>
        <option value="all">Semua</option>{Object.entries(progressLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        <option value="overdue">Lewat tenggat tindak lanjut</option>{category==='contract'&&<option value="expiry">Berakhir dalam 30 hari atau lewat</option>}
      </select></label>
    </div>
    {items&&<p>{rows.length} dokumen · {rows.filter(row=>row.overdue).length} tindak lanjut lewat tenggat{category==='contract'&&' · '+rows.filter(row=>row.expired||row.near).length+' kontrak mendekati atau lewat masa berlaku'}</p>}
    {error&&<p role="alert" className="office-auth-message">{error}</p>}
    {message&&<p role="status">{message}</p>}
    {draft&&<form className="office-planning-form" onSubmit={save}>
      <h3>Monitoring {draft.doc.subject}</h3>
      <div className="stage03-fields">
        <label>Status tindak lanjut<select value={draft.progress} onChange={e=>change({progress:e.target.value as Progress})}>
          {Object.entries(progressLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select></label>
        <label>Tanggal tindak lanjut (WIB)<input type="date" value={draft.next_review} onChange={e=>change({next_review:e.target.value})}/></label>
      </div>
      <label>Catatan monitoring<textarea rows={3} maxLength={5000} value={draft.notes} onChange={e=>change({notes:e.target.value})}/></label>
      <div className="stage03-actions"><button className="primary" disabled={busy}>Simpan monitoring</button><button type="button" className="secondary" disabled={busy} onClick={()=>setDraft(null)}>Batal</button></div>
    </form>}
    {!items&&!error&&<p role="status">Memuat monitoring…</p>}
    {items&&!visible.length&&<p>Belum ada dokumen untuk filter ini.</p>}
    {items&&<ul className="office-planning-list">{visible.slice(current*pageSize,(current+1)*pageSize).map(({doc,item,progress,review,expired,near,overdue})=><li key={doc.id} className="stage03-disposition">
      <h3>{doc.subject}</h3>
      <p>{doc.number||'Belum bernomor'} · {doc.party} · {officeStatusLabels[doc.status]||doc.status}</p>
      <p>{progressLabels[progress]}{review?' · Tindak lanjut '+review:''}{overdue?' · Lewat tenggat':''}</p>
      {category==='contract'&&<p>{doc.expires_on?'Berlaku hingga '+doc.expires_on:'Tanggal akhir belum diisi'}{expired?' · Lewat masa berlaku':near?' · Berakhir dalam 30 hari':''}</p>}
      {item?.notes&&<p className="office-planning-notes">{item.notes}</p>}
      <div className="stage03-actions">
        <button type="button" className="secondary" onClick={()=>onOpen(doc)}>Buka dokumen</button>
        {writesEnabled&&doc.status!=='archived'&&allowed(doc,profile)&&<button type="button" className="secondary" disabled={busy} onClick={()=>edit(doc)}>Edit monitoring</button>}
      </div>
    </li>)}</ul>}
    {items&&visible.length>pageSize&&<div className="stage03-actions">
      <button type="button" className="secondary" disabled={current===0} onClick={()=>setPage(current-1)}>Sebelumnya</button>
      <span>{current*pageSize+1}–{Math.min((current+1)*pageSize,visible.length)} dari {visible.length}</span>
      <button type="button" className="secondary" disabled={(current+1)*pageSize>=visible.length} onClick={()=>setPage(current+1)}>Berikutnya</button>
    </div>}
  </section>
}
