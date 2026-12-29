import {useEffect,useRef,useState,type FormEvent} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import {CheckCircle2,Paperclip,UploadCloud,X} from 'lucide-react'
import {DriveAttachments} from './DriveAttachments'
import {DispositionPanel} from './DispositionPanel'
import {createLetterDocx,createLetterPdf,downloadBlob,documentFilename} from '../features/letterExport'
import {LetterComposer} from '../features/LetterComposer'
import {generateLetterBody,newLetterFields,templateDefaultFormatting,createTemplateRichBody,type LetterDraft} from '../features/letterTemplates'
import {uploadAttachment} from '../lib/driveClient'
import {isUploadSizeWithinLimit} from '../domain/policy'
import {officeStatusLabels,type OfficeDocument,type OfficeProfile,type OfficeCategory,type OfficeType} from '../lib/officeBackend'

type ReceivedStamp = {confirmed:boolean;date:string;by:string}
type DraftContent = (Partial<LetterDraft> & {body?:string;received?:ReceivedStamp}) | null
type Draft = {category_id:string;type_code:string;subject:string;party:string;document_date:string;classification:string;note:string;expires_on:string;template_id:string|null;draft_content:DraftContent}
export type OfficeTemplate = {id:string;category_id:string;type_code:string;title:string}
type Approval = {id:string;action:string;note:string;created_at:string}

const todayWib=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta'}).format(new Date())

export function readReceivedStamp(content:unknown):ReceivedStamp|null{
 if(!content||typeof content!=='object')return null
 const received=(content as {received?:unknown}).received
 if(!received||typeof received!=='object')return null
 const r=received as {confirmed?:unknown;date?:unknown;by?:unknown}
 if(!r.confirmed)return null
 return {confirmed:true,date:typeof r.date==='string'?r.date:'',by:typeof r.by==='string'?r.by:''}
}

function letterFromDraft(draft:Draft):LetterDraft|null{
 const templateId=draft.template_id
 if(!templateId)return null
 const current=draft.draft_content as LetterDraft|null
 const matching=current?.templateId===templateId?current:null
 const fields={...(matching?.fields||newLetterFields(templateId)),recipient:draft.party,subject:draft.subject,documentDate:draft.document_date,expires:draft.expires_on}
 if(matching)return {...matching,fields}
 const formatting=templateDefaultFormatting(templateId)
 const body=generateLetterBody(templateId,fields)
 return {templateId,fields,body,alignment:'left',formatting,richBody:createTemplateRichBody(templateId,body,formatting)}
}

export function CorrespondenceDialog({writesEnabled=true,client,profile,row,category,categories,types,initialTemplate,onClose,onChanged}:{production?:boolean;writesEnabled?:boolean;client:SupabaseClient;profile:OfficeProfile;row:OfficeDocument|null;category:string;categories:OfficeCategory[];types:OfficeType[];initialTemplate?:OfficeTemplate;onClose:()=>void;onChanged:()=>void}){
 const [doc,setDoc]=useState(row),[editing,setEditing]=useState(!row),[composer,setComposer]=useState(Boolean(initialTemplate)),[busy,setBusy]=useState(false),[error,setError]=useState(''),[uploadNotice,setUploadNotice]=useState(''),[uploadProgress,setUploadProgress]=useState(0)
 const [id]=useState(()=>row?.id||crypto.randomUUID())
 const [draft,setDraft]=useState<Draft>(()=>{
  if(row)return {...row,expires_on:row.expires_on||'',draft_content:(row.draft_content as DraftContent)||null}
  const date=todayWib()
  const blank:Draft={category_id:category,type_code:types.find(t=>t.category_id===category&&t.active)?.code||'',subject:'',party:'',document_date:date,classification:'internal',note:'',expires_on:'',template_id:null,draft_content:null}
  if(!initialTemplate)return blank
  const templateDraft:Draft={...blank,category_id:initialTemplate.category_id,type_code:initialTemplate.type_code,template_id:initialTemplate.id}
  return {...templateDraft,draft_content:letterFromDraft(templateDraft)}
 })
 const existingStamp=readReceivedStamp(row?.draft_content)
 const [receivedConfirmed,setReceivedConfirmed]=useState(Boolean(existingStamp?.confirmed))
 const [receivedDate,setReceivedDate]=useState(existingStamp?.date||todayWib())
 const [receivedBy,setReceivedBy]=useState(existingStamp?.by||profile.display_name)
 const [queuedFiles,setQueuedFiles]=useState<File[]>([])
 const fileInputRef=useRef<HTMLInputElement>(null)
 const [templates,setTemplates]=useState<OfficeTemplate[]>([]),[approvals,setApprovals]=useState<Approval[]>([]),[decisionNote,setDecisionNote]=useState(''),[refresh,setRefresh]=useState(0)
 const role=profile.role_id, writer=['administrator','secretariat','staff'].includes(role),manage=writesEnabled&&writer&&(!doc||role!=='staff'||doc.created_by===profile.id),approver=writesEnabled&&['administrator','leadership'].includes(role)

 useEffect(()=>{let active=true;void (async()=>{const t=await client.from('document_templates').select('id,category_id,type_code,title').eq('active',true);if(active&&t.data)setTemplates(t.data);if(doc){const a=await client.from('approval_events').select('id,action,note,created_at').eq('document_id',doc.id).order('created_at');if(active){setApprovals(a.data||[]);if(a.error)setError('Riwayat persetujuan belum dapat dimuat.')}}})();return()=>{active=false}},[client,doc?.id,refresh])

 const change=(key:keyof Draft,value:unknown)=>setDraft(old=>({...old,[key]:value}))

 const handlePickFiles=(picked:File[])=>{
  if(!picked.length)return
  const invalid=picked.some(f=>!isUploadSizeWithinLimit(f.size))
  if(invalid){
   setError('Setiap file harus berukuran maksimal 50 MB dan tidak kosong.')
   return
  }
  setError('')
  setQueuedFiles(old=>{
   const existingNames=new Set(old.map(f=>f.name+':'+f.size))
   return [...old,...picked.filter(f=>!existingNames.has(f.name+':'+f.size))]
  })
 }

 const supportsReceived=draft.category_id==='incoming'||draft.category_id==='proposal'

 const buildDraftContent=():DraftContent=>{
  const letter=letterFromDraft(draft)
  const stamp:ReceivedStamp|undefined=supportsReceived&&receivedConfirmed?{confirmed:true,date:receivedDate||todayWib(),by:receivedBy.trim()||profile.display_name}:undefined
  if(letter)return stamp?{...letter,received:stamp}:letter
  const body=(draft.draft_content as {body?:string}|null)?.body||''
  if(!body&&!stamp)return null
  return {...(body?{body}:{}),...(stamp?{received:stamp}:{})}
 }

 const save=async(e?:FormEvent,submit=false)=>{
  e?.preventDefault()
  setBusy(true);setError('');setUploadNotice('');setUploadProgress(0)
  try{
   const {data,error}=await client.rpc('office_save_document',{p_id:id,p_revision:doc?.revision??null,p_data:{...draft,draft_content:buildDraftContent()}})
   if(error)throw error
   let saved=(Array.isArray(data)?data[0]:data) as OfficeDocument
   if(queuedFiles.length>0){
    const failed:string[]=[]
    for(let i=0;i<queuedFiles.length;i++){
     const file=queuedFiles[i]
     setUploadNotice(`Mengunggah lampiran ${i+1}/${queuedFiles.length}: ${file.name}…`)
     try{
      await uploadAttachment(client,saved.id,file,null,pct=>setUploadProgress((i+pct)/queuedFiles.length))
     }catch(uploadError){
      failed.push(file.name+' ('+((uploadError as Error).message||'gagal diunggah')+')')
     }
    }
    setQueuedFiles([])
    setUploadNotice('')
    if(failed.length){
     setError('Dokumen tersimpan, tetapi sebagian lampiran belum terunggah: '+failed.join('; ')+'. Anda dapat mengunggah ulang di bagian Lampiran di bawah.')
    }
   }
   if(submit){
    const result=await client.rpc('office_document_action',{p_id:id,p_revision:saved.revision,p_action:'submit',p_note:''})
    if(result.error){setDoc(saved);throw result.error}
    saved=Array.isArray(result.data)?result.data[0]:result.data
   }
   setDoc(saved)
   setEditing(false)
   setComposer(false)
   setRefresh(n=>n+1)
   onChanged()
  }catch(e){setError((e as Error).message||'Dokumen belum tersimpan.')}
  finally{setBusy(false);setUploadNotice('')}
 }

 const openComposer=()=>{const letter=letterFromDraft(draft);if(!letter)return;change('draft_content',letter);setComposer(true)}

 const action=async(actionName:string)=>{
  if(!doc)return
  setBusy(true);setError('')
  try{
   const {data,error}=await client.rpc('office_document_action',{p_id:id,p_revision:doc.revision,p_action:actionName,p_note:decisionNote})
   if(error)throw error
   setDoc(Array.isArray(data)?data[0]:data)
   setDecisionNote('')
   setRefresh(n=>n+1)
   onChanged()
  }catch(e){setError((e as Error).message||'Tindakan gagal.')}
  finally{setBusy(false)}
 }

 const exportDocument=async(format:'docx'|'pdf')=>{
  if(!doc)return
  setBusy(true);setError('')
  try{
   const letter=doc.draft_content as LetterDraft
   const blob=format==='docx'?await createLetterDocx(letter,doc.number||'[Belum diterbitkan]'):await createLetterPdf(letter,doc.number||'[Belum diterbitkan]')
   downloadBlob(blob,documentFilename(doc.subject,format))
  }catch(e){setError((e as Error).message||'Ekspor gagal.')}
  finally{setBusy(false)}
 }

 const docStamp=readReceivedStamp(doc?.draft_content)

 return <div className="overlay" onClick={onClose}>
  <section role="dialog" aria-modal="true" aria-label="Dokumen" className={'modal wide stage03-modal '+(composer?'stage03-composer':'')} onClick={e=>e.stopPropagation()}>
   <header className="modal-head">
    <div>
     <h2>{editing?(doc?'Edit dokumen':'Buat dokumen'):doc?.subject}</h2>
     <p>{doc?.number||'Nomor surat diterbitkan setelah persetujuan'}</p>
    </div>
    <button className="icon-btn" aria-label="Tutup" onClick={onClose}><X/></button>
   </header>
   <div className="detail-body stage03-dialog">
    {error&&<p role="alert" className="office-auth-message">{error}</p>}
    {uploadNotice&&<div className="drive-notice" role="status"><p>{uploadNotice}</p><progress value={uploadProgress} max={1} style={{width:'100%'}}/></div>}
    {composer&&draft.draft_content?<>
     <div className="composer-top-strip"><button type="button" className="secondary" onClick={()=>setComposer(false)}>Ubah register &amp; lampiran</button></div>
     <LetterComposer showFieldsInitially={Boolean(initialTemplate&&!doc)} draft={draft.draft_content as LetterDraft} onChange={letter=>setDraft(old=>({...old,draft_content:letter,subject:letter.fields.subject,party:letter.fields.recipient,document_date:letter.fields.documentDate,expires_on:letter.fields.expires}))} onSave={status=>{if(!busy)void save(undefined,status==='Menunggu persetujuan')}} status="Draft" number={doc?.number||'[Belum diterbitkan]'}/>
    </>:editing?<form onSubmit={save}>
     <div className="stage03-fields">
      <label>Register<select value={draft.category_id} onChange={e=>setDraft(old=>({...old,category_id:e.target.value,type_code:types.find(t=>t.category_id===e.target.value&&t.active)?.code||'',template_id:null}))}>{categories.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
      <label>Jenis surat<select value={draft.type_code} onChange={e=>setDraft(old=>({...old,type_code:e.target.value,template_id:null}))}>{types.filter(t=>t.category_id===draft.category_id&&t.active).map(t=><option key={t.code} value={t.code}>{t.label}</option>)}</select></label>
      <label>Perihal<input required maxLength={500} value={draft.subject} onChange={e=>change('subject',e.target.value)} placeholder="Tuliskan perihal dokumen"/></label>
      <label>{draft.category_id==='incoming'||draft.category_id==='proposal'?'Pengirim':draft.category_id==='outgoing'?'Tujuan / penerima':'Pihak terkait'}<input required maxLength={500} value={draft.party} onChange={e=>change('party',e.target.value)} placeholder="Nama instansi atau pihak terkait"/></label>
      <label>Tanggal surat<input required type="date" value={draft.document_date} onChange={e=>change('document_date',e.target.value)}/></label>
      <label>Berlaku hingga<input type="date" value={draft.expires_on} onChange={e=>change('expires_on',e.target.value)}/></label>
      <label>Klasifikasi<select value={draft.classification} onChange={e=>change('classification',e.target.value)}><option value="internal">Internal</option><option value="restricted">Terbatas</option></select></label>
      <label>Template surat<select value={draft.template_id||''} onChange={e=>change('template_id',e.target.value||null)}><option value="">Tanpa template</option>{templates.filter(t=>t.category_id===draft.category_id&&t.type_code===draft.type_code).map(t=><option value={t.id} key={t.id}>{t.title}</option>)}</select></label>
     </div>

     {supportsReceived&&<div className="received-box">
      <label className="office-planning-checkbox" style={{marginBlock:0}}>
       <input type="checkbox" checked={receivedConfirmed} onChange={e=>{setReceivedConfirmed(e.target.checked);if(e.target.checked&&!receivedDate)setReceivedDate(todayWib())}}/>
       <span>Tandai surat sudah diterima</span>
      </label>
      {receivedConfirmed&&<div className="stage03-fields received-fields">
       <label>Tanggal diterima<input type="date" value={receivedDate} onChange={e=>setReceivedDate(e.target.value)}/></label>
       <label>Diterima oleh<input maxLength={200} value={receivedBy} onChange={e=>setReceivedBy(e.target.value)} placeholder="Nama petugas penerima"/></label>
      </div>}
     </div>}

     <label>Catatan<textarea rows={3} value={draft.note} onChange={e=>change('note',e.target.value)} placeholder="Catatan tambahan (opsional)"/></label>
     {draft.template_id?<button type="button" className="secondary" onClick={openComposer}>Buka editor surat A4</button>:<label>Isi draf<textarea rows={6} value={(draft.draft_content as {body?:string}|null)?.body||''} onChange={e=>change('draft_content',{...(draft.draft_content||{}),body:e.target.value})} placeholder="Ringkasan atau isi surat (opsional)"/></label>}

     <div className="form-upload-section">
      <label className="upload">
       <UploadCloud size={24}/>
       <strong>Unggah file surat / lampiran (opsional)</strong>
       <small>PDF, gambar, atau Word · maks. 50 MB per file · otomatis tersimpan ke Google Drive</small>
       <span className="upload-trigger">Pilih file</span>
       <input ref={fileInputRef} type="file" multiple hidden onChange={e=>{handlePickFiles(Array.from(e.target.files||[]));e.target.value=''}}/>
      </label>
      {queuedFiles.length>0&&<div className="queued-files">
       {queuedFiles.map((file,index)=><div className="attachment" key={file.name+index}>
        <Paperclip size={15}/>
        <span>{file.name} <small>({(file.size/1_000_000).toFixed(2)} MB)</small></span>
        <button type="button" className="icon-btn" aria-label={'Hapus '+file.name} onClick={()=>setQueuedFiles(old=>old.filter((_,i)=>i!==index))}><X size={15}/></button>
       </div>)}
      </div>}
     </div>

     <div className="stage03-actions">
      <button className="secondary" type="button" onClick={()=>doc?setEditing(false):onClose()}>Batal</button>
      <button className="primary" disabled={busy}>{busy?'Menyimpan…':'Simpan draf'}</button>
     </div>
    </form>:doc&&<>
     <dl className="detail-grid">
      <div><dt>Pengirim / penerima</dt><dd>{doc.party}</dd></div>
      <div><dt>Status</dt><dd>{officeStatusLabels[doc.status]}</dd></div>
      <div><dt>Tanggal surat</dt><dd>{doc.document_date}</dd></div>
      <div><dt>Klasifikasi</dt><dd>{doc.classification==='restricted'?'Terbatas':'Internal'}</dd></div>
      {docStamp&&<div className="full"><dt>Tanda terima</dt><dd className="received-badge"><CheckCircle2 size={15}/> Sudah diterima{docStamp.date?' · '+docStamp.date:''}{docStamp.by?' · oleh '+docStamp.by:''}</dd></div>}
     </dl>
     <h3>Catatan</h3>
     <p>{doc.note||'Belum ada catatan.'}</p>
     {!!(doc.draft_content as {body?:string}|null)?.body&&<><h3>Isi draf</h3><p style={{whiteSpace:'pre-wrap'}}>{(doc.draft_content as {body:string}).body}</p></>}
     {(doc.draft_content as LetterDraft|null)?.templateId&&<div className="stage03-actions"><button className="secondary" disabled={busy} onClick={()=>exportDocument('docx')}>Unduh Word</button><button className="secondary" disabled={busy} onClick={()=>exportDocument('pdf')}>Unduh PDF</button></div>}
     <DriveAttachments client={client} document={doc.id} editable={manage&&['draft','rejected'].includes(doc.status)} administrator={role==='administrator'}/>
     <h3>Persetujuan</h3>
     {approvals.length?approvals.map(a=><p key={a.id}>{({submitted:'Diajukan',approved:'Disetujui',rejected:'Ditolak'} as Record<string,string>)[a.action]} · {new Date(a.created_at).toLocaleString('id-ID')}{a.note&&' · '+a.note}</p>):<p>Belum ada riwayat persetujuan.</p>}
     {doc.status==='pending'&&approver&&<label>Catatan keputusan<textarea rows={2} value={decisionNote} onChange={e=>setDecisionNote(e.target.value)}/></label>}
     <div className="stage03-actions">
      {manage&&['draft','rejected'].includes(doc.status)&&!doc.number&&<>
       <button className="secondary" onClick={()=>{
        const stamp=readReceivedStamp(doc.draft_content)
        setReceivedConfirmed(Boolean(stamp?.confirmed))
        setReceivedDate(stamp?.date||todayWib())
        setReceivedBy(stamp?.by||profile.display_name)
        setDraft({...doc,expires_on:doc.expires_on||'',draft_content:(doc.draft_content as DraftContent)||null})
        setEditing(true)
       }}>Edit</button>
       <button className="primary" disabled={busy} onClick={()=>action('submit')}>Ajukan persetujuan</button>
      </>}
      {approver&&doc.status==='pending'&&<>
       <button className="secondary" disabled={busy} onClick={()=>action('reject')}>Tolak</button>
       <button className="primary" disabled={busy} onClick={()=>action('approve')}>Setujui &amp; terbitkan nomor</button>
      </>}
      {manage&&['draft','rejected','approved'].includes(doc.status)&&<button className="secondary" disabled={busy} onClick={()=>action('archive')}>Arsipkan</button>}
      {manage&&doc.status==='archived'&&doc.archived_previous_status&&<button className="secondary" disabled={busy} onClick={()=>action('restore')}>Pulihkan</button>}
     </div>
     <DispositionPanel client={client} document={doc} profile={profile} writesEnabled={writesEnabled} onChanged={onChanged}/>
    </>}
   </div>
  </section>
 </div>
}
