import {Component,lazy,Suspense,useEffect,useState,useRef,type FormEvent,type ReactNode} from 'react'
import type {Session,SupabaseClient} from '@supabase/supabase-js'
import {LogIn,LogOut,LockKeyhole,FileText,Search,Menu,RefreshCw,ShieldCheck,LayoutDashboard,Inbox,Send,FileSignature,FolderHeart} from 'lucide-react'
import {officeClient,officeEnvironment,getOfficeData,type OfficeRelease,officeRoleLabels,officeStatusLabels,type OfficeProfile,type OfficeDocument,type OfficeCategory,type OfficeType} from '../lib/officeBackend'

import {Operations} from './Operations'
import {Migration} from './Migration'
import {HistoricalArchive} from './HistoricalArchive'
import {OfficeReceipts} from './OfficeReceipts'
import {DriveSettings} from './DriveSettings'
import {TaskWorkspace} from './TaskWorkspace'
import {AgendaWorkspace} from './AgendaWorkspace'
import {ContactWorkspace} from './ContactWorkspace'
import {MonitoringWorkspace} from './MonitoringWorkspace'
import {TteDemo} from './TteDemo'
import {Stage09Messages,type NoticeDraft} from './Stage09Messages'
import {CorrespondenceDialog} from './CorrespondenceDialog'
import {driveRequest,type DriveStatus} from '../lib/driveClient'
const setupFromInvite=typeof window!=='undefined'&&/[#&?]type=(invite|recovery)(&|$)/.test(window.location.href)
const DocumentOcr=lazy(()=>import('../features/DocumentOcr').then(module=>({default:module.DocumentOcr})))
const SatSetPdf=lazy(()=>import('../features/SatSetPdf').then(module=>({default:module.SatSetPdf})))

class DocumentToolBoundary extends Component<{name: string; children: ReactNode}, {failed: boolean}> {
 state = {failed: false}

 static getDerivedStateFromError() {
  return {failed: true}
 }

 render() {
  if (!this.state.failed) return this.props.children
  return <section className="panel empty">
   <p role="alert">{this.props.name} belum dapat dimuat. Muat ulang halaman dan buka alat kembali.</p>
   <button type="button" className="primary" onClick={() => window.location.reload()}>Muat ulang halaman</button>
  </section>
 }
}

const icons:Record<string,typeof FileText>={incoming:Inbox,outgoing:Send,director:ShieldCheck,contract:FileSignature,proposal:FolderHeart}
function AuthCard({children}:{children:React.ReactNode}){return <main className="app office-auth"><section className="panel office-auth-card"><img src="/brand/ziswaf-logo.png" alt="ZISWAF CTARSA"/><div className="office-auth-title"><LockKeyhole size={18}/><span>Digital Office 2.0 · {officeEnvironment==='production'?'Production':'Staging'}</span></div>{children}</section></main>}
function Login({client}:{client:SupabaseClient}){
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[reset,setReset]=useState(false)
 const submit=async(e:FormEvent)=>{e.preventDefault();setBusy(true);setMessage('');try{if(reset){const {error}=await client.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin+(officeEnvironment==='production'?'/':'/?mode=staging')});if(error)throw error;setMessage('Jika email terdaftar, tautan pengaturan ulang kata sandi akan dikirim.')}else{const {error}=await client.auth.signInWithPassword({email,password});if(error)throw error}}catch{setMessage(reset?'Permintaan pengaturan ulang gagal. Coba kembali.':'Login gagal. Periksa email, kata sandi, dan status akun.')}finally{setBusy(false)}}
 return <AuthCard><h1>{reset?'Atur ulang kata sandi':'Masuk ke Digital Office'}</h1><p>Gunakan akun resmi yang telah diberikan akses.</p><form onSubmit={submit}><label>Email kantor<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="nama@organisasi.id"/></label>{!reset&&<label>Kata sandi<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>}<button className="primary" disabled={busy} type="submit"><LogIn size={16}/>{busy?'Memproses…':reset?'Kirim tautan reset':'Masuk'}</button></form>{message&&<p role="status" className="office-auth-message">{message}</p>}<button className="text-btn" onClick={()=>{setReset(!reset);setPassword('');setMessage('')}}>{reset?'Kembali ke login':'Lupa kata sandi?'}</button></AuthCard>
}
function RecoverPassword({client,onDone}:{client:SupabaseClient;onDone:()=>void}){
 const [password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const submit=async(e:FormEvent)=>{e.preventDefault();if(password!==confirm){setError('Kata sandi belum sama.');return}setBusy(true);setError('');try{const {error}=await client.auth.updateUser({password});if(error)throw error;onDone()}catch{setError('Kata sandi belum berhasil disimpan. Coba kembali.')}finally{setBusy(false)}}
 return <AuthCard><h1>Atur kata sandi baru</h1><form onSubmit={submit}><label>Kata sandi baru<input type="password" autoComplete="new-password" required minLength={12} value={password} onChange={e=>setPassword(e.target.value)}/></label><label>Konfirmasi kata sandi<input type="password" autoComplete="new-password" required minLength={12} value={confirm} onChange={e=>setConfirm(e.target.value)}/></label><button className="primary" disabled={busy}>Simpan kata sandi</button></form>{error&&<p role="alert">{error}</p>}</AuthCard>
}
function OfficeWorkspace({client,profile,release,onLogout,onChangePassword}:{client:SupabaseClient;profile:OfficeProfile;release:OfficeRelease;onLogout:()=>void;onChangePassword:()=>void}){
 const [data,setData]=useState<{categories:OfficeCategory[];types:OfficeType[];documents:OfficeDocument[]}|null>(null),[error,setError]=useState(''),[refresh,setRefresh]=useState(0),[page,setPage]=useState(()=>profile.role_id==='administrator'&&new URLSearchParams(window.location.search).get('drive')==='connected'?'drive':'dashboard'),[query,setQuery]=useState(''),[detail,setDetail]=useState<OfficeDocument|null>(null),[menu,setMenu]=useState(false),[creating,setCreating]=useState(false),[statusFilter,setStatusFilter]=useState('')
 useEffect(()=>{const controller=new AbortController();setData(null);setError('');getOfficeData(client,controller.signal).then(result=>{if(!controller.signal.aborted)setData(result)},()=>{if(!controller.signal.aborted)setError('Data belum dapat dibaca. Coba muat ulang.')});return()=>controller.abort()},[client,refresh])
 const categories=data?.categories||[],documents=data?.documents||[]
 const [noticeDraft,setNoticeDraft]=useState<NoticeDraft|null>(null)
 const staging=release.environment==='staging'
 const secretariatReady=staging||release.secretariat_modules_ready===true
 const receiptsReady=release.zakat_receipt_ready===true&&profile.role_id==='administrator'
 const operationPages:Record<string,string>={
  notifications:'Notifikasi',reports:'Laporan',audit:'Audit Log',backup:'Backup & Restore',migration:'Migrasi & UAT',history:'Arsip Historis',drive:'Google Drive',
  ...(receiptsReady?{receipts:'Bukti Setor Zakat'}:{}),
  ...(secretariatReady?{tasks:'Tugas',agenda:'Agenda',contacts:'Kontak',monitoring:'Monitoring Kontrak & Proposal'}:{}),
  ...(staging?{ocr:'OCR Dokumen',tte:'TTE DEMO',messages:'Pemberitahuan DEMO'}:{}),
 }
 const titleFor=(category:string)=>categories.find(c=>c.id===category)?.label||category
 const typeFor=(row:OfficeDocument)=>data?.types.find(t=>t.category_id===row.category_id&&t.code===row.type_code)?.label||row.type_code
 const filtered=documents.filter(row=>(page==='dashboard'||row.category_id===page)&&(!statusFilter||row.status===statusFilter)&&[row.number,row.subject,row.party,typeFor(row)].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
 const navigate=(next:string)=>{setPage(next);setMenu(false);setQuery('');setStatusFilter('');setDetail(null);setCreating(false)}
 return <div className="app office-staging"><aside className={'sidebar '+(menu?'show':'')}><div className="brand-block"><img src="/brand/ziswaf-logo.png" alt="ZISWAF CTARSA"/><div className="brand-text">ZISWAF <span>2.0</span><small>Digital Office</small></div></div><nav aria-label="Navigasi utama"><span className="nav-caption">REGISTER</span><button className={'nav-item '+(page==='dashboard'?'selected':'')} onClick={()=>navigate('dashboard')}><LayoutDashboard/> Dashboard</button>{categories.map(c=>{const Icon=icons[c.id]||FileText;return <button key={c.id} className={'nav-item '+(page===c.id?'selected':'')} onClick={()=>navigate(c.id)}><Icon/>{c.label}</button>})}<span className="nav-caption">OPERASIONAL</span>{Object.entries(operationPages).filter(([key])=>key==="messages"?["administrator","secretariat"].includes(profile.role_id):["backup","migration","drive"].includes(key)?profile.role_id==="administrator":key==="history"?["administrator","secretariat"].includes(profile.role_id):key==="audit"?["administrator","reviewer"].includes(profile.role_id):true).map(([key,label])=><button className={"nav-item "+(page===key?"selected":"")} key={key} onClick={()=>navigate(key)}><FileText/>{label}</button>)}<span className="nav-caption">ALAT DOKUMEN</span><button className="nav-item" onClick={()=>navigate("pdf")}><FileText/> Sat-set PDF</button></nav><div className="sidebar-bottom"><strong>{profile.display_name}</strong><small>{officeRoleLabels[profile.role_id]} · {release.environment==='production'?'Production':'Staging'}</small><button className="text-btn" onClick={onChangePassword}><LockKeyhole size={15}/> Atur kata sandi</button><button className="text-btn" onClick={onLogout}><LogOut size={15}/> Keluar</button></div></aside>{menu&&<button className="mobile-scrim" aria-label="Tutup menu" onClick={()=>setMenu(false)}/>}<main className="workspace"><div className="content"><div className="page-heading"><div><button className="icon-btn mobile-only" aria-label="Buka menu" onClick={()=>setMenu(true)}><Menu/></button><h1>{page==='dashboard'?'Dashboard':page==='pdf'?'Sat-set PDF':operationPages[page]||titleFor(page)}</h1><p>{officeRoleLabels[profile.role_id]} · Data sesuai hak akses</p></div><div className="stage03-actions">{page!=="pdf"&&<button className="secondary" onClick={()=>navigate("pdf")}><FileText size={16}/> Sat-set PDF</button>}{page!=="pdf"&&!operationPages[page]&&data&&release.writes_enabled&&["administrator","secretariat","staff"].includes(profile.role_id)&&<button className="primary" onClick={()=>setCreating(true)}>+ Buat dokumen</button>}<button className="secondary" onClick={()=>setRefresh(old=>old+1)}><RefreshCw size={15}/> Muat ulang</button></div></div><div className="demo-banner"><ShieldCheck size={18}/><div>{release.environment==='production'?'ZISWAF Digital Office · Production':'Staging Tahap 07 · Release'} <span>{!release.writes_enabled?'Freeze — operasional baca saja':release.environment==='production'?'Nomor resmi, arsip privat dan rekap database.':'Nomor DEMO dan data uji.'}</span></div></div>{page==="pdf"?<DocumentToolBoundary name="Sat-set PDF"><Suspense fallback={<section className="panel empty">Memuat alat PDF…</section>}><SatSetPdf/></Suspense></DocumentToolBoundary>:error?<section className="panel empty"><p role="alert">{error}</p><button className="primary" onClick={()=>setRefresh(old=>old+1)}>Coba lagi</button></section>:!data?<section className="panel empty" role="status">Memuat data…</section>:<>{page==="receipts"&&receiptsReady&&<OfficeReceipts client={client} writesEnabled={release.writes_enabled}/>}{page==="migration"&&profile.role_id==="administrator"&&<Migration client={client} categories={categories} types={data.types} documents={documents}/ >}{page==="tasks"&&secretariatReady&&<TaskWorkspace client={client} profile={profile} writesEnabled={release.writes_enabled} refresh={refresh}/>}{page==="agenda"&&secretariatReady&&<AgendaWorkspace client={client} profile={profile} writesEnabled={release.writes_enabled} refresh={refresh}/>}{page==="contacts"&&secretariatReady&&<ContactWorkspace client={client} profile={profile} writesEnabled={release.writes_enabled} refresh={refresh}/>}{page==="monitoring"&&secretariatReady&&<MonitoringWorkspace client={client} profile={profile} documents={documents} writesEnabled={release.writes_enabled} refresh={refresh} onOpen={setDetail}/>}{page==="ocr"&&release.environment==="staging"&&<DocumentToolBoundary name="OCR Dokumen"><Suspense fallback={<p role="status">Memuat OCR…</p>}><DocumentOcr/></Suspense></DocumentToolBoundary>}{page==="tte"&&release.environment==="staging"&&<TteDemo client={client} profile={profile} documents={documents} writesEnabled={release.writes_enabled} refresh={refresh} onOpen={setDetail} onNotify={draft=>{setNoticeDraft(draft);navigate("messages")}}/>}{page==="messages"&&release.environment==="staging"&&<Stage09Messages client={client} profile={profile} writesEnabled={release.writes_enabled} refresh={refresh} initial={noticeDraft}/>}{page==="drive"&&profile.role_id==="administrator"&&<DriveSettings key={refresh} client={client}/>}{page==="history"&&<HistoricalArchive client={client} profile={profile} categories={categories} release={release} refresh={refresh}/ >}{(page==="dashboard"||operationPages[page]&&!["receipts","migration","history","drive","tasks","agenda","contacts","monitoring","ocr","tte","messages"].includes(page))&&<Operations client={client} profile={profile} documents={documents} categories={categories} onOpen={setDetail} page={page} refresh={refresh}/ >}{!operationPages[page]&&<>{page==='dashboard'&&<section className="category-grid office-category-grid">{categories.map(c=><button className="category-card" key={c.id} onClick={()=>navigate(c.id)}><b>{documents.filter(row=>row.category_id===c.id).length}</b><span>{c.label}</span><small>Dokumen</small></button>)}</section>}<section className="panel register-panel"><div className="filters"><div className="filter-search"><Search size={17}/><input placeholder="Cari nomor, perihal, pihak…" value={query} onChange={e=>setQuery(e.target.value)} aria-label="Cari dokumen"/></div><select aria-label="Status dokumen" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="">Semua status</option>{Object.entries(officeStatusLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></div><div className="table-scroll"><table><thead><tr><th>Nomor dan perihal</th><th>Pengirim / penerima</th><th>Jenis</th><th>Tanggal</th><th>Status</th></tr></thead><tbody>{filtered.map(row=><tr key={row.id}><td><button className="letter-cell" onClick={()=>setDetail(row)}><span className="file-icon blue"><FileText size={17}/></span><span><strong>{row.subject}</strong><small>{row.number||'Draf'}</small></span></button></td><td data-label="Pengirim / penerima">{row.party}</td><td data-label="Jenis">{typeFor(row)}</td><td data-label="Tanggal">{row.document_date}</td><td data-label="Status">{officeStatusLabels[row.status]||row.status}</td></tr>)}</tbody></table>{!filtered.length&&<div className="empty"><FileText size={30}/><p>Belum ada dokumen yang dapat diakses.</p></div>}</div></section></>}</>}</div></main>{(detail||creating)&&data&&<CorrespondenceDialog key={detail?.id||"new"} client={client} profile={profile} writesEnabled={release.writes_enabled} production={release.environment==='production'} row={detail} category={page==="dashboard"?(categories[0]?.id||"outgoing"):page} categories={categories} types={data.types} onClose={()=>{setDetail(null);setCreating(false);setRefresh(n=>n+1)}} onChanged={()=>{}}/>}</div>
}
export function Stage02App(){
 const client=officeClient
 useEffect(()=>{document.title='ZISWAF Digital Office 2.0 — '+(officeEnvironment==='production'?'Production':'Staging Tahap 07')},[])
 const [session,setSession]=useState<Session|null>(null),[ready,setReady]=useState(false),[profile,setProfile]=useState<OfficeProfile|null>(null),[profileReady,setProfileReady]=useState(false),[error,setError]=useState(''),[recovery,setRecovery]=useState(setupFromInvite);const setupPending=useRef(setupFromInvite)
 useEffect(()=>{if(!client)return;let active=true;const {data:{subscription}}=client.auth.onAuthStateChange((event,next)=>{if(!active)return;setSession(next);setReady(true);if(event==='PASSWORD_RECOVERY'||next&&setupPending.current){setupPending.current=false;setRecovery(true)}if(!next){setProfile(null);setProfileReady(false);if(!setupPending.current)setRecovery(false)}});return()=>{active=false;subscription.unsubscribe()}},[client])
 useEffect(()=>{if(!client||!session?.user.id||recovery)return;let active=true;setProfile(null);setProfileReady(false);setError('');const controller=new AbortController();void (async()=>{const {data:userData,error:userError}=await client.auth.getUser();if(!active)return;if(userError||!userData.user){setError('Sesi tidak dapat diverifikasi. Masuk kembali.');setProfileReady(true);return}const {data,error}=await client.from('profiles').select('id,display_name,role_id,division_id,active').eq('id',userData.user.id).abortSignal(controller.signal).maybeSingle();if(!active)return;if(error)setError('Profil tidak dapat diverifikasi.');setProfile(data?.active?data as OfficeProfile:null);setProfileReady(true)})();return()=>{active=false;controller.abort()}},[client,session?.user.id,recovery])
 useEffect(()=>{
  if(!client||profile?.role_id!=='administrator')return
  const year=new Intl.DateTimeFormat('en',{timeZone:'Asia/Jakarta',year:'numeric'}).format(new Date())
  const key='ziswaf-drive-year:'+profile.id+':'+year
  if(localStorage.getItem(key))return
  void driveRequest<DriveStatus>(client,{action:'status'}).then(async status=>{
   if(status.configured&&status.connected){await driveRequest(client,{action:'ensure'});localStorage.setItem(key,'ready')}
  }).catch(()=>{})
 },[client,profile?.id,profile?.role_id])
 const [release,setRelease]=useState<OfficeRelease|null>(null),[releaseError,setReleaseError]=useState('')
 useEffect(()=>{setRelease(null);setReleaseError('');if(!client||!profile)return;let active=true;void client.rpc('office_release_status').then(r=>{if(!active)return;if(r.error||!r.data||r.data.environment!==officeEnvironment){setReleaseError('Konfigurasi lingkungan database belum cocok. Hubungi administrator.');return}setRelease(r.data as OfficeRelease)});return()=>{active=false}},[client,profile?.id])
 const logout=()=>{if(client)void client.auth.signOut().then(({error})=>{if(error)setError('Keluar gagal. Coba kembali.')})}
 if(!client)return <AuthCard><h1>Staging belum terkonfigurasi</h1><p>URL proyek dan publishable key Supabase diperlukan. Hubungi administrator.</p></AuthCard>
 if(!ready)return <AuthCard><p role="status">Memeriksa sesi…</p></AuthCard>
 if(recovery&&session)return <RecoverPassword client={client} onDone={()=>setRecovery(false)}/>
 if(!session)return <Login client={client}/>
 if(!profileReady)return <AuthCard><p role="status">Memverifikasi hak akses…</p><button className="text-btn" onClick={logout}>Keluar</button></AuthCard>
 if(!profile||profile.id!==session.user.id||error)return <AuthCard><h1>Akses belum tersedia</h1><p role="alert">{error||'Akun belum memiliki profil aktif. Hubungi administrator ZISWAF.'}</p><button className="secondary" onClick={logout}>Keluar</button></AuthCard>
 if(releaseError)return <AuthCard><p role="alert">{releaseError}</p><button className="secondary" onClick={logout}>Keluar</button></AuthCard>
 if(!release)return <AuthCard><p role="status">Memverifikasi lingkungan…</p></AuthCard>
 return <OfficeWorkspace key={profile.id} release={release} client={client} profile={profile} onLogout={logout} onChangePassword={()=>setRecovery(true)}/>
}
