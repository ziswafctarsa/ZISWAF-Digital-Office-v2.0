import type {SupabaseClient} from '@supabase/supabase-js'
import {isUploadSizeWithinLimit} from '../domain/policy'

const chunkSize=2*1024*1024
export type StoredAttachment={id:string;document_id:string;filename:string;mime_type:string|null;size_bytes:number;version_group:string;version:number;archived_at:string|null;created_at:string}
export type PendingUpload={id:string;filename:string;size_bytes:number;created_at:string}
export type DriveStatus={configured:boolean;connected:boolean}
type Progress={done:boolean;offset:number}
export async function driveRequest<T>(client:SupabaseClient,body:Record<string,unknown>):Promise<T>{
 const {data}=await client.auth.getSession()
 if(!data.session)throw Error('Sesi tidak tersedia. Masuk kembali.')
 const response=await fetch('/api/drive',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify(body)})
 let result
 try{result=await response.json()}catch{throw Error('Layanan Drive belum tersedia. Coba lagi.')}
 if(!response.ok)throw Error(result.error||'Permintaan Drive gagal.')
 return result as T
}
function bytesToBase64(bytes:Uint8Array){const parts:string[]=[];for(let i=0;i<bytes.length;i+=32768)parts.push(String.fromCharCode(...bytes.subarray(i,i+32768)));return btoa(parts.join(''))}
function fromBase64(encoded:string){const raw=atob(encoded),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);return bytes}
async function resumeKey(document:string,file:File,replace:string|null){
 const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer())
 const hex=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')
 const identity=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(hex+':'+file.name+':'+file.type));return 'ziswaf-upload:'+document+':'+(replace||'new')+':'+Array.from(new Uint8Array(identity),b=>b.toString(16).padStart(2,'0')).join('')
}
function delay(ms:number){return new Promise(resolve=>setTimeout(resolve,ms))}
export async function uploadAttachment(client:SupabaseClient,document:string,file:File,replace:string|null,onProgress:(n:number,id:string)=>void){
 if(!isUploadSizeWithinLimit(file.size))throw Error('Ukuran file harus 1 byte hingga 50 MB.')
 const key=await resumeKey(document,file,replace)
 let id=localStorage.getItem(key)
 if(!id){id=crypto.randomUUID();localStorage.setItem(key,id)}
 const start=()=>driveRequest<Progress>(client,{action:'start',document,id,filename:file.name,mime:file.type,size:file.size,replace})
 let progress=await start(),fails=0
 onProgress(progress.offset/file.size,id)
 while(!progress.done){
  const offset=progress.offset
  if(offset<0||offset>=file.size)throw Error('Posisi unggahan tidak valid. Coba kembali.')
  const data=bytesToBase64(new Uint8Array(await file.slice(offset,offset+chunkSize).arrayBuffer()))
  try{
   progress=await driveRequest<Progress>(client,{action:'chunk',document,id,offset,data})
   if(!progress.done&&progress.offset<=offset)throw Error('Unggahan belum bergerak.')
   fails=0
  }catch(error){
   if(++fails>3)throw error
   await delay(500*fails)
   progress=await start()
  }
  onProgress(progress.offset/file.size,id)
 }
 localStorage.removeItem(key)
 return id
}
export function forgetUpload(document:string,id:string){
 for(let i=localStorage.length-1;i>=0;i--){const key=localStorage.key(i);if(key?.startsWith('ziswaf-upload:'+document+':')&&localStorage.getItem(key)===id)localStorage.removeItem(key)}
}
export async function downloadAttachment(client:SupabaseClient,a:StoredAttachment):Promise<File>{
 const pieces:Uint8Array<ArrayBuffer>[]=[]
 let offset=0
 while(offset<a.size_bytes){const result=await driveRequest<{data:string;offset:number}>(client,{action:'download',document:a.document_id,id:a.id,offset});const bytes=fromBase64(result.data);if(result.offset<=offset||result.offset-offset!==bytes.length||result.offset>a.size_bytes)throw Error('Potongan file tidak valid.');pieces.push(bytes);offset=result.offset}
 return new File(pieces,a.filename,{type:a.mime_type||'application/octet-stream'})
}

