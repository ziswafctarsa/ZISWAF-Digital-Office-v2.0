import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export const officeEnvironment=import.meta.env?.VITE_APP_MODE==='production'?'production':'staging'
export type OfficeRelease={environment:'staging'|'production';writes_enabled:boolean;updated_at:string;secretariat_modules_ready?:boolean;zakat_receipt_ready?:boolean}
export type OfficeRole='administrator'|'secretariat'|'staff'|'leadership'|'reviewer'
export type OfficeProfile={id:string;display_name:string;role_id:OfficeRole;division_id:string;active:boolean}
export const officeRoleLabels:Record<OfficeRole,string>={administrator:'Administrator',secretariat:'Sekretariat',staff:'Staf',leadership:'Pimpinan',reviewer:'Pemeriksa'}
export function canReadRegisterHistory(role:OfficeRole,categoryId:string){
 return role==='administrator'||(role==='secretariat'&&categoryId!=='proposal')
}
export type OfficeCategory={id:string;label:string;number_family:string}
export type OfficeType={category_id:string;code:string;label:string;active:boolean}
export type OfficeDocument={id:string;category_id:string;type_code:string;number:string|null;subject:string;party:string;document_date:string;status:string;classification:string;note:string;expires_on:string|null;created_by:string;assigned_to?:string|null;revision:number;archived_previous_status:string|null;template_id:string|null;draft_content:unknown}
export const officeStatusLabels:Record<string,string>={draft:'Draft',pending:'Menunggu persetujuan',approved:'Disetujui',rejected:'Ditolak',archived:'Diarsipkan'}

export function createOfficeClient(url:string|undefined,key:string|undefined):SupabaseClient|null{
 if(!url||!key)return null
 try{
  const parsed=new URL(url)
  const validHost=parsed.protocol==='https:'&&parsed.hostname.endsWith('.supabase.co')||parsed.protocol==='http:'&&['127.0.0.1','localhost'].includes(parsed.hostname)
  if(!validHost||!key.startsWith('sb_publishable_'))return null
  return createClient(url,key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:officeEnvironment==='production'?'ziswaf-production-auth':'ziswaf-stage02-auth'}})
 }catch{return null}
}
export const officeClient=createOfficeClient(import.meta.env?.VITE_SUPABASE_URL, import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY)

export async function getOfficeData(client:SupabaseClient,signal:AbortSignal){
 const categoryQuery=client.from('document_categories').select('id,label,number_family').abortSignal(signal)
 const typeQuery=client.from('document_types').select('category_id,code,label,active').abortSignal(signal)
 const documentQuery=()=>client.from('documents').select('id,category_id,type_code,number,subject,party,document_date,status,classification,note,expires_on,created_by,assigned_to,revision,archived_previous_status,template_id,draft_content').order('document_date',{ascending:false}).order('id').abortSignal(signal)
 const [categories,types]=await Promise.all([categoryQuery,typeQuery])
 if(categories.error||types.error)throw Error('Data staging belum dapat dibaca.')
 const documents:OfficeDocument[]=[]
 for(let offset=0;;offset+=1000){
  const result=await documentQuery().range(offset,offset+999)
  if(result.error)throw result.error
  documents.push(...(result.data||[]) as OfficeDocument[])
  if((result.data||[]).length<1000)break
 }
 return {categories:(categories.data||[]) as OfficeCategory[],types:(types.data||[]) as OfficeType[],documents}
}


