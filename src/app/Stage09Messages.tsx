import {useEffect,useRef,useState,type FormEvent} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {OfficeProfile} from '../lib/officeBackend'

export type NoticeDraft={title:string;body:string}
type Channel='email'|'whatsapp'
type Receipt={id:string;channel:Channel;mode:'sandbox'|'external';subject:string;body:string;status:'received_demo'|'sending'|'accepted'|'unknown';created_at:string}
type Config={email:string|null;whatsapp:string|null;ai:boolean}
const channelLabels={email:'Email',whatsapp:'WhatsApp'}
const statusLabels={received_demo:'Masuk kotak uji',sending:'Sedang dikirim',accepted:'Diterima penyedia',unknown:'Perlu verifikasi penyedia'}
const templates={
  undangan:'Yth. Tim Program Fiktif,\n\nKami mengundang Anda pada rapat koordinasi program pendidikan, Senin 12 Januari 2027 pukul 09.00 WIB di Ruang DEMO.\n\nTerima kasih.\nTim Sekretariat DEMO',
  tindak_lanjut:'Yth. Mitra Fiktif,\n\nMohon melengkapi daftar kegiatan proposal contoh paling lambat 15 Januari 2027.\n\nTerima kasih.\nTim Sekretariat DEMO',
}

async function request<T>(client:SupabaseClient,body:Record<string,unknown>,signal?:AbortSignal):Promise<T>{
  const {data}=await client.auth.getSession()
  if(!data.session)throw Error('Sesi tidak tersedia.')
  const response=await fetch('/api/stage09',{method:'POST',headers:{Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify(body),signal})
  const result=await response.json()
  if(!response.ok)throw Error(result.error||'Layanan uji belum tersedia.')
  return result as T
}

export function Stage09Messages({client,profile,writesEnabled,refresh,initial}:{client:SupabaseClient;profile:OfficeProfile;writesEnabled:boolean;refresh:number;initial:NoticeDraft|null}){
  const [channel,setChannel]=useState<Channel>('email')
  const [subject,setSubject]=useState(initial?.title.replace(/^\[DEMO\]\s*/,'')||'Uji pemberitahuan Tahap 09')
  const [body,setBody]=useState(initial?.body||'Ini pesan fiktif untuk menguji pemberitahuan di staging.')
  const [config,setConfig]=useState<Config|null>(null)
  const [items,setItems]=useState<Receipt[]|null>(null)
  const [kind,setKind]=useState<'undangan'|'tindak_lanjut'>('undangan')
  const [confirm,setConfirm]=useState<Channel|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [revision,setRevision]=useState(0)
  const pending=useRef<{key:string;id:string}|null>(null)
  const admin=profile.role_id==='administrator'

  useEffect(()=>{
    const controller=new AbortController()
    void client.from('office_message_demo').select('id,channel,mode,subject,body,status,created_at')
      .order('created_at',{ascending:false}).limit(50).abortSignal(controller.signal).then(result=>{
        if(controller.signal.aborted)return
        if(result.error)setError('Riwayat uji belum dapat dimuat.')
        else setItems((result.data||[]) as Receipt[])
      })
    if(admin)void request<Config>(client,{action:'status'},controller.signal).then(result=>{
      if(!controller.signal.aborted)setConfig(result)
    }).catch(()=>{if(!controller.signal.aborted)setConfig(null)})
    return()=>controller.abort()
  },[client,admin,refresh,revision])

  async function simulate(event:FormEvent){
    event.preventDefault()
    if(busy||!writesEnabled||!subject.trim()||!body.trim())return
    const key=JSON.stringify([channel,subject.trim(),body.trim()])
    if(pending.current?.key!==key)pending.current={key,id:crypto.randomUUID()}
    setBusy(true);setNotice('');setError('')
    try{
      const response=await client.rpc('office_message_demo_send',{p_id:pending.current.id,p_channel:channel,p_subject:subject.trim(),p_body:body.trim()})
      if(response.error)throw response.error
      pending.current=null
      setNotice('Pesan masuk kotak uji staging.')
      setRevision(n=>n+1)
    }catch(reason){setError((reason as Error).message||'Uji belum berhasil.')}
    finally{setBusy(false)}
  }

  async function sendExternal(target:Channel){
    if(!config?.[target]||busy||!writesEnabled||!admin)return
    setBusy(true);setConfirm(null);setError('');setNotice('')
    try{
      await request(client,{action:'send',channel:target,id:crypto.randomUUID()})
      setNotice('Pesan diterima penyedia. Periksa akun tes untuk memastikan pesan sampai.')
    }catch(reason){setError((reason as Error).message||'Status pengiriman belum diketahui.')}
    finally{setBusy(false);setRevision(n=>n+1)}
  }

  function apply(text:string){
    setSubject(kind==='undangan'?'Undangan rapat koordinasi DEMO':'Tindak lanjut proposal DEMO')
    setBody(text.slice(0,2000))
  }
  async function generate(){
    if(!config?.ai||busy)return
    setBusy(true);setError('');setNotice('')
    try{const result=await request<{text:string}>(client,{action:'draft',preset:kind});apply(result.text);setNotice('Draf AI siap diperiksa.')}
    catch(reason){setError((reason as Error).message||'Draf AI belum tersedia.')}
    finally{setBusy(false)}
  }

  return <section className="panel office-planning" aria-label="Pemberitahuan DEMO">
    <p>Kotak uji menyimpan pesan fiktif di staging. Pengiriman eksternal memakai contoh tetap dan tujuan tes yang diatur administrator.</p>
    {error&&<p role="alert" className="office-auth-message">{error}</p>}
    {notice&&<p role="status">{notice}</p>}
    {writesEnabled&&<>
      <section className="office-planning-form">
        <h2>Asisten draf surat</h2>
        <div className="stage03-actions">
          <label>Contoh surat<select value={kind} onChange={e=>setKind(e.target.value as typeof kind)}><option value="undangan">Undangan rapat</option><option value="tindak_lanjut">Tindak lanjut proposal</option></select></label>
          <button type="button" className="secondary" disabled={busy} onClick={()=>{apply(templates[kind]);setNotice('Draf template siap disunting.')}}>Pakai template</button>
          {config?.ai&&<button type="button" className="secondary" disabled={busy} onClick={()=>void generate()}>Buat draf AI DEMO</button>}
        </div>
        {!config?.ai&&<p>Model AI belum dikonfigurasi. Template tersedia untuk menyusun draf.</p>}
      </section>
      <form className="office-planning-form" onSubmit={simulate}>
        <h2>Draf pesan uji</h2>
        <div className="stage03-fields">
          <label>Kanal uji<select value={channel} onChange={event=>setChannel(event.target.value as Channel)}>
            <option value="email">Email</option><option value="whatsapp">WhatsApp</option>
          </select></label>
          <label>Subjek DEMO<input required maxLength={193} value={subject} onChange={event=>setSubject(event.target.value)}/></label>
        </div>
        <label>Pesan DEMO<textarea required rows={6} maxLength={2000} value={body} onChange={event=>setBody(event.target.value)}/></label>
        <button className="primary" disabled={busy||!subject.trim()||!body.trim()}>Kirim ke kotak uji</button>
      </form>
      {admin&&<section className="office-planning-form">
        <h2>Uji pengiriman ke akun tes</h2>
        {(['email','whatsapp'] as const).map(target=><div key={target} className="stage03-actions">
          <p>{channelLabels[target]} · {config?.[target]||'Pengirim belum dikonfigurasi'}</p>
          {config?.[target]&&<button type="button" className="secondary" disabled={busy} onClick={()=>setConfirm(target)}>Siapkan uji {channelLabels[target]}</button>}
        </div>)}
        {confirm&&<div className="stage03-actions">
          <p>Kirim {confirm==='email'?'pesan DEMO tetap':'template tes Meta hello_world'} ke {config?.[confirm]}?</p>
          <button type="button" className="primary" disabled={busy} onClick={()=>void sendExternal(confirm)}>Konfirmasi pengiriman uji</button>
          <button type="button" className="secondary" onClick={()=>setConfirm(null)}>Batal</button>
        </div>}
      </section>}
    </>}
    <h2>Riwayat uji</h2>
    {!items&&!error&&<p role="status">Memuat riwayat…</p>}{items?.length===0&&<p>Belum ada pesan uji.</p>}
    <ul className="office-planning-list">{items?.map(item=><li key={item.id} className="stage03-disposition">
      <h3>{item.subject}</h3><p>{channelLabels[item.channel]} · {statusLabels[item.status]}</p>
      <p className="office-planning-notes">{item.body}</p>
    </li>)}</ul>
  </section>
}
