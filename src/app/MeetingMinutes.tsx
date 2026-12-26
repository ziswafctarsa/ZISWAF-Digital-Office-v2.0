import {useEffect, useState, type FormEvent} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'

type Content = {attendees: string; discussion: string; decisions: string; follow_up: string}
type Minutes = Content & {revision: number; status: 'draft' | 'final'}
const fields = [
  {key:'attendees', label:'Peserta rapat', max:4000, rows:3},
  {key:'discussion', label:'Ringkasan pembahasan', max:20000, rows:5},
  {key:'decisions', label:'Keputusan', max:12000, rows:4},
  {key:'follow_up', label:'Tindak lanjut', max:12000, rows:4},
] as const
const empty: Content = {attendees:'',discussion:'',decisions:'',follow_up:''}

export function MeetingMinutes({client, agendaId, canManage}: {
  client: SupabaseClient
  agendaId: string
  canManage: boolean
}) {
  const [record, setRecord] = useState<Minutes | null>(null)
  const [form, setForm] = useState<Content>(empty)
  const [loading, setLoading] = useState(true)
  const [refresh, setRefresh] = useState(0)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<'finalize' | 'reopen' | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    void client.from('office_meeting_minutes')
      .select('attendees,discussion,decisions,follow_up,revision,status')
      .eq('agenda_id',agendaId).abortSignal(controller.signal).maybeSingle().then(result => {
        if (controller.signal.aborted) return
        setLoading(false)
        if (result.error) {
          setError('Notulen belum dapat dimuat.')
          return
        }
        const item = result.data as Minutes | null
        setRecord(item)
        setForm(item || empty)
      })
    return () => controller.abort()
  }, [client, agendaId, refresh])

  async function save(action: 'save' | 'finalize' | 'reopen') {
    if (busy || !canManage) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await client.rpc('office_meeting_minutes_save', {
        p_agenda:agendaId, p_revision:record?.revision ?? null,
        p_attendees:form.attendees,p_discussion:form.discussion,p_decisions:form.decisions,p_follow_up:form.follow_up,p_action:action,
      })
      if (result.error) throw result.error
      const item = result.data as Minutes
      setRecord(item)
      setForm(item)
      setMessage(action==='finalize'?'Notulen difinalisasi.':action==='reopen'?'Notulen dibuka kembali sebagai draf.':'Draf notulen tersimpan.')
      setConfirm(null)
    } catch (reason) {
      setError((reason as Error).message || 'Perubahan notulen belum tersimpan.')
    } finally {
      setBusy(false)
    }
  }

  const final = record?.status==='final'
  const validFinal = !!form.attendees.trim() && !!form.discussion.trim()
  const loadFailed = !loading && error==='Notulen belum dapat dimuat.'
  return <section className="office-planning-form" aria-label="Notulen rapat">
    <h4>Notulen rapat</h4>
    {loading && <p role="status">Memuat notulen…</p>}
    {error && <p role="alert" className="office-auth-message">{error}</p>}
    {message && <p role="status">{message}</p>}
    {loadFailed && <button type="button" className="secondary" onClick={()=>setRefresh(n=>n+1)}>Muat ulang notulen</button>}
    {!loading&&!loadFailed&&<>
      {record && <p>Status notulen · {final?'Final':'Draf'}</p>}
      {canManage&&!final ? <form onSubmit={(event: FormEvent)=>{event.preventDefault();void save('save')}}>
        {fields.map(field=><label key={field.key}>{field.label}
          <textarea rows={field.rows} maxLength={field.max} value={form[field.key]} disabled={busy}
            onChange={event=>{setConfirm(null);setForm(old=>({...old,[field.key]:event.target.value}))}}/>
        </label>)}
        <div className="stage03-actions">
          <button className="primary" disabled={busy||!!confirm}>Simpan draf notulen</button>
          <button type="button" className="secondary" disabled={busy||!validFinal||!!confirm} onClick={()=>setConfirm('finalize')}>Finalisasi notulen</button>
        </div>
      </form> : record ? <dl>
        {fields.map(field=><div key={field.key}><dt>{field.label}</dt><dd className="office-planning-notes">{record[field.key]||'—'}</dd></div>)}
      </dl> : <p>Belum ada notulen yang dapat dibaca.</p>}
      {canManage&&final&&!confirm&&<button type="button" className="secondary" onClick={()=>setConfirm('reopen')}>Buka kembali sebagai draf</button>}
      {confirm&&<div className="stage03-actions">
        <p>{confirm==='finalize'?'Notulen final bisa dibaca sesuai akses agenda.':'Notulen akan kembali hanya dapat dibaca penyelenggara dan admin.'}</p>
        <button type="button" className="primary" disabled={busy} onClick={()=>void save(confirm)}>{confirm==='finalize'?'Konfirmasi finalisasi':'Konfirmasi buka kembali'}</button>
        <button type="button" className="secondary" disabled={busy} onClick={()=>setConfirm(null)}>Batal</button>
      </div>}
    </>}
  </section>
}
