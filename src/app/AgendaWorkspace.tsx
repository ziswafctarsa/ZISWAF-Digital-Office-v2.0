import {useCallback, useEffect, useState, type FormEvent} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {OfficeProfile} from '../lib/officeBackend'
import {MeetingMinutes} from './MeetingMinutes'
import {dateLabel, offsetDay, weekStart, wibDay, wibInput, wibTimestamp} from '../domain/officeCalendar'

type Visibility = 'private' | 'division'
type EventItem = {
  id: string; organizer_id: string; title: string; notes: string; location: string
  starts_at: string; ends_at: string; visibility: Visibility; cancelled_at: string | null; revision: number
}
type Draft = {id: string; revision: number | null; title: string; notes: string; location: string; start: string; end: string; visibility: Visibility}
const dates = new Intl.DateTimeFormat('id-ID', {dateStyle:'medium', timeStyle:'short', timeZone:'Asia/Jakarta'})

export function AgendaWorkspace({client, profile, writesEnabled, refresh}: {
  client: SupabaseClient; profile: OfficeProfile; writesEnabled: boolean; refresh: number
}) {
  const [start, setStart] = useState(() => weekStart(wibDay()))
  const [showCancelled, setShowCancelled] = useState(false)
  const [items, setItems] = useState<EventItem[] | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [minutesId, setMinutesId] = useState<string | null>(null)
  const [cancelId, setCancelId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const end = offsetDay(start, 7)

  const reload = useCallback(async (signal?: AbortSignal) => {
    const query = client.from('office_agenda').select('id,organizer_id,title,notes,location,starts_at,ends_at,visibility,cancelled_at,revision')
      .lt('starts_at', wibTimestamp(end+'T00:00')).gt('ends_at', wibTimestamp(start+'T00:00'))
      .order('starts_at').order('id')
    const result = await (signal ? query.abortSignal(signal) : query)
    if (signal?.aborted) return
    if (result.error) throw result.error
    setItems((result.data || []) as EventItem[])
  }, [client, start, end])

  useEffect(() => {
    const controller=new AbortController()
    setError('')
    setItems(null)
    void reload(controller.signal).catch(reason => {
      if (!controller.signal.aborted) setError((reason as Error).message || 'Agenda belum dapat dimuat.')
    })
    return () => controller.abort()
  }, [reload, refresh])

  function edit(item?: EventItem) {
    const today = wibDay()
    const day = today >= start && today < end ? today : start
    setMessage('')
    setError('')
    setCancelId(null)
    setDraft(item ? {id:item.id, revision:item.revision, title:item.title, notes:item.notes, location:item.location, start:wibInput(item.starts_at), end:wibInput(item.ends_at), visibility:item.visibility}
      : {id:crypto.randomUUID(), revision:null, title:'', notes:'', location:'', start:day+'T09:00', end:day+'T10:00', visibility:'division'})
  }
  function update(change: Partial<Draft>) {
    setDraft(previous => previous ? {...previous, ...change} : null)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft || busy || !writesEnabled) return
    setError('')
    setMessage('')
    if (!draft.start || !draft.end || draft.start >= draft.end) {
      setError('Waktu selesai harus setelah waktu mulai.')
      return
    }
    setBusy(true)
    try {
      const result = await client.rpc('office_agenda_save', {
        p_id:draft.id, p_revision:draft.revision, p_title:draft.title, p_notes:draft.notes,
        p_location:draft.location, p_starts_at:wibTimestamp(draft.start), p_ends_at:wibTimestamp(draft.end), p_visibility:draft.visibility,
      })
      if (result.error) throw result.error
      setDraft(null)
      setMessage('Agenda tersimpan.')
      const savedWeek = weekStart(draft.start.slice(0,10))
      if (savedWeek !== start) setStart(savedWeek)
      else await reload()
    } catch (reason) {
      setError((reason as Error).message || 'Agenda gagal disimpan.')
    } finally {
      setBusy(false)
    }
  }

  async function cancel(item: EventItem) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await client.rpc('office_agenda_cancel', {p_id:item.id,p_revision:item.revision})
      if (result.error) throw result.error
      setCancelId(null)
      setMessage('Agenda dibatalkan.')
      await reload()
    } catch (reason) {
      setError((reason as Error).message || 'Agenda gagal dibatalkan.')
    } finally {
      setBusy(false)
    }
  }

  const days = Array.from({length:7},(_,i)=>offsetDay(start,i))
  const grouped = new Map<string, EventItem[]>()
  for (const item of items || []) {
    if (item.cancelled_at && !showCancelled) continue
    const itemDay=wibDay(new Date(item.starts_at))
    const day=itemDay<start ? start : itemDay
    const group=grouped.get(day)||[]
    group.push(item)
    grouped.set(day,group)
  }

  return <section className="panel office-planning" aria-label="Agenda mingguan">
    <h2>{dateLabel(start)} hingga {dateLabel(offsetDay(start,6))}</h2>
    <div className="stage03-actions">
      <button type="button" className="secondary" onClick={()=>setStart(offsetDay(start,-7))}>Minggu sebelumnya</button>
      <button type="button" className="secondary" onClick={()=>setStart(weekStart(wibDay()))}>Minggu ini</button>
      <button type="button" className="secondary" onClick={()=>setStart(end)}>Minggu berikutnya</button>
      {writesEnabled && items && <button type="button" className="primary" disabled={busy} onClick={()=>edit()}>Tambah agenda</button>}
    </div>
    <label className="office-planning-checkbox"><input type="checkbox" checked={showCancelled} onChange={event=>setShowCancelled(event.target.checked)}/> Tampilkan agenda dibatalkan</label>
    {error && <p role="alert" className="office-auth-message">{error}</p>}
    {message && <p role="status">{message}</p>}
    {draft && <form className="office-planning-form" onSubmit={save}>
      <h3>{draft.revision ? 'Edit agenda' : 'Agenda baru'}</h3>
      <div className="stage03-fields">
        <label>Judul agenda<input autoFocus required maxLength={200} value={draft.title} onChange={event=>update({title:event.target.value})}/></label>
        <label>Lokasi<input maxLength={250} value={draft.location} onChange={event=>update({location:event.target.value})}/></label>
        <label>Mulai (WIB)<input type="datetime-local" required value={draft.start} onChange={event=>update({start:event.target.value})}/></label>
        <label>Selesai (WIB)<input type="datetime-local" required value={draft.end} onChange={event=>update({end:event.target.value})}/></label>
        <label>Akses agenda<select value={draft.visibility} onChange={event=>update({visibility:event.target.value as Visibility})}><option value="division">Divisi saya</option><option value="private">Pribadi (saya dan admin)</option></select></label>
      </div>
      <label>Catatan agenda<textarea rows={3} maxLength={5000} value={draft.notes} onChange={event=>update({notes:event.target.value})}/></label>
      <div className="stage03-actions"><button className="primary" disabled={busy}>Simpan agenda</button><button type="button" className="secondary" disabled={busy} onClick={()=>setDraft(null)}>Batal</button></div>
    </form>}
    {items===null && !error && <p role="status">Memuat agenda…</p>}
    {items!==null && !grouped.size && <p>Belum ada agenda untuk minggu ini.</p>}
    {days.map(day=>grouped.has(day) && <section key={day} className="office-planning-day">
      <h3>{dateLabel(day)}</h3>
      <ul className="office-planning-list">{grouped.get(day)?.map(item=><li key={item.id} className="stage03-disposition">
        <h4>{item.title}</h4>
        <p>{dates.format(new Date(item.starts_at))} – {dates.format(new Date(item.ends_at))} WIB · {item.visibility==='private'?'Pribadi':'Divisi'}{item.cancelled_at?' · Dibatalkan':''}</p>
        {item.location && <p>{item.location}</p>}
        {item.notes && <p className="office-planning-notes">{item.notes}</p>}
        <div className="stage03-actions">
          <button type="button" className="secondary" aria-expanded={minutesId===item.id}
            onClick={()=>setMinutesId(current=>current===item.id?null:item.id)}>
            {minutesId===item.id?'Tutup notulen':'Rapat & notulen'}
          </button>
        </div>
        {minutesId===item.id&&<MeetingMinutes key={item.id} agendaId={item.id} client={client}
          canManage={writesEnabled&&!item.cancelled_at&&(item.organizer_id===profile.id||profile.role_id==='administrator')}/>}
        {writesEnabled && !item.cancelled_at && (item.organizer_id===profile.id || profile.role_id==='administrator') &&
          <div className="stage03-actions">
            <button type="button" className="secondary" disabled={busy} onClick={()=>edit(item)}>Edit agenda</button>
            {cancelId===item.id ? <>
              <button type="button" className="secondary" disabled={busy} onClick={()=>void cancel(item)}>Konfirmasi batalkan agenda</button>
              <button type="button" className="secondary" disabled={busy} onClick={()=>setCancelId(null)}>Kembali</button>
            </> : <button type="button" className="secondary" disabled={busy} onClick={()=>setCancelId(item.id)}>Batalkan agenda</button>}
          </div>}
      </li>)}</ul>
    </section>)}
  </section>
}
