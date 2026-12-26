import {useEffect,useState,type FormEvent} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {OfficeDocument,OfficeProfile} from '../lib/officeBackend'

const labels={pending:'Menunggu keputusan',approved_demo:'Disetujui (DEMO)',rejected:'Ditolak',cancelled:'Dibatalkan'}
type Outcome=Exclude<keyof typeof labels,'pending'>
type Request={id:string;document_id:string;document_number:string;document_revision:number;requested_by:string;signer_id:string;status:keyof typeof labels;decision_note:string}
type Person={id:string;display_name:string}

export function TteDemo({client,profile,documents,writesEnabled,refresh,onOpen,onNotify}:{
  client:SupabaseClient;profile:OfficeProfile;documents:OfficeDocument[];writesEnabled:boolean;refresh:number;onOpen:(doc:OfficeDocument)=>void;onNotify:(draft:{title:string;body:string})=>void
}){
  const [items,setItems]=useState<Request[]|null>(null)
  const [people,setPeople]=useState<Person[]>([])
  const [docId,setDocId]=useState('')
  const [signer,setSigner]=useState('')
  const [decision,setDecision]=useState<{item:Request;action:Outcome}|null>(null)
  const [draft,setDraft]=useState<{title:string;body:string}|null>(null)
  const [note,setNote]=useState('')
  const [busy,setBusy]=useState(false)
  const [version,setVersion]=useState(0)
  const [message,setMessage]=useState('')
  const [error,setError]=useState('')
  const mayRequest=['administrator','secretariat'].includes(profile.role_id)
  const eligible=documents.filter(doc=>doc.status==='approved'&&doc.number?.startsWith('DEMO-'))
  useEffect(()=>{
    const abort=new AbortController()
    const query=client.from('office_tte_demo').select('id,document_id,document_number,document_revision,requested_by,signer_id,status,decision_note')
      .order('created_at',{ascending:false}).limit(100).abortSignal(abort.signal)
    void Promise.all([query,mayRequest?client.rpc('office_tte_demo_signers').abortSignal(abort.signal):Promise.resolve({data:[],error:null})])
      .then(([requests,signers])=>{
        if(abort.signal.aborted)return
        if(requests.error||signers.error){setError('Simulasi TTE belum dapat dimuat.');return}
        setItems((requests.data||[]) as Request[])
        setPeople((signers.data||[]) as Person[])
      })
    return()=>abort.abort()
  },[client,refresh,version,mayRequest])

  async function change(event:FormEvent,mode:'request'|'decide'){
    event.preventDefault()
    if(busy||!writesEnabled||(mode==='decide'&&!decision))return
    setBusy(true);setError('');setMessage('')
    try{
      const result=mode==='request'
        ?await client.rpc('office_tte_demo_request',{p_id:crypto.randomUUID(),p_document:docId,p_signer:signer})
        :await client.rpc('office_tte_demo_decide',{p_id:decision!.item.id,p_action:decision!.action,p_note:note})
      if(result.error)throw result.error
      setDecision(null);setNote('');setDocId('');setSigner('')
      setMessage(mode==='request'?'Permintaan TTE DEMO tersimpan.':'Keputusan TTE DEMO tersimpan.')
      setVersion(current=>current+1)
    }catch(reason){setError((reason as Error).message||'Perubahan TTE belum tersimpan.')}
    finally{setBusy(false)}
  }
  function choose(item:Request,action:Outcome){setDecision({item,action});setNote('');setError('');setMessage('')}
  function prepare(item:Request){
    const title='[DEMO] Hasil simulasi TTE '+item.document_number
    setDraft({title,body:'Halo,\n\nSimulasi persetujuan TTE untuk dokumen '+item.document_number+' selesai di staging. Ini adalah pemberitahuan uji.\n\nTerima kasih.'})
  }
  async function copy(){
    if(!draft)return
    try{await navigator.clipboard.writeText(draft.title+'\n\n'+draft.body);setMessage('Draf pemberitahuan disalin.')}
    catch{setMessage('Salin teks dari kolom draf secara manual.')}
  }
  return <section className="panel office-planning" aria-label="Simulasi TTE">
    <p>Gunakan dokumen DEMO yang disetujui. Simulasi mencatat keputusan dan tidak menghasilkan PDF bertanda tangan.</p>
    {error&&<p role="alert" className="office-auth-message">{error}</p>}
    {message&&<p role="status">{message}</p>}
    {mayRequest&&writesEnabled&&items&&<form className="office-planning-form" onSubmit={event=>void change(event,'request')}>
      <h2>Ajukan TTE DEMO</h2>
      <div className="stage03-fields">
        <label>Dokumen DEMO<select required value={docId} onChange={event=>setDocId(event.target.value)}>
          <option value="">Pilih dokumen</option>{eligible.map(doc=><option key={doc.id} value={doc.id}>{doc.number} · {doc.subject}</option>)}
        </select></label>
        <label>Penandatangan DEMO<select required value={signer} onChange={event=>setSigner(event.target.value)}>
          <option value="">Pilih penandatangan</option>{people.map(person=><option key={person.id} value={person.id}>{person.display_name}</option>)}
        </select></label>
      </div>
      <button className="primary" disabled={busy||!docId||!signer}>Ajukan permintaan DEMO</button>
    </form>}
    {!items&&!error&&<p role="status">Memuat permintaan…</p>}
    {items?.length===0&&<p>Belum ada permintaan TTE DEMO.</p>}
    <ul className="office-planning-list">{items?.map(item=>{
      const doc=documents.find(row=>row.id===item.document_id)
      return <li key={item.id} className="stage03-disposition">
        <h3>{doc?.subject||item.document_number}</h3>
        <p>{item.document_number} · Revisi {item.document_revision} · {labels[item.status]}</p>
        {item.decision_note&&<p className="office-planning-notes">{item.decision_note}</p>}
        <div className="stage03-actions">
          {doc&&<button type="button" className="secondary" onClick={()=>onOpen(doc)}>Buka dokumen</button>}
          {writesEnabled&&item.status==='pending'&&item.signer_id===profile.id&&['administrator','leadership'].includes(profile.role_id)&&<>
            <button type="button" className="secondary" disabled={busy} onClick={()=>choose(item,'approved_demo')}>Setujui simulasi</button>
            <button type="button" className="secondary" disabled={busy} onClick={()=>choose(item,'rejected')}>Tolak simulasi</button>
          </>}
          {writesEnabled&&item.status==='pending'&&(item.requested_by===profile.id||profile.role_id==='administrator')&&
            <button type="button" className="secondary" disabled={busy} onClick={()=>choose(item,'cancelled')}>Batalkan permintaan</button>}
          {item.status==='approved_demo'&&<button type="button" className="secondary" onClick={()=>prepare(item)}>Siapkan draf pemberitahuan</button>}
        </div>
        {decision?.item.id===item.id&&<form className="office-planning-form" onSubmit={event=>void change(event,'decide')}>
          <p>{labels[decision.action]} · {item.document_number}</p>
          <label>Catatan keputusan<textarea rows={3} maxLength={1000} required={decision.action==='rejected'} value={note} onChange={event=>setNote(event.target.value)}/></label>
          <div className="stage03-actions"><button className="primary" disabled={busy}>Konfirmasi keputusan DEMO</button>
            <button type="button" className="secondary" disabled={busy} onClick={()=>setDecision(null)}>Kembali</button></div>
        </form>}
      </li>
    })}</ul>
    {draft&&<section className="office-planning-form" aria-label="Draf pemberitahuan">
      <h3>Draf pemberitahuan email atau WhatsApp</h3>
      <p>Draf ini dapat disalin. Aplikasi tidak mengirim pesan.</p>
      <label>Subjek<input value={draft.title} onChange={event=>setDraft({...draft,title:event.target.value})}/></label>
      <label>Pesan<textarea rows={6} value={draft.body} onChange={event=>setDraft({...draft,body:event.target.value})}/></label>
      <div className="stage03-actions"><button type="button" className="secondary" onClick={()=>void copy()}>Salin draf</button><button type="button" className="secondary" onClick={()=>onNotify(draft)}>Buka di Pemberitahuan DEMO</button>
        <button type="button" className="secondary" onClick={()=>setDraft(null)}>Tutup draf</button></div>
    </section>}
  </section>
}
