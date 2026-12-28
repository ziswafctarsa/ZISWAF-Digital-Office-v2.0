import {useEffect,useState} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import {AlertCircle,ArrowRight,CalendarDays,Check,ChevronRight,ClipboardList,Clock3,FileSignature,FileText,FolderHeart,Inbox,ListChecks,Send,ShieldCheck,X} from 'lucide-react'
import {officeRoleLabels,officeStatusLabels,canReadRegisterHistory,type OfficeCategory,type OfficeDocument,type OfficeProfile} from '../lib/officeBackend'
import {dateLabel,offsetDay,weekStart,wibDay,wibInput,wibTimestamp} from '../domain/officeCalendar'
import {MiniCalendar} from '../features/WorkspaceWidgets'
import {MigrationSummary} from './Operations'
import {AnimatedNumber} from '../components/AnimatedNumber'

export const registerIcons={incoming:Inbox,outgoing:Send,director:ShieldCheck,contract:FileSignature,proposal:FolderHeart}
const colors:Record<string,string>={incoming:'blue',outgoing:'teal',director:'indigo',contract:'amber',proposal:'green'}
type OpenDocument=(document:OfficeDocument)=>void
type Navigate=(page:string,history?:boolean)=>void
type Assignment={id:string;document_id:string;instructions:string}
type Event={id:string;title:string;location:string;starts_at:string;ends_at:string}
type Task={id:string;title:string;due_on:string|null;status:string;created_by:string;revision:number}

export function useOfficeAssignments(client:SupabaseClient,profileId:string,refresh:number,enabled:boolean,includeSent=false){
 const [result,setResult]=useState<{items:Assignment[];error:string}>({items:[],error:''})
 useEffect(()=>{
  if(!enabled)return
  const controller=new AbortController()
  const request=client.from('dispositions').select('id,document_id,instructions').eq('state','open').order('created_at',{ascending:false}).abortSignal(controller.signal)
  if(includeSent)request.or('sender_id.eq.'+profileId+',recipient_id.eq.'+profileId)
  else request.eq('recipient_id',profileId)
  void request.then(({data,error})=>{
    if(!controller.signal.aborted)setResult({items:data||[],error:error?'Disposisi belum dapat dimuat.':''})
   })
  return()=>controller.abort()
 },[client,profileId,refresh,enabled,includeSent])
 return result
}

export function DocumentBadge({status}:{status:string}){
 return <span className={'badge '+status}><i/>{officeStatusLabels[status]||status}</span>
}

function PriorityRow({document,category,context,onOpen}:{document:OfficeDocument;category:string;context?:string;onOpen:OpenDocument}){
 return <button className="priority-row" onClick={()=>onOpen(document)}>
  <span className={'file-icon '+(colors[document.category_id]||'blue')}><FileText size={19}/></span>
  <div><b>{document.subject}</b><small>{context||[category,document.party].filter(Boolean).join(' · ')}</small></div>
  <DocumentBadge status={document.status}/><ChevronRight size={16}/>
 </button>
}

export function OfficeQueue({pending,assignments,documents,categories,onOpen,error,onlyDispositions=false}:{
 pending:OfficeDocument[];assignments:Assignment[];documents:OfficeDocument[];categories:OfficeCategory[];onOpen:OpenDocument;error:string;onlyDispositions?:boolean
}){
 const category=(id:string)=>categories.find(item=>item.id===id)?.label||id
 const assigned=assignments.flatMap(item=>{
  const document=documents.find(row=>row.id===item.document_id)
  return document?[{...item,document}]:[]
 })
 return <>
  {!onlyDispositions&&<section className="panel priority-panel"><div className="panel-head"><h2>Menunggu persetujuan</h2></div>
   {pending.map(document=><PriorityRow key={document.id} document={document} category={category(document.category_id)} onOpen={onOpen}/>)}
   {!pending.length&&<p className="muted-small">Tidak ada surat menunggu persetujuan.</p>}
  </section>}
  <section className="panel priority-panel"><div className="panel-head"><h2>{onlyDispositions?'Disposisi dikirim dan diterima':'Disposisi untuk saya'}</h2></div>
   {error&&<p role="alert" className="muted-small">{error}</p>}
   {assigned.map(({id,document,instructions})=><PriorityRow key={id} document={document} category={category(document.category_id)} context={instructions} onOpen={onOpen}/>)}
   {!error&&!assigned.length&&<p className="muted-small">Belum ada disposisi terbuka.</p>}
  </section>
 </>
}

export function OfficeHome({client,profile,documents,categories,pending,assignments,calendarReady,writesEnabled,refresh,onNavigate,onOpen,onClosePanel,drawerOpen}:{
 client:SupabaseClient;profile:OfficeProfile;documents:OfficeDocument[];categories:OfficeCategory[];pending:OfficeDocument[];assignments:Assignment[]
 calendarReady:boolean;writesEnabled:boolean;refresh:number;onNavigate:Navigate;onOpen:OpenDocument;onClosePanel:()=>void;drawerOpen:boolean;staging?:boolean
}){
 const [historyCounts,setHistoryCounts]=useState<Record<string,number|null>>({})
 useEffect(()=>{
  const controller=new AbortController()
  const visible=categories.filter(item=>canReadRegisterHistory(profile.role_id,item.id))
  setHistoryCounts({})
  void Promise.all(visible.map(async item=>{
   const {count,error}=await client.from('historical_archive').select('id',{head:true,count:'exact'})
    .eq('category_id',item.id).abortSignal(controller.signal)
   return [item.id,error?null:count] as const
  })).then(counts=>{
   if(!controller.signal.aborted)setHistoryCounts(Object.fromEntries(counts))
  })
  return()=>controller.abort()
 },[client,categories,profile.role_id,refresh])
 const active=documents.filter(document=>document.status!=='archived')
 const recent=[...active].sort((a,b)=>b.document_date.localeCompare(a.document_date)).slice(0,5)
 const category=(id:string)=>categories.find(item=>item.id===id)?.label||id
 const accessible=categories.filter(item=>canReadRegisterHistory(profile.role_id,item.id))
 const attention=[...pending,...active.filter(document=>!pending.includes(document)&&assignments.some(item=>item.document_id===document.id))].slice(0,3)
 return <div className="dashboard-layout">
  <div className="dashboard-main">
   <h1 className="sr-only">Dashboard</h1>
   {!writesEnabled&&<div className="demo-banner"><ShieldCheck size={18}/><div>Mode baca saja <span>Perubahan data sedang dinonaktifkan sementara.</span></div></div>}
   <section className="welcome-banner">
    <div className="welcome-copy"><h2>Selamat datang, {officeRoleLabels[profile.role_id]}!</h2>
     <p>{pending.length?('Ada '+pending.length+' surat yang menunggu persetujuan.'):'Belum ada surat yang menunggu persetujuan.'}</p>
     <button onClick={()=>onNavigate('disposition')}>Lihat disposisi <ArrowRight size={15}/></button>
    </div>
    <img src="/brand/office-hero.webp" alt="" className="welcome-art"/>
   </section>
   <section className="document-categories">
    <div className="section-heading"><h2>Register persuratan</h2><button className="text-btn" onClick={()=>onNavigate('search')}>Lihat semua <ChevronRight size={15}/></button></div>
    <div className="category-grid">{categories.map(item=>{
     const Icon=registerIcons[item.id as keyof typeof registerIcons]||FileText
     const current=active.filter(document=>document.category_id===item.id).length
     const canReadHistory=canReadRegisterHistory(profile.role_id,item.id)
     const archiveCount=canReadHistory?historyCounts[item.id]:0
     const loading=archiveCount===undefined
     return <button key={item.id} className="category-card" onClick={()=>onNavigate(item.id)} aria-busy={loading}>
      <span className={'category-icon '+(colors[item.id]||'blue')}><Icon size={24} strokeWidth={1.9}/></span>
      <b>{loading?'…':<AnimatedNumber value={current+(archiveCount??0)} trigger={refresh}/>}</b>
      <span>{item.label}</span><small>{archiveCount===null?'Dokumen aktif':'Dokumen'} <ChevronRight size={12}/></small>
     </button>
    })}</div>
    {Object.values(historyCounts).includes(null)&&<p className="muted-small" role="status">Sebagian jumlah riwayat belum dapat dimuat.</p>}
   </section>
   <section className="panel priority-panel">
    <div className="panel-head"><div><h2>Perlu perhatian</h2><p>Surat yang menunggu tindak lanjut</p></div><button className="text-btn" onClick={()=>onNavigate('disposition')}>Lihat semua <ChevronRight size={15}/></button></div>
    {attention.map(document=><PriorityRow key={document.id} document={document} category={category(document.category_id)} onOpen={onOpen}/>)}
    {!attention.length&&<p className="muted-small">Tidak ada surat yang memerlukan tindak lanjut.</p>}
   </section>
   <section className="panel recent">
    <div className="panel-head"><h2>Persuratan terbaru</h2><button className="text-btn" onClick={()=>onNavigate('search')}>Semua dokumen <ChevronRight size={15}/></button></div>
    {recent.map(document=><PriorityRow key={document.id} document={document} category={category(document.category_id)} onOpen={onOpen}/>)}
    {!recent.length&&<p className="muted-small">Belum ada dokumen aktif.</p>}
   </section>
   {accessible.length>0&&<MigrationSummary client={client} refresh={refresh} categories={accessible} onOpen={id=>onNavigate(id,true)}/>}
  </div>
  {drawerOpen&&<button className="activity-shade" aria-label="Tutup panel kanan" onClick={onClosePanel}/>}
  <OfficeActivity client={client} profile={profile} calendarReady={calendarReady} writesEnabled={writesEnabled} refresh={refresh}
   documents={documents} pending={pending} assignments={assignments} onNavigate={onNavigate} onOpen={onOpen} onClose={onClosePanel}/>
 </div>
}

const compactDate=new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeZone:'Asia/Jakarta'})
const dayText=(day:string)=>compactDate.format(new Date(day+'T00:00:00+07:00'))
function OfficeActivity({client,profile,calendarReady,writesEnabled,refresh,documents,pending,assignments,onNavigate,onOpen,onClose}:{
 client:SupabaseClient;profile:OfficeProfile;calendarReady:boolean;writesEnabled:boolean;refresh:number;documents:OfficeDocument[]
 pending:OfficeDocument[];assignments:Assignment[];onNavigate:Navigate;onOpen:OpenDocument;onClose:()=>void
}){
 const today=wibDay()
 const [selection,setSelection]=useState(today)
 const [events,setEvents]=useState<Event[]>([])
 const [tasks,setTasks]=useState<Task[]>([])
 const [calendarError,setCalendarError]=useState(false)
 const [taskError,setTaskError]=useState('')
 const [busy,setBusy]=useState(false)
 const start=weekStart(selection)
 useEffect(()=>{
  if(!calendarReady)return
  const controller=new AbortController()
  void client.from('office_agenda').select('id,title,location,starts_at,ends_at').is('cancelled_at',null)
   .lt('starts_at',wibTimestamp(offsetDay(start,7)+'T00:00')).gt('ends_at',wibTimestamp(start+'T00:00'))
   .order('starts_at').abortSignal(controller.signal).then(({data,error})=>{
    if(!controller.signal.aborted){setCalendarError(Boolean(error));setEvents(data||[])}
   })
  return()=>controller.abort()
 },[calendarReady,client,start,refresh])
 useEffect(()=>{
  if(!calendarReady)return
  const controller=new AbortController()
  void client.from('office_tasks').select('id,title,due_on,status,created_by,revision').eq('assignee_id',profile.id).eq('due_on',today)
   .order('created_at').abortSignal(controller.signal).then(({data,error})=>{
    if(!controller.signal.aborted){setTaskError(error?'Tugas belum dapat dimuat.':'');setTasks(data||[])}
   })
  return()=>controller.abort()
 },[calendarReady,client,profile.id,today,refresh])
 async function toggle(task:Task){
  setBusy(true);setTaskError('')
  try{
   const {data,error}=await client.rpc('office_task_status',{p_id:task.id,p_revision:task.revision,p_status:task.status==='completed'?'open':'completed'})
   if(error)throw error
   const updated=(Array.isArray(data)?data[0]:data) as Task
   setTasks(current=>current.map(item=>item.id===task.id?updated:item))
  }catch{setTaskError('Status tugas belum berubah. Muat ulang dan coba lagi.')}finally{setBusy(false)}
 }
 const eventDays=Array.from({length:7},(_,index)=>offsetDay(start,index)).filter(day=>events.some(event=>onDay(event,day))).map(date=>({date}))
 const selectedEvents=events.filter(event=>onDay(event,selection))
 const complete=tasks.filter(task=>task.status==='completed').length
 const nextContract=documents.filter(row=>row.category_id==='contract'&&row.status==='approved'&&row.expires_on&&row.expires_on>=today)
  .sort((a,b)=>a.expires_on!.localeCompare(b.expires_on!))[0]
 const openDocument=(row:OfficeDocument)=>{onClose();onOpen(row)}
 return <aside id="activity" className="context-panel" aria-label="Panel aktivitas">
  <div className="context-heading"><button className="icon-btn drawer-close" aria-label="Tutup panel aktivitas" onClick={onClose}><X size={18}/></button>
   <div><h2>Agenda &amp; kalender</h2><small>Jadwal sekretariat</small></div>
   {calendarReady&&<button className="icon-btn" aria-label="Buka agenda" onClick={()=>onNavigate('agenda')}><CalendarDays size={19}/></button>}
  </div>
  {calendarReady&&<>
   <MiniCalendar agenda={eventDays} selected={selection} onSelect={setSelection} initialDate={start}/>
   <div className="context-section calendar-events"><div className="section-label"><b>{selection===today?'Hari ini':dateLabel(selection)}</b>
    <button className="text-btn" onClick={()=>onNavigate('agenda')}>Lihat agenda <ChevronRight size={13}/></button>
   </div>
   {selectedEvents.map(event=><button key={event.id} className="context-event" onClick={()=>onNavigate('agenda')}>
    <span className="event-mark"/><div><strong>{event.title}</strong><small>{wibInput(event.starts_at).slice(11)} WIB{event.location?' · '+event.location:''}</small></div>
   </button>)}
   {!selectedEvents.length&&<p className="muted-small">{calendarError?'Agenda belum dapat dimuat.':'Tidak ada agenda pada tanggal ini.'}</p>}</div>
  </>}
  <div className="context-section"><div className="section-label"><h3>Menunggu persetujuan</h3><span className="count-pill"><AnimatedNumber value={pending.length} trigger={refresh} duration={360}/></span></div>
   {pending.slice(0,3).map(document=><button key={document.id} className="context-item" onClick={()=>openDocument(document)}>
    <span className="context-icon amber"><FileText size={16}/></span><div><b>{document.subject}</b><small>{document.number||'Belum bernomor'}</small></div><ChevronRight size={14}/>
   </button>)}
   {!pending.length&&<p className="muted-small">Tidak ada surat menunggu.</p>}
  </div>
  {calendarReady&&<div className="context-section"><div className="section-label"><h3>Tugas harian</h3><button className="text-btn" aria-label="Buka tugas sekretariat" onClick={()=>onNavigate('tasks')}><ListChecks size={16}/></button></div>
   {tasks.length>0?<><div className="task-progress"><span>{complete} dari {tasks.length} selesai</span><div><i style={{width:100*complete/tasks.length+'%'}}/></div></div>
    <div className="task-list">{tasks.slice(0,3).map(task=>{
     const done=task.status==='completed'
     return <button key={task.id} className={'task-row '+(done?'completed':'')} aria-pressed={done}
      disabled={busy||!writesEnabled||(done&&profile.role_id!=='administrator'&&task.created_by!==profile.id)} onClick={()=>void toggle(task)}>
      <span className="task-check">{done&&<Check size={13}/>}</span><span><b>{task.title}</b><small>{dayText(today)}</small></span>
     </button>
    })}</div></>:!taskError&&<p className="muted-small">Tidak ada tugas hari ini.</p>}
   {taskError&&<p role="alert" className="muted-small">{taskError}</p>}
  </div>}
  <div className="context-section"><div className="section-label"><h3>Disposisi terbuka</h3><button className="text-btn" aria-label="Buka disposisi surat" onClick={()=>onNavigate('disposition')}><ClipboardList size={16}/></button></div>
   {assignments.slice(0,2).map(item=>{
    const document=documents.find(row=>row.id===item.document_id)
    return document&&<button key={item.id} className="context-item" onClick={()=>openDocument(document)}><span className="context-icon blue"><Clock3 size={16}/></span><div><b>{document.subject}</b><small>{item.instructions}</small></div></button>
   })}
   {!assignments.length&&<p className="muted-small">Belum ada disposisi terbuka.</p>}
  </div>
  <div className="context-section"><div className="section-label"><h3>Kontrak berakhir</h3><button className="text-btn" aria-label="Buka surat kontraktual" onClick={()=>onNavigate('contract')}><ChevronRight size={16}/></button></div>
   {nextContract?<button className="context-item" onClick={()=>openDocument(nextContract)}><span className="context-icon amber"><AlertCircle size={16}/></span><div><b>{nextContract.subject}</b><small>{dayText(nextContract.expires_on!)}</small></div></button>:<p className="muted-small">Tidak ada jadwal berakhir.</p>}
  </div>
 </aside>
}

function onDay(event:Event,day:string){
 return Date.parse(event.starts_at)<Date.parse(wibTimestamp(offsetDay(day,1)+'T00:00'))&&Date.parse(event.ends_at)>Date.parse(wibTimestamp(day+'T00:00'))
}
