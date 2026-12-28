import {Component,lazy,Suspense,useEffect,useState,useRef,type FormEvent,type ReactNode} from 'react'
import type {Session,SupabaseClient} from '@supabase/supabase-js'
import {Bell,CalendarDays,ChartNoAxesCombined,ChevronDown,ClipboardList,Clock3,Database,FilePenLine,FileSignature,FileText,Files,Folder,FolderArchive,LayoutDashboard,LayoutGrid,ListChecks,LockKeyhole,LogIn,LogOut,Mail,Moon,NotebookPen,PanelLeftClose,PanelLeftOpen,PanelRightClose,PanelRightOpen,Plus,RefreshCw,ScanText,Search,Settings,ShieldCheck,Sun,UsersRound,X} from 'lucide-react'
import {officeClient,officeEnvironment,getOfficeData,canReadRegisterHistory,type OfficeRelease,officeRoleLabels,officeStatusLabels,type OfficeProfile,type OfficeDocument,type OfficeType} from '../lib/officeBackend'

import {Operations,MigrationSummary} from './Operations'
import {OfficeHome,OfficeQueue,DocumentBadge,registerIcons,useOfficeAssignments} from './OfficeHome'
import {LetterTemplatePicker} from '../features/LetterComposer'
import {Migration} from './Migration'
import {HistoricalArchiveImport,RegisterHistory} from './HistoricalArchive'
import {OfficeReceipts} from './OfficeReceipts'
import {ReceiptPage} from '../features/ReceiptPage'
import {letterTemplates} from '../features/letterTemplates'
import {OfficeDispositionPage} from './OfficeDispositionPage'
import {DriveSettings} from './DriveSettings'
import {TaskWorkspace} from './TaskWorkspace'
import {AgendaWorkspace} from './AgendaWorkspace'
import {ContactWorkspace} from './ContactWorkspace'
import {MonitoringWorkspace} from './MonitoringWorkspace'
import {TteDemo} from './TteDemo'
import {Stage09Messages,type NoticeDraft} from './Stage09Messages'
import {CorrespondenceDialog,type OfficeTemplate} from './CorrespondenceDialog'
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

function AuthCard({children}:{children:React.ReactNode}){return <main className="app office-auth"><section className="panel office-auth-card"><img src="/brand/ziswaf-logo.png" alt="ZISWAF CTARSA"/><div className="office-auth-title"><LockKeyhole size={18}/><span>ZISWAF Digital Office 2.0</span></div>{children}</section></main>}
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
function isRetiredDemoDraft(document:OfficeDocument){
 return document.status==='archived'&&document.number===null&&document.archived_previous_status==='draft'&&
  document.subject==='DEMO UAT Tahap 07 - Lampiran 50 MB'&&document.party==='Pihak Fiktif DEMO'
}

function OfficeWorkspace({client,profile,release,onLogout,onChangePassword}:{client:SupabaseClient;profile:OfficeProfile;release:OfficeRelease;onLogout:()=>void;onChangePassword:()=>void}){
 const [data,setData]=useState<Awaited<ReturnType<typeof getOfficeData>>|null>(null)
 const [error,setError]=useState('')
 const [refresh,setRefresh]=useState(0)
 const [page,setPage]=useState(()=>profile.role_id==='administrator'&&new URLSearchParams(window.location.search).get('drive')==='connected'?'drive':'dashboard')
 const [query,setQuery]=useState('')
 const [globalQuery,setGlobalQuery]=useState('')
 const [detail,setDetail]=useState<OfficeDocument|null>(null)
 const [creation,setCreation]=useState<{category:string;template?:OfficeTemplate}|null>(null)
 const [statusFilter,setStatusFilter]=useState('')
 const [viewHistory,setViewHistory]=useState(false)
 const [noticeDraft,setNoticeDraft]=useState<NoticeDraft|null>(null)
 const [menu,setMenu]=useState(false)
 const [leftHidden,setLeftHidden]=useState(false)
 const [rightHidden,setRightHidden]=useState(false)
 const [drawerOpen,setDrawerOpen]=useState(false)
 const [popover,setPopover]=useState<'new'|'profile'|null>(null)
 const [dark,setDark]=useState(false)

 useEffect(()=>{
  const controller=new AbortController()
  setError('')
  void getOfficeData(client,controller.signal).then(result=>{
   if(!controller.signal.aborted)setData(result)
  },()=>{if(!controller.signal.aborted)setError('Data belum dapat dibaca. Coba muat ulang.')})
  return()=>controller.abort()
 },[client,refresh])
 useEffect(()=>{
  const close=(event:KeyboardEvent)=>{if(event.key==='Escape'){setPopover(null);setMenu(false);setDrawerOpen(false)}}
  window.addEventListener('keydown',close)
  return()=>window.removeEventListener('keydown',close)
 },[])

 const categories=data?.categories||[]
 const documents=(data?.documents||[]).filter(row=>release.environment!=='production'||!isRetiredDemoDraft(row))
 const isHome=page==='dashboard'
 const staging=release.environment==='staging'
 const admin=profile.role_id==='administrator'
 const canWrite=release.writes_enabled&&['administrator','secretariat','staff'].includes(profile.role_id)
 const canReadHistory=['administrator','secretariat'].includes(profile.role_id)
 const secretariatReady=staging||release.secretariat_modules_ready===true
 const receiptsReady=release.zakat_receipt_ready===true&&admin
 const canOpenReceipt=receiptsReady||['administrator','secretariat'].includes(profile.role_id)
 const pending=documents.filter(document=>document.status==='pending')
 const assigned=useOfficeAssignments(client,profile.id,refresh,isHome||page==='inbox'||page==='disposition',page==='disposition')
 const registry=categories.find(category=>category.id===page)
 const hasHistory=Boolean(registry&&canReadRegisterHistory(profile.role_id,page))||(page==='search'&&canReadHistory)
 const historyVisible=hasHistory&&viewHistory
 const recordPage=Boolean(registry)||page==='search'||page==='archive'
 const role=officeRoleLabels[profile.role_id]
 const initials=profile.display_name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase()||'ZS'
 const categoryLabels=Object.fromEntries(categories.map(category=>[category.id,category.label]))
 const titleFor=(category:string)=>categoryLabels[category]||category
 const typeFor=(row:OfficeDocument)=>data?.types.find(t=>t.category_id===row.category_id&&t.code===row.type_code)?.label||row.type_code
 const filtered=documents.filter(row=>
  (registry?row.category_id===page:page==='archive'?row.status==='archived':true)&&
  (page==='archive'||(statusFilter?row.status===statusFilter:row.status!=='archived'))&&
  [row.number,row.subject,row.party,typeFor(row)].join(' ').toLowerCase().includes(query.trim().toLowerCase())
 )

 const navigate=(next:string,showHistory=false)=>{
  setPage(next);setViewHistory(showHistory);setQuery('');setStatusFilter('');setMenu(false);setDrawerOpen(false)
  setPopover(null);setDetail(null);setCreation(null)
 }
 const openDocument=(row:OfficeDocument)=>{setDrawerOpen(false);setDetail(row)}
 const openCreate=(category:string,template?:OfficeTemplate)=>{setPopover(null);setCreation({category,template})}
 const reload=()=>setRefresh(value=>value+1)
 const togglePanel=()=>{
  setPopover(null)
  if(window.matchMedia('(max-width: 1060px)').matches)setDrawerOpen(open=>!open)
  else setRightHidden(hidden=>!hidden)
 }

 const navGroups=[
  {label:'Utama',items:[
   {id:'dashboard',label:'Dashboard',icon:LayoutDashboard},
   {id:'inbox',label:'Kotak Masuk',icon:Mail},
   ...categories.map(category=>({id:category.id,label:category.label,icon:registerIcons[category.id as keyof typeof registerIcons]||FileText})),
  ]},
  {label:'Sekretariat',items:[
   {id:'disposition',label:'Disposisi Surat',icon:ClipboardList},
   ...(secretariatReady?[
    {id:'agenda',label:'Agenda & Kalender',icon:CalendarDays},{id:'tasks',label:'Tugas Sekretariat',icon:ListChecks},
    {id:'meetings',label:'Rapat & Notulen',icon:NotebookPen},{id:'contacts',label:'Kontak',icon:UsersRound},
   ]:[]),
   {id:'templates',label:'Template Surat',icon:FilePenLine},
   ...(canOpenReceipt?[{id:'receipts',label:'Bukti Setor Zakat',icon:FileText}]:[]),
   {id:'archive',label:'Arsip Digital',icon:FolderArchive},
  ]},
  {label:'Manajemen',items:[
   {id:'reports',label:'Laporan',icon:ChartNoAxesCombined},
   ...(secretariatReady?[{id:'monitoring',label:'Monitoring Kontrak & Proposal',icon:Clock3}]:[]),
   ...(admin||profile.role_id==='reviewer'?[{id:'audit',label:'Audit Log',icon:ShieldCheck}]:[]),
   ...(admin?[
    {id:'drive',label:'Google Drive',icon:Folder},{id:'migration',label:'Migrasi & UAT',icon:Database},
    {id:'backup',label:'Backup & Restore',icon:Database},
   ]:[]),
   {id:'settings',label:'Pengaturan',icon:Settings},
  ]},
  {label:'Alat dokumen',items:[
   {id:'pdf',label:'Sat-set PDF',icon:Files},
   ...(staging?[
    {id:'ocr',label:'OCR Dokumen',icon:ScanText},{id:'tte',label:'TTE DEMO',icon:FileSignature},
    ...((admin||profile.role_id==='secretariat')?[{id:'messages',label:'Pemberitahuan DEMO',icon:Bell}]:[]),
   ]:[]),
  ]},
 ]
 const pageTitle=page==='search'?'Hasil pencarian':navGroups.flatMap(group=>group.items).find(item=>item.id===page)?.label||titleFor(page)

 return <div className={['app','office-staging',leftHidden?'left-hidden':'',rightHidden?'right-hidden':'',drawerOpen?'drawer-open':'',dark?'dark':''].join(' ')}>
  <aside id="navigation" className="sidebar">
   <div className="brand-block"><img src="/brand/ziswaf-logo.png" alt="ZISWAF CTARSA"/>
    <div className="brand-text">Digital Office <span>2.0</span><small>Sekretariat ZISWAF</small></div>
   </div>
   <nav aria-label="Navigasi utama">{navGroups.map(group=><div key={group.label}><span className="nav-caption">{group.label}</span>
    {group.items.map(({id,label,icon:Icon})=><button key={id} className={'nav-item '+(page===id?'selected':'')} onClick={()=>navigate(id)}>
     <Icon/>{label}{id==='inbox'&&pending.length+assigned.items.length>0&&<span className="nav-counter">{pending.length+assigned.items.length}</span>}
    </button>)}
   </div>)}</nav>
   <div className="sidebar-bottom"><div className="demo-chip"><span/>ZISWAF Digital Office</div>
    <small>{release.writes_enabled?role:'Mode baca saja'}</small>
   </div>
  </aside>
  <div className="workspace"><main className={'content '+(isHome?'home':'')}>
   <div className="inline-tools">
    <button className="icon-btn panel-toggle left-toggle" aria-controls="navigation" aria-expanded={!leftHidden} aria-label={leftHidden?'Tampilkan menu kiri':'Sembunyikan menu kiri'} onClick={()=>setLeftHidden(!leftHidden)}>
     {leftHidden?<PanelLeftOpen size={19}/>:<PanelLeftClose size={19}/>}
    </button>
    <form className="global-search" onSubmit={event=>{event.preventDefault();navigate('search');setQuery(globalQuery)}}>
     <Search size={17}/><input aria-label="Cari semua surat" enterKeyHint="search" placeholder="Cari surat…" value={globalQuery} onChange={event=>setGlobalQuery(event.target.value)}/>
     <button type="submit" className="search-enter" aria-label="Cari">↵</button>
    </form>
    {(canWrite||canOpenReceipt)&&<div className="new-button-wrap">
     <button className="primary new-button" aria-label="Buat Baru" aria-expanded={popover==='new'} onClick={()=>setPopover(popover==='new'?null:'new')}><Plus size={17}/> Buat Baru <ChevronDown size={14}/></button>
     {popover==='new'&&<div className="new-pop">
      <button className="new-letter-menu" onClick={()=>navigate('templates')}><FilePenLine size={17}/> Template Surat</button>
      {canOpenReceipt&&<button className="new-letter-menu" onClick={()=>navigate('receipts')}><FileText size={17}/> Bukti Setor Zakat</button>}
      {canWrite&&<><strong>Catat dokumen</strong>{categories.map(category=><button key={category.id} onClick={()=>openCreate(category.id)}>{category.label}</button>)}</>}
     </div>}
    </div>}
    {isHome&&<button className="icon-btn panel-toggle right-toggle" aria-controls="activity" aria-label="Tampilkan atau sembunyikan panel aktivitas" onClick={togglePanel}>
     {rightHidden?<PanelRightOpen size={19}/>:<PanelRightClose size={19}/>}
    </button>}
   </div>
   <div className="account-tools">
    <button className="icon-btn icon-notif" aria-label="Notifikasi" onClick={()=>navigate('inbox')}><Bell size={20}/>{pending.length+assigned.items.length>0&&<i/>}</button>
    <button className="profile-button" aria-label="Profil pengguna" aria-expanded={popover==='profile'} onClick={()=>setPopover(popover==='profile'?null:'profile')}>
     <span className="avatar">{initials}</span><span className="profile-name"><b>{profile.display_name}</b><small>{role}</small></span><ChevronDown size={15}/>
    </button>
    {popover==='profile'&&<div className="popover profile-pop">
     <strong>{profile.display_name}</strong><small>{role}</small>
     <button onClick={()=>{setDark(!dark);setPopover(null)}}>{dark?<Sun size={16}/>:<Moon size={16}/>} {dark?'Mode terang':'Mode gelap'}</button>
     <button onClick={()=>navigate('settings')}><Settings size={16}/> Pengaturan</button>
     <button onClick={onLogout}><LogOut size={16}/> Keluar</button>
    </div>}
   </div>
   {!isHome&&<div className="page-heading"><div><h1>{pageTitle}</h1></div><div className="stage03-actions">
    {registry&&canWrite&&<button className="primary" onClick={()=>openCreate(registry.id)}><Plus size={16}/> Catat dokumen</button>}
    <button className="secondary refresh-btn" onClick={reload}><RefreshCw key={refresh} size={15} className={refresh?'spin-once':''}/> Muat ulang</button>
   </div></div>}
   {!isHome&&!release.writes_enabled&&<div className="demo-banner"><ShieldCheck size={18}/>
    <div>Mode baca saja <span>Perubahan data sedang dinonaktifkan sementara.</span></div>
   </div>}
   {page==='pdf'?<DocumentToolBoundary name="Sat-set PDF"><Suspense fallback={<section className="panel empty">Memuat alat PDF…</section>}><SatSetPdf/></Suspense></DocumentToolBoundary>
   :error?<section className="panel empty"><p role="alert">{error}</p><button className="primary" onClick={reload}>Coba lagi</button></section>
   :!data?<section className="panel empty" role="status">Memuat data…</section>
   :<>
    {isHome&&<OfficeHome client={client} profile={profile} documents={documents} categories={categories} pending={pending} assignments={assigned.items}
     staging={staging} calendarReady={secretariatReady} writesEnabled={release.writes_enabled} refresh={refresh} onNavigate={navigate} onOpen={openDocument} drawerOpen={drawerOpen} onClosePanel={()=>setDrawerOpen(false)}/>}
    {page==='inbox'&&<OfficeQueue pending={pending} assignments={assigned.items} documents={documents} categories={categories}
     onOpen={openDocument} error={assigned.error} onlyDispositions={false}/>}
    {page==='inbox'&&<section className="panel ops-panel"><h2>Surat Masuk</h2><div className="stage03-actions"><button className="secondary" onClick={()=>navigate('incoming')}>Buka register Surat Masuk</button></div></section>}
    {page==='disposition'&&<OfficeDispositionPage client={client} profile={profile} documents={documents} categories={categories}
     writesEnabled={release.writes_enabled} refresh={refresh} onOpen={openDocument} onChanged={reload} onCreateIncoming={()=>openCreate('incoming')}/>}
    {page==='templates'&&<OfficeTemplatePicker client={client} types={data.types} onSelect={template=>openCreate(template.category_id,template)}/>}
    {page==='receipts'&&canOpenReceipt&&(receiptsReady?<OfficeReceipts client={client} writesEnabled={release.writes_enabled}/>:<ReceiptPage/>)}
    {page==='migration'&&admin&&<><Migration client={client} categories={categories} types={data.types} documents={documents}/><HistoricalArchiveImport client={client} release={release}/></>}
    {page==='tasks'&&secretariatReady&&<TaskWorkspace client={client} profile={profile} writesEnabled={release.writes_enabled} refresh={refresh}/>}
    {(page==='agenda'||page==='meetings')&&secretariatReady&&<AgendaWorkspace key={page} client={client} profile={profile} writesEnabled={release.writes_enabled} refresh={refresh}/>}
    {page==='contacts'&&secretariatReady&&<ContactWorkspace client={client} profile={profile} writesEnabled={release.writes_enabled} refresh={refresh}/>}
    {page==='monitoring'&&secretariatReady&&<MonitoringWorkspace client={client} profile={profile} documents={documents} writesEnabled={release.writes_enabled} refresh={refresh} onOpen={openDocument}/>}
    {page==='ocr'&&staging&&<DocumentToolBoundary name="OCR Dokumen"><Suspense fallback={<p role="status">Memuat OCR…</p>}><DocumentOcr/></Suspense></DocumentToolBoundary>}
    {page==='tte'&&staging&&<TteDemo client={client} profile={profile} documents={documents} writesEnabled={release.writes_enabled} refresh={refresh} onOpen={openDocument} onNotify={draft=>{setNoticeDraft(draft);navigate('messages')}}/>}
    {page==='messages'&&staging&&<Stage09Messages client={client} profile={profile} writesEnabled={release.writes_enabled} refresh={refresh} initial={noticeDraft}/>}
    {page==='drive'&&admin&&<DriveSettings key={refresh} client={client}/>}
    {['reports','audit','backup'].includes(page)&&<Operations client={client} profile={profile} documents={documents} categories={categories} onOpen={openDocument} onOpenHistory={id=>navigate(id,true)} page={page} refresh={refresh}/>}
    {page==='settings'&&<section className="panel ops-panel"><h2>Profil &amp; tampilan</h2><p>{profile.display_name} · {role}</p>
     <div className="stage03-actions">
      <button className="secondary" onClick={()=>setDark(!dark)}>{dark?<Sun size={16}/>:<Moon size={16}/>} {dark?'Mode terang':'Mode gelap'}</button>
      <button className="secondary" onClick={onChangePassword}><LockKeyhole size={16}/> Atur kata sandi</button>
      <button className="secondary" onClick={onLogout}><LogOut size={16}/> Keluar</button>
     </div>
    </section>}
    {page==='archive'&&canReadHistory&&<MigrationSummary client={client} refresh={refresh} categories={categories.filter(category=>canReadRegisterHistory(profile.role_id,category.id))} onOpen={id=>navigate(id,true)}/>}
    {recordPage&&<>
     <section className="panel register-panel">
      {hasHistory&&<div className="filters" role="group" aria-label="Tampilan register"><button type="button" className={historyVisible?'secondary':'primary'} aria-pressed={!historyVisible} onClick={()=>setViewHistory(false)}>Dokumen</button>
       <button type="button" className={historyVisible?'primary':'secondary'} aria-pressed={historyVisible} onClick={()=>setViewHistory(true)}>Riwayat</button>
      </div>}
      <div className="filters"><div className="filter-search"><Search size={17}/><input placeholder={historyVisible?'Cari nomor, perihal, pihak atau file…':'Cari nomor, perihal, pihak…'} value={query} onChange={event=>setQuery(event.target.value)} aria-label={historyVisible?'Cari riwayat':'Cari dokumen'}/></div>
       {!historyVisible&&page!=='archive'&&<select aria-label="Status dokumen" value={statusFilter} onChange={event=>setStatusFilter(event.target.value)}>
        <option value="">Semua dokumen</option>{hasHistory&&<option value="history">Riwayat migrasi</option>}{Object.entries(officeStatusLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}
       </select>}
      </div>
      {!historyVisible&&(hasHistory?<RegisterHistory key={page} client={client} categoryId={registry?.id} registerLabel={registry?.label||'persuratan'} categoryLabels={categoryLabels} query={query} refresh={refresh} current={{documents:filtered,status:statusFilter,typeFor,open:openDocument}}/>:<div className="table-scroll">
       <table><thead><tr><th>Nomor dan perihal</th><th>Pengirim / penerima</th><th>Jenis</th><th>Tanggal</th><th>Status</th></tr></thead>
        <tbody>{filtered.map(row=><tr key={row.id}><td><button className="letter-cell" onClick={()=>openDocument(row)}>
         <span className="file-icon blue"><FileText size={17}/></span><span><strong>{row.subject}</strong><small>{row.number||'Draf'}</small></span>
        </button></td><td data-label="Pengirim / penerima">{row.party}</td><td data-label="Jenis">{typeFor(row)}</td>
        <td data-label="Tanggal">{row.document_date}</td><td data-label="Status"><DocumentBadge status={row.status}/></td></tr>)}</tbody>
       </table>
       {!filtered.length&&<div className="empty"><FileText size={30}/><p>{page==='archive'?'Belum ada dokumen operasional yang diarsipkan.':'Tidak ada dokumen yang cocok.'}</p></div>}
      </div>)}
     </section>
     {historyVisible&&<RegisterHistory key={page} client={client} categoryId={registry?.id} registerLabel={registry?.label||'persuratan'} categoryLabels={categoryLabels} query={query} refresh={refresh}/>}
    </>}
   </>}
  </main></div>
  {menu&&<>
   <button className="mobile-sheet-scrim" aria-label="Tutup menu" onClick={()=>setMenu(false)}/>
   <section className="mobile-menu-sheet" role="dialog" aria-modal="true" aria-label="Semua menu">
    <div className="mobile-sheet-handle" aria-hidden="true"/>
    <header className="mobile-sheet-head">
     <div><strong>Semua Menu</strong><small>{profile.display_name} · {role}</small></div>
     <button type="button" className="icon-btn" aria-label="Tutup menu" onClick={()=>setMenu(false)}><X size={19}/></button>
    </header>
    <div className="mobile-sheet-body">
     {navGroups.map(group=><div key={group.label} className="mobile-sheet-group">
      <span className="nav-caption">{group.label}</span>
      <div className="mobile-sheet-grid">
       {group.items.map(({id,label,icon:Icon})=><button type="button" key={id} className={'mobile-sheet-item '+(page===id?'selected':'')} onClick={()=>navigate(id)}>
        <Icon size={18}/><span>{label}</span>
        {id==='inbox'&&pending.length+assigned.items.length>0&&<em className="mobile-badge">{pending.length+assigned.items.length}</em>}
       </button>)}
      </div>
     </div>)}
    </div>
   </section>
  </>}
  <nav className="mobile-bottom-nav" aria-label="Navigasi bawah">
   <button type="button" className={'bottom-nav-item '+(page==='dashboard'&&!menu?'active':'')} onClick={()=>navigate('dashboard')}>
    <LayoutDashboard size={20}/><span>Beranda</span>
   </button>
   <button type="button" className={'bottom-nav-item '+(page==='inbox'&&!menu?'active':'')} onClick={()=>navigate('inbox')}>
    <span className="bottom-nav-icon"><Mail size={20}/>{pending.length+assigned.items.length>0&&<em className="bottom-nav-badge">{pending.length+assigned.items.length>99?'99+':pending.length+assigned.items.length}</em>}</span>
    <span>Kotak Masuk</span>
   </button>
   <button type="button" className={'bottom-nav-item '+(page==='disposition'&&!menu?'active':'')} onClick={()=>navigate('disposition')}>
    <ClipboardList size={20}/><span>Disposisi</span>
   </button>
   <button type="button" className={'bottom-nav-item '+(page==='templates'&&!menu?'active':'')} onClick={()=>navigate('templates')}>
    <FilePenLine size={20}/><span>Template</span>
   </button>
   <button type="button" className={'bottom-nav-item '+(menu||!['dashboard','inbox','disposition','templates'].includes(page)?'active':'')} aria-expanded={menu} onClick={()=>{setPopover(null);setMenu(open=>!open)}}>
    <LayoutGrid size={20}/><span>Menu</span>
   </button>
  </nav>
  {(detail||creation)&&data&&<CorrespondenceDialog key={detail?.id||creation?.template?.id||creation?.category}
   client={client} profile={profile} writesEnabled={release.writes_enabled} production={!staging} row={detail}
   category={creation?.category||detail?.category_id||'incoming'} initialTemplate={creation?.template} categories={categories} types={data.types}
   onClose={()=>{setDetail(null);setCreation(null)}} onChanged={reload}/>}
 </div>
}

function OfficeTemplatePicker({client,types,onSelect}:{client:SupabaseClient;types:OfficeType[];onSelect:(template:OfficeTemplate)=>void}){
 const [available,setAvailable]=useState<OfficeTemplate[]|null>(null)
 useEffect(()=>{
  const controller=new AbortController()
  void client.from('document_templates').select('id,category_id,type_code,title').eq('active',true).abortSignal(controller.signal).then(result=>{
   if(controller.signal.aborted)return
   setAvailable(result.error?[]:(result.data||[]))
  })
  return()=>controller.abort()
 },[client])
 if(available===null)return <p role="status">Memuat jenis surat…</p>
 const byId=new Map<string,OfficeTemplate>(available.map(template=>[template.id,template]))
 for(const item of letterTemplates){
  if(byId.has(item.id))continue
  const matchedType=types.find(t=>t.active&&t.category_id===item.category&&(t.label.toLowerCase()===item.type.toLowerCase()||t.code.toLowerCase()===item.type.toLowerCase()))
   ||types.find(t=>t.active&&t.category_id===item.category)
  if(matchedType)byId.set(item.id,{id:item.id,category_id:item.category,type_code:matchedType.code,title:item.title})
 }
 return <LetterTemplatePicker availableIds={new Set(byId.keys())} onSelect={id=>{const template=byId.get(id);if(template)onSelect(template)}}/>
}

export function Stage02App(){
 const client=officeClient
 useEffect(()=>{document.title='ZISWAF Digital Office 2.0'},[])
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
