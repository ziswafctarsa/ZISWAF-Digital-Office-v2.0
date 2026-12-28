import {useCallback, useEffect, useRef, useState, type FormEvent} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {OfficeDocument, OfficeProfile} from '../lib/officeBackend'

type Person = {id: string; display_name: string}
type Entry = {
  id: string
  parent_id?: string | null
  sender_name?: string
  recipient_id: string
  recipient_name?: string
  instructions: string
  state: 'open' | 'completed'
  created_at: string
  open_children?: number
}

export function DispositionPanel({client, document, profile, writesEnabled, onChanged}: {
  client: SupabaseClient
  document: OfficeDocument
  profile: OfficeProfile
  writesEnabled: boolean
  onChanged?: () => void
}) {
  const [entries, setEntries] = useState<Entry[]>([])
  const [directory, setDirectory] = useState<Person[]>([])
  const [targets, setTargets] = useState<Person[]>([])
  const [parent, setParent] = useState<Entry | null>(null)
  const [recipient, setRecipient] = useState('')
  const [instructions, setInstructions] = useState('')
  const [hierarchy, setHierarchy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const pendingId = useRef<{key: string; id: string} | null>(null)
  const form = useRef<HTMLFormElement>(null)
  const dispatch = ['administrator', 'secretariat', 'leadership'].includes(profile.role_id)
  const canWrite = writesEnabled && document.status !== 'archived'

  const reload = useCallback(async (signal?: AbortSignal) => {
    const thread = client.rpc('office_disposition_thread', {p_document: document.id})
    const result = await (signal ? thread.abortSignal(signal) : thread)
    if (signal?.aborted) return
    if (!result.error) {
      setHierarchy(true)
      setEntries((result.data || []) as Entry[])
    } else if (['PGRST202', '42883'].includes(result.error.code)) {
      const query = client.from('dispositions').select('id,recipient_id,instructions,state,created_at')
        .eq('document_id', document.id).order('created_at').order('id')
      const legacy = await (signal ? query.abortSignal(signal) : query)
      if (signal?.aborted) return
      if (legacy.error) throw legacy.error
      setHierarchy(false)
      setEntries((legacy.data || []) as Entry[])
    } else {
      throw result.error
    }
  }, [client, document.id])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    void reload(controller.signal).catch(() => {
      if (!controller.signal.aborted) setError('Riwayat disposisi belum dapat dimuat.')
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [reload])

  useEffect(() => {
    if (!dispatch) return
    const controller = new AbortController()
    void client.rpc('office_recipients').abortSignal(controller.signal).then(result => {
      if (controller.signal.aborted) return
      if (result.error) setError('Daftar penerima disposisi belum dapat dimuat.')
      else setDirectory((result.data || []) as Person[])
    })
    return () => controller.abort()
  }, [client, dispatch])

  useEffect(() => {
    if (!parent || !canWrite) return
    const controller = new AbortController()
    void client.rpc('office_disposition_forward_targets', {p_parent: parent.id}).abortSignal(controller.signal).then(result => {
      if (controller.signal.aborted) return
      if (result.error) setError('Daftar penerima terusan belum dapat dimuat.')
      else setTargets((result.data || []) as Person[])
    })
    return () => controller.abort()
  }, [client, parent, canWrite])

  useEffect(() => {
    if (parent) form.current?.querySelector('select')?.focus()
  }, [parent])

  function chooseParent(entry: Entry | null) {
    setParent(entry)
    setTargets([])
    setRecipient('')
    setInstructions('')
    setMessage('')
    setError('')

  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!recipient || !instructions.trim() || busy) return
    setBusy(true)
    setError('')
    setMessage('')
    const note = instructions.trim()
    const key = JSON.stringify([parent?.id, recipient, note])
    if (pendingId.current?.key !== key) pendingId.current = {key, id: crypto.randomUUID()}
    try {
      const result = parent
        ? await client.rpc('office_disposition_forward', {
          p_id: pendingId.current.id, p_parent: parent.id, p_recipient: recipient, p_instructions: note,
        })
        : await client.rpc('office_disposition', {
          p_id: pendingId.current.id, p_document: document.id, p_recipient: recipient,
          p_instructions: note, p_complete: false,
        })
      if (result.error) throw result.error
      pendingId.current = null
      chooseParent(null)
      setMessage(parent ? 'Disposisi diteruskan.' : 'Disposisi dikirim.')
      onChanged?.()
      await reload()
    } catch (reason) {
      setError((reason as Error).message || 'Disposisi gagal dikirim.')
    } finally {
      setBusy(false)
    }
  }

  async function complete(entry: Entry) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await client.rpc('office_disposition', {
        p_id: entry.id, p_document: document.id, p_recipient: entry.recipient_id,
        p_instructions: '', p_complete: true,
      })
      if (result.error) throw result.error
      if (parent?.id === entry.id) chooseParent(null)
      setMessage('Disposisi selesai.')
      onChanged?.()
      await reload()
    } catch (reason) {
      setError((reason as Error).message || 'Disposisi gagal diselesaikan.')
    } finally {
      setBusy(false)
    }
  }

  const ids = new Set(entries.map(entry => entry.id))
  const children = new Map<string | null, Entry[]>()
  for (const entry of entries) {
    const key = entry.parent_id && ids.has(entry.parent_id) ? entry.parent_id : null
    const siblings = children.get(key) || []
    siblings.push(entry)
    children.set(key, siblings)
  }

  function renderEntries(branch: Entry[]) {
    return <ol className="disposition-branch">
      {branch.map(entry => <li key={entry.id} className="stage03-disposition">
        <strong>{entry.sender_name && entry.sender_name + ' → '}{entry.recipient_name || directory.find(person => person.id === entry.recipient_id)?.display_name || 'Penerima'}</strong>
        <small>{entry.parent_id ? 'Terusan' : 'Disposisi'} · {entry.state === 'open' ? 'Terbuka' : 'Selesai'}</small>
        <p>{entry.instructions}</p>
        {canWrite && entry.state === 'open' && <div className="stage03-actions">
          {hierarchy && entry.recipient_id === profile.id && <button type="button" className="secondary" disabled={busy} onClick={() => chooseParent(entry)}>Teruskan disposisi</button>}
          {(profile.role_id === 'administrator' || entry.recipient_id === profile.id) &&
            <button type="button" className="secondary" disabled={busy || !!entry.open_children} onClick={() => void complete(entry)}>Tandai selesai</button>}
          {!!entry.open_children && <small>{entry.open_children} terusan masih terbuka</small>}
        </div>}
        {children.get(entry.id)?.length ? renderEntries(children.get(entry.id)!) : null}
      </li>)}
    </ol>
  }

  const options = parent ? targets : directory
  return <section aria-label="Disposisi">
    <h3>{hierarchy ? 'Disposisi bertingkat' : 'Disposisi'}</h3>
    {error && <p role="alert" className="office-auth-message">{error}</p>}
    {message && <p role="status">{message}</p>}
    {loading ? <p role="status">Memuat disposisi…</p> : entries.length ? renderEntries(children.get(null) || []) : <p>Belum ada disposisi.</p>}
    {canWrite && (dispatch || parent) && <form ref={form} onSubmit={send}>
      {parent && <p>Terusan dari {parent.sender_name || 'pengirim sebelumnya'}</p>}
      <label>Tujuan disposisi<select value={recipient} onChange={event => setRecipient(event.target.value)} required>
        <option value="">Pilih penerima</option>
        {options.map(person => <option key={person.id} value={person.id}>{person.display_name}</option>)}
      </select></label>
      <label>Instruksi<textarea value={instructions} onChange={event => setInstructions(event.target.value)} rows={3} maxLength={5000} required /></label>
      <div className="stage03-actions">
        <button className="primary" type="submit" disabled={busy || !recipient || !instructions.trim()}>{parent ? 'Kirim terusan' : 'Kirim disposisi'}</button>
        {parent && <button className="secondary" type="button" disabled={busy} onClick={() => chooseParent(null)}>Batal meneruskan</button>}
      </div>
    </form>}
  </section>
}
