import {useCallback,useEffect,useState,type FormEvent} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import type {OfficeProfile} from '../lib/officeBackend'

const categories={mitra:'Mitra',vendor:'Vendor',instansi:'Instansi',lainnya:'Lainnya'}
type Category=keyof typeof categories
type Fields={display_name:string;organization:string;position:string;category:Category;email:string;phone:string;notes:string;visibility:'private'|'division'}
type Contact=Fields & {id:string;owner_id:string;archived_at:string|null;revision:number}
type Draft=Fields & {id:string;revision:number|null}
const empty:Fields={display_name:'',organization:'',position:'',category:'mitra',email:'',phone:'',notes:'',visibility:'private'}
const limit=25

export function ContactWorkspace({client,profile,writesEnabled,refresh}:{client:SupabaseClient;profile:OfficeProfile;writesEnabled:boolean;refresh:number}){
  const [input,setInput]=useState('')
  const [search,setSearch]=useState('')
  const [category,setCategory]=useState('')
  const [archive,setArchive]=useState(false)
  const [page,setPage]=useState(0)
  const [total,setTotal]=useState(0)
  const [version,setVersion]=useState(0)
  const [items,setItems]=useState<Contact[]|null>(null)
  const [draft,setDraft]=useState<Draft|null>(null)
  const [confirm,setConfirm]=useState<string|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [message,setMessage]=useState('')

  const reload=useCallback(async(signal?:AbortSignal)=>{
    let query=client.from('office_contacts').select('id,owner_id,display_name,organization,position,category,email,phone,notes,visibility,archived_at,revision',{count:'exact'})
    query=archive?query.not('archived_at','is',null):query.is('archived_at',null)
    if(category)query=query.eq('category',category)
    if(search)query=query.ilike('search_text','%'+search.replace(/[\\%_*]/g,'\\$&')+'%')
    const request=query.order('display_name').order('id').range(page*limit,(page+1)*limit-1)
    const result=await (signal?request.abortSignal(signal):request)
    if(signal?.aborted)return
    const count=result.count ?? 0
    if(page>0&&(result.status===416||(!result.error&&page*limit>=count))){
      setPage(Math.max(0,Math.floor((count-1)/limit)))
      return
    }
    if(result.error)throw result.error
    setItems((result.data||[]) as Contact[])
    setTotal(count)
  },[client,search,category,archive,page])

  useEffect(()=>{
    const controller=new AbortController()
    setItems(null)
    setError('')
    void reload(controller.signal).catch((reason:Error)=>{
      if(!controller.signal.aborted)setError(reason.message||'Kontak belum dapat dimuat.')
    })
    return()=>controller.abort()
  },[reload,refresh,version])

  function edit(item?:Contact){
    setError('')
    setMessage('')
    setConfirm(null)
    setDraft(item?{...item}:{...empty,id:crypto.randomUUID(),revision:null})
  }
  function change(values:Partial<Fields>){setDraft(value=>value?{...value,...values}:null)}

  async function mutate(action:'save'|'archive'|'restore',item:Draft|Contact){
    if(busy||!writesEnabled)return
    setBusy(true)
    setError('')
    setMessage('')
    try{
      const {id,revision,display_name,organization,position,category,email,phone,notes,visibility}=item
      const result=await client.rpc('office_contact_change',{
        p_id:id,p_revision:revision,p_action:action,
        p_data:action==='save'?{display_name,organization,position,category,email,phone,notes,visibility}:null,
      })
      if(result.error)throw result.error
      setConfirm(null)
      setDraft(null)
      setMessage(action==='save'?'Kontak tersimpan.':action==='archive'?'Kontak diarsipkan.':'Kontak dipulihkan.')
      setVersion(n=>n+1)
    }catch(reason){setError((reason as Error).message||'Perubahan kontak belum tersimpan.')}
    finally{setBusy(false)}
  }
  function searchBy(event:FormEvent){event.preventDefault();setPage(0);setSearch(input.trim())}

  return <section className="panel office-planning" aria-label="Direktori kontak">
    <form className="stage03-actions" onSubmit={searchBy}>
      <label>Cari kontak<input value={input} maxLength={100} onChange={event=>setInput(event.target.value)} placeholder="Nama, organisasi, email, telepon"/></label>
      <button type="submit" className="secondary">Cari</button>
      {search&&<button type="button" className="secondary" onClick={()=>{setInput('');setSearch('');setPage(0)}}>Hapus pencarian</button>}
      <label>Kategori kontak<select value={category} onChange={event=>{setCategory(event.target.value);setPage(0)}}>
        <option value="">Semua kategori</option>{Object.entries(categories).map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>Status kontak<select value={archive?'archive':'active'} onChange={event=>{setArchive(event.target.value==='archive');setPage(0)}}>
        <option value="active">Aktif</option><option value="archive">Arsip</option>
      </select></label>
      {writesEnabled&&!archive&&items&&<button type="button" className="primary" disabled={busy} onClick={()=>edit()}>Tambah kontak</button>}
    </form>
    {error&&<p role="alert" className="office-auth-message">{error}</p>}
    {message&&<p role="status">{message}</p>}
    {draft&&<form className="office-planning-form" onSubmit={event=>{event.preventDefault();void mutate('save',draft)}}>
      <h3>{draft.revision===null?'Kontak baru':'Edit kontak'}</h3>
      <div className="stage03-fields">
        <label>Nama kontak<input required autoFocus maxLength={200} value={draft.display_name} onChange={event=>change({display_name:event.target.value})}/></label>
        <label>Organisasi<input maxLength={200} value={draft.organization} onChange={event=>change({organization:event.target.value})}/></label>
        <label>Jabatan<input maxLength={150} value={draft.position} onChange={event=>change({position:event.target.value})}/></label>
        <label>Kategori<select value={draft.category} onChange={event=>change({category:event.target.value as Category})}>
          {Object.entries(categories).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select></label>
        <label>Email<input type="email" maxLength={254} value={draft.email} onChange={event=>change({email:event.target.value})}/></label>
        <label>Telepon<input type="tel" maxLength={50} value={draft.phone} onChange={event=>change({phone:event.target.value})}/></label>
        <label>Akses kontak<select value={draft.visibility} onChange={event=>change({visibility:event.target.value as Fields['visibility']})}>
          <option value="private">Pribadi (saya dan admin)</option><option value="division">Divisi saya</option>
        </select></label>
      </div>
      <label>Catatan kontak<textarea rows={3} maxLength={5000} value={draft.notes} onChange={event=>change({notes:event.target.value})}/></label>
      <div className="stage03-actions"><button className="primary" disabled={busy||!draft.display_name.trim()}>Simpan kontak</button><button type="button" className="secondary" disabled={busy} onClick={()=>setDraft(null)}>Batal</button></div>
    </form>}
    {items===null&&!error&&<p role="status">Memuat kontak…</p>}
    {items?.length===0&&<p>Belum ada kontak untuk filter ini.</p>}
    <ul className="office-planning-list">{items?.map(item=>{
      const manage=writesEnabled&&(item.owner_id===profile.id||profile.role_id==='administrator')
      return <li className="stage03-disposition" key={item.id}>
        <h3>{item.display_name}</h3>
        <p>{[item.position,item.organization,categories[item.category],item.visibility==='private'?'Pribadi':'Divisi'].filter(Boolean).join(' · ')}</p>
        {item.email&&<p>{item.email}</p>}{item.phone&&<p>{item.phone}</p>}
        {item.notes&&<p className="office-planning-notes">{item.notes}</p>}
        {manage&&<div className="stage03-actions">
          {item.archived_at?<button type="button" className="secondary" disabled={busy} onClick={()=>void mutate('restore',item)}>Pulihkan kontak</button>:<>
            <button type="button" className="secondary" disabled={busy} onClick={()=>edit(item)}>Edit kontak</button>
            {confirm===item.id?<><button type="button" className="secondary" disabled={busy} onClick={()=>void mutate('archive',item)}>Konfirmasi arsipkan</button>
              <button type="button" className="secondary" onClick={()=>setConfirm(null)}>Kembali</button></>:<button type="button" className="secondary" disabled={busy} onClick={()=>setConfirm(item.id)}>Arsipkan kontak</button>}
          </>}
        </div>}
      </li>
    })}</ul>
    {total>limit&&<div className="stage03-actions"><button type="button" className="secondary" disabled={!page||busy} onClick={()=>setPage(n=>n-1)}>Sebelumnya</button>
      <span>{page*limit+1}–{Math.min((page+1)*limit,total)} dari {total}</span><button type="button" className="secondary" disabled={(page+1)*limit>=total||busy} onClick={()=>setPage(n=>n+1)}>Berikutnya</button></div>}
  </section>
}
