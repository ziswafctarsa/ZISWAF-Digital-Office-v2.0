import { useMemo, useState } from 'react'
import { ArrowRight, Download, FileText, Printer, Sparkles, X } from 'lucide-react'
import type { Status } from './demo'
import { resolveFormatting, type LetterFormatting } from './letterFormatting'
import { A4 } from './letterLayout'
import { RichLetterEditor } from './RichLetterEditor'
import { createLetterDocx, createLetterPdf, documentFilename, downloadBlob, previewLetter } from './letterExport'
import { generateLetterBody, createTemplateRichBody, getLetterTemplate, letterTemplates, type LetterDraft, type LetterFields } from './letterTemplates'

const groups = [
 {category:'outgoing',label:'Surat Keluar',color:'teal'},
 {category:'director',label:'Surat Direktur',color:'indigo'},
 {category:'contract',label:'Surat Kontraktual',color:'amber'},
 {category:'proposal',label:'Proposal Bantuan',color:'green'}
] as const
const frequentIds=['undangan','tugas','memo','sk-direktur','ppp','spk']

export function LetterTemplatePicker({onSelect,availableIds}:{onSelect:(id:string)=>void;availableIds?:ReadonlySet<string>}) {
 const [query,setQuery]=useState('')
 const [activeCategory,setActiveCategory]=useState<string>('all')
 const allAvailable=useMemo(()=>letterTemplates.filter(item=>!availableIds||availableIds.has(item.id)),[availableIds])
 const needle=query.trim().toLowerCase()
 const matches=(item:typeof letterTemplates[number])=>(!needle||item.title.toLowerCase().includes(needle)||item.activityLabel.toLowerCase().includes(needle))
 const frequent=allAvailable.filter(item=>frequentIds.includes(item.id)&&matches(item))
 const visibleGroups=groups.filter(g=>activeCategory==='all'||activeCategory===g.category)
 const hasAny=visibleGroups.some(g=>allAvailable.some(item=>item.category===g.category&&matches(item)))

 return <section className="letter-template-picker">
  <div className="template-toolbar">
   <label className="template-search">Cari jenis surat<input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Contoh: Surat Tugas, PPP, Undangan, Memo…" /></label>
   <div className="template-pills" role="tablist" aria-label="Filter kategori template">
    <button type="button" role="tab" aria-selected={activeCategory==='all'} className={activeCategory==='all'?'primary':'secondary'} onClick={()=>setActiveCategory('all')}>Semua ({allAvailable.length})</button>
    {groups.map(group=>{
     const count=allAvailable.filter(item=>item.category===group.category).length
     if(!count)return null
     return <button type="button" role="tab" aria-selected={activeCategory===group.category} key={group.category} className={activeCategory===group.category?'primary':'secondary'} onClick={()=>setActiveCategory(group.category)}>{group.label} ({count})</button>
    })}
   </div>
  </div>
  {activeCategory==='all'&&!needle&&frequent.length>0&&<section className="letter-template-group">
   <h2>Sering dipakai</h2>
   <div className="template-quick-row">{frequent.map(item=><button type="button" key={item.id} className="secondary template-quick-chip" onClick={()=>onSelect(item.id)}><FileText size={15}/> {item.title}</button>)}</div>
  </section>}
  {visibleGroups.map(group=>{
   const items=allAvailable.filter(item=>item.category===group.category&&matches(item))
   if(!items.length)return null
   return <section key={group.category} className="letter-template-group">
    <h2>{group.label}</h2>
    <div className="template-grid">{items.map(item=><button type="button" className="template-card panel" key={item.id} onClick={()=>onSelect(item.id)}>
     <span className={'template-icon '+group.color}><FileText size={20}/></span><strong>{item.title}</strong><small>{item.activityLabel}</small><span>Gunakan <ArrowRight size={14}/></span>
    </button>)}</div>
   </section>
  })}
  {!hasAny&&<p className="empty">Jenis surat tidak ditemukan.</p>}
 </section>
}

export function LetterComposer({draft,onChange,onSave,status,number,showFieldsInitially=false}:{draft:LetterDraft;onChange:(draft:LetterDraft)=>void;onSave:(status:Status)=>void;status:Status;number:string;showFieldsInitially?:boolean}) {
 const template=getLetterTemplate(draft.templateId)
 const fields=draft.fields
 const formatting=resolveFormatting(draft.formatting)
 const pages=useMemo(()=>previewLetter(draft,number),[draft,number])
 const [showFields,setShowFields]=useState(showFieldsInitially)
 const [mode,setMode]=useState<'edit'|'preview'>('edit')
 const [exporting,setExporting]=useState<'docx'|'pdf'|null>(null)
 const [message,setMessage]=useState('')
 const [generated,setGenerated]=useState(false)
 const setField=(field:Exclude<keyof LetterFields,'extras'>,value:string)=>onChange({...draft,fields:{...fields,[field]:value}})
 const setExtra=(key:string,value:string)=>onChange({...draft,fields:{...fields,extras:{...fields.extras,[key]:value}}})
 const setFormat=<K extends keyof LetterFormatting,>(key:K,value:LetterFormatting[K])=>onChange({...draft,formatting:{...formatting,[key]:value}})
 const uploadSignature=async(file:File|undefined)=>{
  if(!file)return
  setMessage('')
  if(!['image/png','image/jpeg'].includes(file.type)){setMessage('Gunakan gambar tanda tangan PNG atau JPG.');return}
  try{
   const bitmap=await createImageBitmap(file)
   const scale=Math.min(1,1000/Math.max(bitmap.width,bitmap.height))
   const canvas=document.createElement('canvas')
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale))
   const context=canvas.getContext('2d')
   if(!context)throw Error('Gambar tidak dapat diproses.')
   context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close()
   setFormat('signatureImage',{dataUrl:canvas.toDataURL('image/png'),width:canvas.width,height:canvas.height})
  }catch{setMessage('Gambar tanda tangan tidak dapat dibuka. Coba file PNG atau JPG lain.')}
 }
 const download=async(format:'docx'|'pdf')=>{
  setExporting(format);setMessage('')
  try{
   const blob=format==='docx'?await createLetterDocx(draft,number):await createLetterPdf(draft,number)
   downloadBlob(blob,documentFilename(fields.subject,format))
  }catch(error){setMessage(error instanceof Error?error.message:'Dokumen gagal dibuat. Coba lagi.')}
  finally{setExporting(null)}
 }
 const generate=()=>{
  const body=generateLetterBody(draft.templateId,fields)
  onChange({...draft,body,richBody:createTemplateRichBody(draft.templateId,body,formatting,draft.alignment)})
  setGenerated(true)
 }
 const editable=status==='Draft'||status==='Ditolak'
 return <div className="word-composer">
  <div className="word-command-bar"><div className="word-mode-switch"><button className={mode==='edit'?'primary':'secondary'} onClick={()=>setMode('edit')}>Edit kertas A4</button><button className={mode==='preview'?'primary':'secondary'} onClick={()=>setMode('preview')}>Pratinjau cetak ({pages.length})</button></div><div className="word-document-actions"><button className="secondary" onClick={()=>onSave('Draft')}>Simpan draf</button><button className="primary" disabled={exporting!==null} onClick={()=>void download('docx')}><Download size={16}/>{exporting==='docx'?'Menyiapkan...':'Unduh Word'}</button><button className="primary" disabled={exporting!==null} onClick={()=>void download('pdf')}><Download size={16}/>{exporting==='pdf'?'Menyiapkan...':'Unduh PDF'}</button><button className="secondary" onClick={()=>window.print()}><Printer size={16}/> Cetak</button></div></div>
  {message&&<p role="alert" className="paper-overflow">{message}</p>}
  <details className="word-data-panel panel" open={showFields} onToggle={event=>setShowFields(event.currentTarget.open)}><summary>Data surat, generator dan tanda tangan</summary><section className="editor-form">
   <div className="composer-heading"><div><h2>Susun {template.title}</h2><p>Isi informasi surat, lalu buat draf otomatis.</p></div><span className="composer-status">{status}</span></div>
   <label>Jenis surat<input value={template.title} readOnly/></label>
   <div className="composer-fields">
    <label>Perihal<input value={fields.subject} onChange={e=>setField('subject',e.target.value)} placeholder="Perihal surat"/></label>
    <label>Penerima / pihak<input value={fields.recipient} onChange={e=>setField('recipient',e.target.value)} placeholder="Nama penerima atau lembaga"/></label>
    <label>Tanggal surat<input type="date" value={fields.documentDate} onChange={e=>setField('documentDate',e.target.value)}/></label>
    <label>{template.activityLabel}<input value={fields.activity} onChange={e=>setField('activity',e.target.value)} placeholder={template.activityLabel}/></label>
    <label>Waktu pelaksanaan<input value={fields.schedule} onChange={e=>setField('schedule',e.target.value)} placeholder="Contoh: Senin, 21 Desember 2026, 09.00 WIB"/></label>
    <label>Lokasi<input value={fields.location} onChange={e=>setField('location',e.target.value)} placeholder="Tempat atau alamat"/></label>
    {template.category==='contract'&&<label>Kontrak berakhir<input type="date" value={fields.expires} onChange={e=>setField('expires',e.target.value)}/></label>}
    <label>{template.detailsLabel}<textarea rows={3} value={fields.details} onChange={e=>setField('details',e.target.value)} placeholder="Tuliskan poin penting yang akan dimasukkan dalam surat"/></label>
   </div>
   {!!template.extraFields?.length&&<fieldset className="letter-format-settings"><legend>Isian format {template.title}</legend><div className="composer-fields">{template.extraFields.map(field=><label key={field.key}>{field.label}{field.multiline?<textarea rows={4} value={fields.extras?.[field.key]||''} placeholder={field.placeholder||field.label} onChange={e=>setExtra(field.key,e.target.value)}/>:<input value={fields.extras?.[field.key]||''} placeholder={field.placeholder||field.label} onChange={e=>setExtra(field.key,e.target.value)}/>}</label>)}</div></fieldset>}
   <button className="primary generate-letter" onClick={generate}><Sparkles size={17}/>{generated?'Generate ulang isi surat':'Generate isi surat'}</button>
   <p className="composer-hint">Teks dalam kurung siku dapat diganti. Generate ulang mengganti isi draf.</p>
   <fieldset className="letter-format-settings">
    <legend>Tanda tangan</legend>
    <div className="composer-fields"><label>Nama penandatangan<input value={fields.signer} onChange={e=>setField('signer',e.target.value)} placeholder="Nama pejabat yang berwenang"/></label><label>Jabatan<input value={fields.position} onChange={e=>setField('position',e.target.value)} placeholder="Jabatan penandatangan"/></label>
     <label>Posisi tanda tangan<select aria-label="Posisi tanda tangan" value={formatting.signatureAlignment} onChange={e=>setFormat('signatureAlignment',e.target.value as LetterFormatting['signatureAlignment'])}><option value="left">Kiri</option><option value="center">Tengah</option><option value="right">Kanan</option></select></label>
     <label>Tinggi tanda tangan (cm)<select aria-label="Tinggi tanda tangan (cm)" value={formatting.signatureHeightCm} onChange={e=>setFormat('signatureHeightCm',Number(e.target.value))}>{[1,1.5,2,2.5,3,3.5,4].map(size=><option key={size} value={size}>{String(size).replace('.',',')}</option>)}</select></label>
     <label className="signature-upload-label">Gambar tanda tangan (opsional)<input type="file" accept="image/png,image/jpeg" onChange={e=>{void uploadSignature(e.target.files?.[0]);e.target.value=''}}/></label>
    </div>
    {formatting.signatureImage&&<div className="signature-image-control"><img src={formatting.signatureImage.dataUrl} alt="Gambar tanda tangan"/><button className="secondary" onClick={()=>setFormat('signatureImage',undefined)}><X size={15}/> Hapus gambar</button></div>}
   </fieldset>
   <div className="editor-actions">

    <button className="secondary" onClick={()=>onSave('Draft')}>Simpan draft</button>
    {editable&&<button className="primary" onClick={()=>onSave('Menunggu persetujuan')}>Ajukan review</button>}
    {status==='Menunggu persetujuan'&&<button className="primary" onClick={()=>onSave('Disetujui')}>Simulasi setujui</button>}
   </div>
  </section></details>
  {mode==='edit'&&<RichLetterEditor draft={draft} number={number} onChange={onChange}/>}
  <section className={'preview-wrap letter-preview word-print-preview '+(mode==='edit'?'word-print-preview-hidden':'')}>
   <div className="preview-toolbar"><div><b>Pratinjau A4</b><small>Kop surat ZISWAF CTARSA · {pages.length} halaman</small></div></div>
   <div className="letter-paper-container letter-pages">
    {pages.map((page,index)=><article key={index} className="a4 letter-paper letter-layout-page" aria-label={'Pratinjau surat halaman '+(index+1)}>
     <img className="letterhead-image" src="/brand/letterhead.png" alt="Kop surat ZISWAF CTARSA"/>
     <div className="letter-draft-watermark">DRAF</div><p className="sr-only">{page.text.map(run=>run.text).join(' ')}</p>
     {page.boxes.map((box,i)=><span key={i} aria-hidden="true" className="letter-table-box" style={{left:box.x/A4.width*100+'%',top:box.y/A4.height*100+'%',width:box.width/A4.width*100+'%',height:box.height/A4.height*100+'%',background:box.fill||'transparent'}}/>)}
     {page.text.map((run,i)=><span key={i} aria-hidden="true" className="positioned-letter-text" style={{left:run.x/A4.width*100+'%',top:run.y/A4.height*100+'%',fontFamily:run.font||formatting.font,fontSize:(run.fontSize||formatting.fontSize)/595.28*100+'cqw',fontWeight:run.bold?'bold':'normal',fontStyle:run.italic?'italic':'normal',textDecoration:[run.underline?'underline':'',run.strike?'line-through':''].filter(Boolean).join(' ')}}>{run.text}</span>)}
     {page.images.map((image,i)=><img key={i} className="positioned-signature" alt="Tanda tangan" src={image.dataUrl} style={{left:image.x/A4.width*100+'%',top:image.y/A4.height*100+'%',width:image.width/A4.width*100+'%',height:image.height/A4.height*100+'%'}}/>)}
    </article>)}
   </div>
   <p className="composer-hint">Draf untuk review. Nomor dan tanda tangan resmi mengikuti proses persetujuan.</p>
  </section>
 </div>
}



