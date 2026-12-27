import {useEffect, useState} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import {driveRequest, type DriveStatus} from '../lib/driveClient'

export function DriveSettings({client}: {client: SupabaseClient}) {
  const [status, setStatus] = useState<DriveStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [statusError, setStatusError] = useState('')
  const [statusAttempt, setStatusAttempt] = useState(0)

  useEffect(() => {
    let current = true
    void driveRequest<DriveStatus>(client, {action: 'status'}).then(
      result => { if (current) setStatus(result) },
      (error: Error) => { if (current) setStatusError(error.message || 'Koneksi Google Drive belum dapat diperiksa.') },
    )
    return () => { current = false }
  }, [client, statusAttempt])

  async function run(action: 'connect' | 'ensure') {
    setBusy(true)
    setMessage('')
    try {
      if (action === 'connect') {
        const result = await driveRequest<{url: string}>(client, {action})
        window.location.assign(result.url)
      } else {
        const result = await driveRequest<{year: string}>(client, {action})
        setMessage('Koneksi berhasil. Lima folder tahun ' + result.year + ' tersedia.')
      }
    } catch (error) {
      setMessage((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return <section className="panel register-panel drive-attachments">
    <h2>Koneksi penyimpanan</h2>
    {!statusError && <p role="status">{status?.connected ? 'Google Drive terhubung.' : status?.configured ? 'Google Drive belum terhubung.' : status ? 'Konfigurasi server Google Drive belum lengkap.' : 'Memeriksa koneksi Google Drive…'}</p>}
    {statusError && <p role="alert">{statusError}</p>}
    <div className="stage03-actions">
      {statusError && <button className="secondary" onClick={() => { setStatusError(''); setStatusAttempt(attempt => attempt + 1) }}>Periksa ulang koneksi</button>}
      {status?.configured && <button className="primary" disabled={busy} onClick={() => void run('connect')}>{status.connected ? 'Hubungkan ulang Google Drive' : 'Hubungkan Google Drive'}</button>}
      {status?.connected && <button className="secondary" disabled={busy} onClick={() => void run('ensure')}>Uji koneksi dan folder</button>}
    </div>
    {message && <p role="status">{message}</p>}
  </section>
}
