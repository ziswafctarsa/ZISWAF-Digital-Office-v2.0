import {useEffect,useRef,useState} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import {Archive,Download,Eye,File,FolderOpen,RefreshCw,Upload,X} from 'lucide-react'
import {AttachmentPreview} from '../features/AttachmentPreview'
import {downloadAttachment,driveRequest,forgetUpload,uploadAttachment,type StoredAttachment,type PendingUpload,type DriveStatus} from '../lib/driveClient'
import {isUploadSizeWithinLimit} from '../domain/policy'

export function DriveAttachments({client,document,editable,administrator}:{client:SupabaseClient;document:string;editable:boolean;administrator:boolean}){
 const [items,setItems]=useState<StoredAttachment[]>([]),[pending,setPending]=useState<PendingUpload[]>([]),[status,setStatus]=useState<DriveStatus|null>(null),[files,setFiles]=useState<File[]>([]),[replacement,setReplacement]=useState<string|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[progress,setProgress]=useState(0),[preview,setPreview]=useState<File|null>(null)
 const input=useRef<HTMLInputElement>(null)
 const reload=async()=>{
  const {data,error}=await client.from('attachments').select('id,document_id,filename,mime_type,size_bytes,version_group,version,archived_at,created_at').eq('document_id',document).order('created_at',{ascending:false})
  if(error)throw error
  setItems(data||[])
  const current=await driveRequest<DriveStatus>(client,{action:'status'})
  setStatus(current)
  if(editable&&current.configured&&current.connected){const p=await driveRequest<{items:PendingUpload[]}>(client,{action:'pending',document,id:document});setPending(p.items||[])}
 }
 useEffect(()=>{void reload().catch(e=>setMessage(e.message||'Lampiran belum dapat dimuat.'))},[document,editable])
 const connect=async()=>{setBusy(true);setMessage('');try{const result=await driveRequest<{url:string}>(client,{action:'connect'});location.assign(result.url)}catch(e){setMessage((e as Error).message)}finally{setBusy(false)}}
 const ensure=async()=>{setBusy(true);setMessage('');try{const r=await driveRequest<{year:string}>(client,{action:'ensure'});setMessage('Lima folder tahun '+r.year+' sudah tersedia.');await reload()}catch(e){setMessage((e as Error).message)}finally{setBusy(false)}}
 const upload=async()=>{
  setBusy(true);setMessage('');setProgress(0)
  try{
   for(let i=0;i<files.length;i++){const file=files[i];await uploadAttachment(client,document,file,replacement,n=>setProgress((i+n)/files.length));setFiles(old=>old.filter(f=>f!==file))}
   setReplacement(null);if(input.current)input.current.value='';setMessage('Lampiran tersimpan di arsip Drive privat.')
  }catch(e){setMessage((e as Error).message+' Pilih ulang file yang sama untuk melanjutkan.')}
  finally{setBusy(false);try{await reload()}catch(e){setMessage((e as Error).message)}}
 }
 const mutate=async(id:string,action:'archive'|'restore'|'cancel')=>{setBusy(true);setMessage('');try{await driveRequest(client,{action,document,id});if(action==='cancel')forgetUpload(document,id);await reload()}catch(e){setMessage((e as Error).message)}finally{setBusy(false)}}
 const open=async(a:StoredAttachment,download=false)=>{setBusy(true);setMessage('');try{const file=await downloadAttachment(client,a);if(download){const url=URL.createObjectURL(file),link=window.document.createElement('a');link.href=url;link.download=file.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}else setPreview(file)}catch(e){setMessage((e as Error).message)}finally{setBusy(false)}}
 const pick=(replace:string|null)=>{setReplacement(replace);setFiles([]);if(input.current){input.current.value='';input.current.multiple=!replace;input.current.click()}}
 return <section className="drive-attachments" aria-label="Lampiran dokumen">
 <div className="drive-heading"><h3><FolderOpen size={19}/> Lampiran & versi</h3><button type="button" className="icon-btn" onClick={()=>void reload().catch(e=>setMessage(e.message))} aria-label="Muat ulang lampiran"><RefreshCw size={16}/></button></div>
 {!status&&!message&&<p className="drive-notice" role="status">Memeriksa koneksi Google Drive…</p>}
 {status&&!status.connected&&<div className="drive-notice"><strong>{status.configured?'Google Drive belum terhubung':'Konfigurasi server Google Drive belum lengkap.'}</strong>{status.configured&&<p>Administrator perlu menghubungkan akun penyimpanan sebelum mengunggah lampiran.</p>}{administrator&&status.configured&&<button type="button" className="primary" disabled={busy} onClick={connect}>Hubungkan Google Drive</button>}</div>}
 {administrator&&status?.connected&&<div className="stage03-actions"><button type="button" className="secondary" disabled={busy} onClick={ensure}>Siapkan lima folder tahun WIB</button><button type="button" className="secondary" disabled={busy} onClick={connect}>Hubungkan ulang Drive</button></div>}
 {editable&&status?.connected&&<div className="drive-upload"><input ref={input} type="file" multiple={!replacement} hidden onChange={e=>{const selected=Array.from(e.target.files||[]);if(selected.some(f=>!isUploadSizeWithinLimit(f.size))){setMessage('Setiap file harus berukuran maksimal 50 MB dan tidak kosong.');setFiles([]);e.target.value='';return}setFiles(selected);setMessage('')}}/><button type="button" className="secondary" disabled={busy} onClick={()=>pick(null)}><Upload size={16}/> Pilih lampiran</button><small>Maks. 50 MB/file · beberapa file sekaligus</small>
 {files.length>0&&<><p>{replacement?'Versi baru: ':''}{files.map(f=>f.name).join(', ')}</p><button type="button" className="primary" disabled={busy} onClick={upload}>{busy?'Mengunggah…':'Unggah ke Drive'}</button>{busy&&<progress value={progress} max={1}/>}</>}
 </div>}
 {message&&<p role="status" className="drive-notice">{message}</p>}
 {pending.map(p=><div className="drive-list-row" key={p.id}><File size={18}/><div><strong>{p.filename}</strong><small>Unggahan belum selesai · pilih ulang file yang sama</small></div><button type="button" className="secondary" disabled={busy} onClick={()=>mutate(p.id,'cancel')}>Batalkan</button></div>)}
 {!items.length&&<p className="drive-empty">Belum ada lampiran.</p>}
 {items.map(a=><div className={'drive-list-row '+(a.archived_at?'drive-archived':'')} key={a.id}><File size={18}/><div><strong>{a.filename}</strong><small>Versi {a.version} · {(a.size_bytes/1000000).toFixed(2)} MB · {a.archived_at?'Diarsipkan':'Aktif'}</small></div><div className="drive-row-actions"><button type="button" className="icon-btn" disabled={busy} aria-label={'Pratinjau '+a.filename} onClick={()=>open(a)}><Eye size={17}/></button><button type="button" className="icon-btn" disabled={busy} aria-label={'Unduh '+a.filename} onClick={()=>open(a,true)}><Download size={16}/></button>{editable&&(a.archived_at?<button type="button" className="secondary" disabled={busy} onClick={()=>mutate(a.id,'restore')}>Pulihkan</button>:<><button type="button" className="secondary" disabled={busy} onClick={()=>pick(a.id)}>Versi baru</button><button type="button" className="icon-btn" disabled={busy} aria-label={'Arsipkan '+a.filename} onClick={()=>mutate(a.id,'archive')}><Archive size={16}/></button></>)}</div></div>)}
 {preview&&<div className="drive-preview"><header className="drive-heading"><h4>{preview.name}</h4><button type="button" className="icon-btn" aria-label="Tutup pratinjau" onClick={()=>setPreview(null)}><X size={18}/></button></header><AttachmentPreview name={preview.name} file={preview} persisted onClose={()=>setPreview(null)}/></div>}
 </section>
}


