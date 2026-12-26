import {useCallback, useEffect, useState, type FormEvent} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {OfficeProfile} from '../lib/officeBackend'
import {wibDay} from '../domain/officeCalendar'

type Status = 'open' | 'in_progress' | 'completed'
type Priority = 'normal' | 'high' | 'urgent'
type Task = {
  id: string; created_by: string; assignee_id: string; title: string; notes: string
  due_on: string | null; priority: Priority; status: Status; revision: number
}
type Person = {id: string; display_name: string}
type Draft = {id: string; revision: number | null; title: string; notes: string; assignee: string; due: string; priority: Priority}

const statuses: Record<Status, string> = {open:'Terbuka', in_progress:'Dikerjakan', completed:'Selesai'}
const priorities: Record<Priority, string> = {normal:'Biasa', high:'Tinggi', urgent:'Mendesak'}
const dateFormat = new Intl.DateTimeFormat('id-ID', {dateStyle:'medium', timeZone:'Asia/Jakarta'})

export function TaskWorkspace({client, profile, writesEnabled, refresh}: {
  client: SupabaseClient; profile: OfficeProfile; writesEnabled: boolean; refresh: number
}) {
  const [items, setItems] = useState<Task[] | null>(null)
  const [people, setPeople] = useState<Person[]>([])
  const [labels, setLabels] = useState<Record<string, string>>({})
  const [filter, setFilter] = useState<Status | 'all'>('all')
  const [scope, setScope] = useState<'all' | 'mine' | 'created'>('all')
  const [page, setPage] = useState(0)
  const [total, setTotal] = useState(0)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const reload = useCallback(async (signal?: AbortSignal) => {
    let query = client.from('office_tasks').select('id,created_by,assignee_id,title,notes,due_on,priority,status,revision', {count:'exact'})
      .order('due_on', {nullsFirst:false}).order('created_at', {ascending:false}).order('id')
    if (filter !== 'all') query = query.eq('status', filter)
    if (scope !== 'all') query = query.eq(scope === 'mine' ? 'assignee_id' : 'created_by', profile.id)
    query = query.range(page*25, page*25+24)
    const request = signal ? query.abortSignal(signal) : query
    const directory = client.rpc('office_task_people')
    const [result, directoryResult] = await Promise.all([request, signal ? directory.abortSignal(signal) : directory])
    if (signal?.aborted) return
    if (result.error) throw result.error
    if (directoryResult.error) throw directoryResult.error
    const tasks = (result.data || []) as Task[]
    const ids = [...new Set(tasks.flatMap(item => [item.created_by, item.assignee_id]))]
    const names = ids.length ? await client.rpc('office_task_names', {p_ids:ids}) : {data: [], error: null}
    if (signal?.aborted) return
    if (names.error) throw names.error
    const count = result.count || 0
    if (count > 0 && page * 25 >= count) { setPage(Math.floor((count - 1) / 25)); return }
    setTotal(count)
    setItems(tasks)
    setPeople((directoryResult.data || []) as Person[])
    setLabels(Object.fromEntries(((names.data || []) as Person[]).map(person => [person.id, person.display_name])))
  }, [client, filter, scope, page, profile.id])

  useEffect(() => {
    const controller = new AbortController()
    setError('')
    void reload(controller.signal).catch(reason => {
      if (!controller.signal.aborted) setError((reason as Error).message || 'Tugas belum dapat dimuat.')
    })
    return () => controller.abort()
  }, [reload, refresh])

  function edit(item?: Task) {
    setError('')
    setMessage('')
    setDraft(item ? {id:item.id, revision:item.revision, title:item.title, notes:item.notes, assignee:item.assignee_id, due:item.due_on || '', priority:item.priority}
      : {id:crypto.randomUUID(), revision:null, title:'', notes:'', assignee:profile.id, due:'', priority:'normal'})
  }
  function update(change: Partial<Draft>) {
    setDraft(previous => previous ? {...previous, ...change} : null)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft || busy || !writesEnabled) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await client.rpc('office_task_save', {
        p_id:draft.id, p_revision:draft.revision, p_title:draft.title, p_notes:draft.notes,
        p_assignee:draft.assignee, p_due_on:draft.due || null, p_priority:draft.priority,
      })
      if (result.error) throw result.error
      setDraft(null)
      setMessage('Tugas tersimpan.')
      await reload()
    } catch (reason) {
      setError((reason as Error).message || 'Tugas gagal disimpan.')
    } finally {
      setBusy(false)
    }
  }

  async function changeStatus(item: Task, status: Status) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await client.rpc('office_task_status', {p_id:item.id,p_revision:item.revision,p_status:status})
      if (result.error) throw result.error
      setMessage('Status tugas diperbarui.')
      await reload()
    } catch (reason) {
      setError((reason as Error).message || 'Status gagal diperbarui.')
    } finally {
      setBusy(false)
    }
  }

  const today = wibDay()
  const visible = items || []

  return <section className="panel office-planning" aria-label="Daftar tugas">
    <div className="stage03-actions">
      <label>Penugasan<select value={scope} onChange={event=>{setScope(event.target.value as typeof scope);setPage(0)}}>
        <option value="all">Semua yang bisa diakses</option><option value="mine">Ditugaskan kepada saya</option><option value="created">Dibuat oleh saya</option>
      </select></label>
      <label>Status tugas<select value={filter} onChange={event=>{setFilter(event.target.value as typeof filter);setPage(0)}}>
        <option value="all">Semua status</option>{Object.entries(statuses).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select></label>
      {writesEnabled && items && <button type="button" className="primary" disabled={busy} onClick={()=>edit()}>Tambah tugas</button>}
    </div>
    {error && <p role="alert" className="office-auth-message">{error}</p>}
    {message && <p role="status">{message}</p>}
    {draft && <form className="office-planning-form" onSubmit={save}>
      <h2>{draft.revision ? 'Edit tugas' : 'Tugas baru'}</h2>
      <div className="stage03-fields">
        <label>Judul tugas<input autoFocus required maxLength={200} value={draft.title} onChange={event=>update({title:event.target.value})}/></label>
        <label>Penanggung jawab<select value={draft.assignee} onChange={event=>update({assignee:event.target.value})} required>
          {!people.some(person=>person.id===draft.assignee) && <option value={draft.assignee}>{labels[draft.assignee] || 'Penanggung jawab saat ini'}</option>}
          {people.map(person=><option value={person.id} key={person.id}>{person.display_name}</option>)}
        </select></label>
        <label>Tenggat WIB<input type="date" value={draft.due} onChange={event=>update({due:event.target.value})}/></label>
        <label>Prioritas<select value={draft.priority} onChange={event=>update({priority:event.target.value as Priority})}>
          {Object.entries(priorities).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select></label>
      </div>
      <label>Catatan tugas<textarea rows={3} maxLength={5000} value={draft.notes} onChange={event=>update({notes:event.target.value})}/></label>
      <div className="stage03-actions">
        <button className="primary" disabled={busy}>Simpan tugas</button>
        <button type="button" className="secondary" disabled={busy} onClick={()=>setDraft(null)}>Batal</button>
      </div>
    </form>}
    {items === null && !error && <p role="status">Memuat tugas…</p>}
    {items !== null && !visible.length && <p>Belum ada tugas untuk filter ini.</p>}
    <ul className="office-planning-list">
      {visible.map(item=>{
        const manage = item.created_by === profile.id || profile.role_id === 'administrator'
        const late = item.due_on && item.due_on < today && item.status !== 'completed'
        return <li key={item.id} className="stage03-disposition">
          <h3>{item.title}</h3>
          <p>{labels[item.assignee_id] || 'Penanggung jawab'} · {statuses[item.status]} · Prioritas {priorities[item.priority].toLowerCase()}</p>
          {item.due_on && <p>{late ? 'Lewat tenggat' : 'Tenggat'} · {dateFormat.format(new Date(item.due_on + 'T00:00:00+07:00'))}</p>}
          {item.notes && <p className="office-planning-notes">{item.notes}</p>}
          {writesEnabled && <div className="stage03-actions">
            {item.status==='open' && <button type="button" className="secondary" disabled={busy} onClick={()=>void changeStatus(item,'in_progress')}>Mulai kerjakan</button>}
            {item.status!=='completed' && <button type="button" className="secondary" disabled={busy} onClick={()=>void changeStatus(item,'completed')}>Tandai selesai</button>}
            {manage && item.status==='completed' && <button type="button" className="secondary" disabled={busy} onClick={()=>void changeStatus(item,'open')}>Buka kembali</button>}
            {manage && item.status!=='completed' && <button type="button" className="secondary" disabled={busy} onClick={()=>edit(item)}>Edit tugas</button>}
          </div>}
        </li>
      })}
    </ul>
    {total > 25 && <div className="stage03-actions"><button type="button" className="secondary" disabled={page===0||busy} onClick={()=>setPage(n=>n-1)}>Sebelumnya</button><span>{page*25+1}–{Math.min((page+1)*25,total)} dari {total}</span><button type="button" className="secondary" disabled={(page+1)*25>=total||busy} onClick={()=>setPage(n=>n+1)}>Berikutnya</button></div>}
  </section>
}
