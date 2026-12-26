import {createClient} from '@supabase/supabase-js'
import {createCipheriv,createDecipheriv,createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto'

const limit=50_000_000, chunk=2*1024*1024
const categories={incoming:'Surat Masuk',outgoing:'Surat Keluar',director:'Surat Direktur',contract:'Surat Kontraktual',proposal:'Proposal Bantuan'}
const deploymentEnvironment=()=>process.env.VITE_APP_MODE==='production'?'production':'staging'
const folderMime='application/vnd.google-apps.folder'
const driveBase='https://www.googleapis.com/drive/v3'
const uploadBase='https://www.googleapis.com/upload/drive/v3'
const cfg=()=>({url:process.env.VITE_SUPABASE_URL,key:process.env.VITE_SUPABASE_PUBLISHABLE_KEY,secret:process.env.SUPABASE_SECRET_KEY,clientId:process.env.GOOGLE_CLIENT_ID,clientSecret:process.env.GOOGLE_CLIENT_SECRET,redirect:process.env.GOOGLE_DRIVE_REDIRECT_URI})
const ready=c=>Boolean(c.url&&c.key&&c.secret&&c.clientId&&c.clientSecret&&c.redirect)
class HttpError extends Error{constructor(status,message){super(message);this.status=status}}
function must(condition,status,message){if(!condition)throw new HttpError(status,message)}
function uuid(value){must(typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value),400,'ID tidak valid');return value}
function client(c,key,token){return createClient(c.url,key,{auth:{persistSession:false,autoRefreshToken:false},global:token?{headers:{Authorization:'Bearer '+token}}:undefined})}
async function rpc(db,name,args){const {data,error}=await db.rpc(name,args);if(error)throw new HttpError(409,error.message);return data}
function encryptionKey(c){return createHash('sha256').update(c.clientSecret+'|'+c.secret).digest()}
function encrypt(c,value){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',encryptionKey(c),iv);return encryptValue(cipher,iv,value)}
function encryptValue(cipher,iv,value){const body=Buffer.concat([cipher.update(value,'utf8'),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),body]).toString('base64url')}
function decrypt(c,value){const bytes=Buffer.from(value,'base64url'),decipher=createDecipheriv('aes-256-gcm',encryptionKey(c),bytes.subarray(0,12));decipher.setAuthTag(bytes.subarray(12,28));return Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString('utf8')}
function sign(c,value){return createHmac('sha256',encryptionKey(c)).update(value).digest('base64url')}
function cookieSecure(c){return new URL(c.redirect).protocol==='https:'?'; Secure':''}
function createState(c,email){const data=Buffer.from(JSON.stringify({email,expires:Date.now()+600000,nonce:randomBytes(24).toString('hex')})).toString('base64url');return data+'.'+sign(c,data)}
function readState(c,state,cookie){must(typeof state==='string'&&state.length<4096&&state===cookie,403,'Sesi koneksi tidak valid');const [body,signature]=state.split('.');const expected=sign(c,body);must(typeof signature==='string'&&signature.length===expected.length&&timingSafeEqual(Buffer.from(signature),Buffer.from(expected)),403,'Sesi koneksi tidak valid');const parsed=JSON.parse(Buffer.from(body,'base64url'));must(parsed.expires>Date.now(),403,'Sesi koneksi kedaluwarsa');return parsed}
async function tokenRequest(c,extra){const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({client_id:c.clientId,client_secret:c.clientSecret,...extra})});must(response.ok,503,'Otorisasi Google Drive perlu diperbarui');return response.json()}
async function driveToken(c,service){const encrypted=await rpc(service,'office_drive_connection',{p_token:null});must(encrypted,503,'Google Drive belum terhubung. Hubungi administrator.');const response=await tokenRequest(c,{grant_type:'refresh_token',refresh_token:decrypt(c,encrypted)});return response.access_token}
async function google(token,url,options={}){
 const readOnly=!options.method||options.method==='GET'
 const attempts=readOnly?3:1
 for(let attempt=0;attempt<attempts;attempt++){
  try{
   return await fetch(url,{...options,redirect:'manual',headers:{Authorization:'Bearer '+token,...options.headers}})
  }catch{
   if(attempt===attempts-1)throw new HttpError(502,'Koneksi ke Google Drive terputus. Coba lagi.')
   await new Promise(resolve=>setTimeout(resolve,250*(attempt+1)))
  }
 }
}
async function jsonGoogle(token,url,options){const r=await google(token,url,options);must(r.ok,502,'Google Drive belum dapat menyelesaikan permintaan');return r.json()}
async function generateId(token){const data=await jsonGoogle(token,driveBase+'/files/generateIds?count=1&space=drive&type=files');return data.ids[0]}
async function metadata(token,id){const response=await google(token,driveBase+'/files/'+encodeURIComponent(id)+'?fields=id,name,mimeType,size,parents,trashed&supportsAllDrives=true');if(response.status===404)return null;must(response.ok,502,'Metadata Drive tidak dapat dibaca');return response.json()}
async function ensureFolder(service,token,key,name,parent){
 const id=await rpc(service,'office_drive_folder',{p_key:key,p_candidate:await generateId(token)})
 let item=await metadata(token,id)
 if(!item){
  const response=await google(token,driveBase+'/files?fields=id,name,mimeType,parents,trashed&supportsAllDrives=true',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,name,mimeType:folderMime,...(parent?{parents:[parent]}:{})})})
  if(response.status===409)item=await metadata(token,id);else {must(response.ok,502,'Folder Drive gagal dibuat');item=await response.json()}
 }
 must(item&&!item.trashed&&item.mimeType===folderMime&&(!parent||item.parents?.includes(parent)),409,'Folder Drive staging tidak sesuai')
 return id
}
function yearWib(now=new Date()){return new Intl.DateTimeFormat('en',{timeZone:'Asia/Jakarta',year:'numeric'}).format(now)}
async function pathFor(service,token,category,year,rootId){
 must(Object.hasOwn(categories,category),400,'Register tidak valid')
 const root=rootId??await ensureFolder(service,token,'root','ZISWAF Digital Office - '+deploymentEnvironment().toUpperCase(),null)
 const parent=await ensureFolder(service,token,'parent:'+category,categories[category],root)
 return ensureFolder(service,token,'year:'+category+':'+year,year,parent)
}
async function ensureAll(service,token){
 const year=yearWib()
 const root=await ensureFolder(service,token,'root','ZISWAF Digital Office - '+deploymentEnvironment().toUpperCase(),null)
 for(const category of Object.keys(categories))await pathFor(service,token,category,year,root)
 return year
}
function sessionUrl(location){const url=new URL(location);must(url.protocol==='https:'&&['www.googleapis.com','upload.googleapis.com'].includes(url.hostname)&&url.pathname.startsWith('/upload/drive/v3/files'),502,'Sesi unggahan Google tidak valid');return url.href}
async function finish(service,token,u){
 const item=await metadata(token,u.provider_id)
 if(!item)return null
 must(!item.trashed&&Number(item.size)===Number(u.size_bytes)&&item.parents?.includes(u.folder_id),409,'Hasil unggahan Drive tidak sesuai')
 await rpc(service,'office_drive_finish',{p_id:u.id,p_document:u.document_id,p_actor:u.actor_id})
 return {done:true,offset:Number(u.size_bytes)}
}
function offsetFrom(response){const match=response.headers.get('range')?.match(/^bytes=0-(\d+)$/);return match?Number(match[1])+1:0}
async function sessionStatus(service,token,u){
 const existing=await finish(service,token,u);if(existing)return existing
 if(u.session_url){
  const r=await google(token,sessionUrl(u.session_url),{method:'PUT',headers:{'Content-Length':'0','Content-Range':'bytes */'+u.size_bytes},body:Buffer.alloc(0)})
  if(r.status===308)return {done:false,offset:offsetFrom(r)}
  if(r.ok){const result=await finish(service,token,u);if(result)return result}
  must(r.status===404||r.status===410,502,'Status unggahan belum dapat dibaca')
 }
 const r=await google(token,uploadBase+'/files?uploadType=resumable&supportsAllDrives=true&fields=id,size,parents',{method:'POST',headers:{'Content-Type':'application/json','X-Upload-Content-Type':u.mime_type,'X-Upload-Content-Length':String(u.size_bytes)},body:JSON.stringify({id:u.provider_id,name:u.filename,mimeType:u.mime_type,parents:[u.folder_id]})})
 if(r.status===409){const result=await finish(service,token,u);if(result)return result}
 must(r.ok&&r.headers.get('location'),502,'Sesi unggahan baru gagal dibuat')
 const location=sessionUrl(r.headers.get('location'))
 await rpc(service,'office_drive_upload',{p_id:u.id,p_document:u.document_id,p_actor:u.actor_id,p_session:location})
 return {done:false,offset:0}
}
async function authorizeDocument(user,document,write){const {data,error}=await user.from('documents').select('id,category_id').eq('id',document).maybeSingle();must(!error&&data,403,'Akses dokumen ditolak');must(await rpc(user,'office_attachment_gate',{p_document:document,p_write:write}),403,'Dokumen terkunci atau akses ditolak');return data}
function cleanFilename(name){must(typeof name==='string'&&name.trim().length>0&&name.length<=255&&!/[\x00-\x1f/\\]/.test(name),400,'Nama file tidak valid');return name}
function parseBody(req){if(typeof req.body==='string')return JSON.parse(req.body);return req.body||{}}
export default async function handler(req,res){
 const c=cfg();res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff')
 try{
  must(c.url&&c.key,503,'Staging belum dikonfigurasi')
  if(req.method==='GET'&&req.query?.code){
   must(ready(c),503,'Konfigurasi Google Drive belum lengkap')
   const cookie=String(req.headers.cookie||'').split('; ').find(x=>x.startsWith('ziswaf_drive_state='))?.slice('ziswaf_drive_state='.length)
   const state=readState(c,req.query.state,cookie)
   const token=await tokenRequest(c,{code:String(req.query.code),grant_type:'authorization_code',redirect_uri:c.redirect})
   must(token.refresh_token,409,'Google belum memberikan akses offline')
   const account=await jsonGoogle(token.access_token,'https://openidconnect.googleapis.com/v1/userinfo')
   must(account.email_verified&&account.email.toLowerCase()===state.email.toLowerCase(),403,'Gunakan akun Drive ZISWAF yang ditentukan')
   const service=client(c,c.secret)
   await rpc(service,'office_drive_connection',{p_token:encrypt(c,token.refresh_token)})
   await ensureAll(service,token.access_token)
   res.setHeader('Set-Cookie','ziswaf_drive_state=; Max-Age=0; Path=/api/drive; HttpOnly; SameSite=Lax'+cookieSecure(c))
   return res.redirect(303,new URL('/?drive=connected',c.redirect).href)
  }
  if(req.method==='GET'&&req.query?.action==='ensure'){
   must(ready(c)&&process.env.CRON_SECRET&&req.headers.authorization==='Bearer '+process.env.CRON_SECRET,403,'Akses ditolak')
   const service=client(c,c.secret);return res.json({year:await ensureAll(service,await driveToken(c,service))})
  }
  must(req.method==='POST',405,'Metode tidak didukung')
  const bearer=String(req.headers.authorization||'');must(bearer.startsWith('Bearer '),401,'Masuk terlebih dahulu')
  const authToken=bearer.slice(7),user=client(c,c.key,authToken)
  const {data:identity,error}=await user.auth.getUser(authToken);must(!error&&identity?.user,401,'Sesi tidak valid')
  const actor=identity.user.id
  const {data:profile}=await user.from('profiles').select('role_id,active').eq('id',actor).maybeSingle()
  must(profile?.active,403,'Profil tidak aktif')
  const body=parseBody(req),action=body.action
  const release=await rpc(user,'office_release_status',{})
  must(release?.environment===deploymentEnvironment(),503,'Lingkungan database tidak cocok')
  if(['start','chunk','archive','restore','cancel'].includes(action))must(release.writes_enabled,409,'Sistem sedang dalam freeze')
  if(action==='status'){
   const connected=ready(c)?Boolean(await rpc(client(c,c.secret),'office_drive_connection',{p_token:null})):false
   return res.json({configured:ready(c),connected})
  }
  must(ready(c),503,'Google Drive belum dikonfigurasi. Hubungi administrator.')
  const service=client(c,c.secret)
  if(action==='connect'){
   must(profile.role_id==='administrator',403,'Akses administrator diperlukan')
   const email=process.env.GOOGLE_DRIVE_OWNER_EMAIL||identity.user.email
   must(email,400,'Email pemilik Drive belum ditentukan')
   const state=createState(c,email)
   res.setHeader('Set-Cookie','ziswaf_drive_state='+state+'; Max-Age=600; Path=/api/drive; HttpOnly; SameSite=Lax'+cookieSecure(c))
   const url=new URL('https://accounts.google.com/o/oauth2/v2/auth')
   url.search=new URLSearchParams({client_id:c.clientId,redirect_uri:c.redirect,response_type:'code',scope:'openid email https://www.googleapis.com/auth/drive.file',access_type:'offline',prompt:'consent select_account',login_hint:email,state}).toString()
   return res.json({url:url.href})
  }
  if(action==='ensure'){
   must(profile.role_id==='administrator',403,'Akses administrator diperlukan')
   return res.json({year:await ensureAll(service,await driveToken(c,service))})
  }
  if(action==='verify-migration'){
   must(profile.role_id==='administrator',403,'Akses administrator diperlukan')
   must(Array.isArray(body.ids)&&body.ids.length>0&&body.ids.length<=20&&body.ids.every(id=>typeof id==='string'&&/^[\w-]{10,150}$/.test(id)),400,'Daftar ID Drive tidak valid')
   const token=await driveToken(c,service),items=Object.create(null)
   await Promise.all(Array.from(new Set(body.ids),async id=>{
    const response=await google(token,driveBase+'/files/'+encodeURIComponent(id)+'?fields=id,trashed,mimeType&supportsAllDrives=true')
    if(response.ok){const item=await response.json();items[id]=item.trashed||item.mimeType===folderMime?'unavailable':'verified'}
    else if(response.status===403||response.status===404)items[id]='unverified'
    else throw new HttpError(502,'Verifikasi Drive belum dapat diselesaikan')
   }))
   return res.json({items})
  }
  const doc=uuid(body.document),id=uuid(body.id)
  const record=await authorizeDocument(user,doc,!['download'].includes(action))
  if(action==='pending')return res.json({items:await rpc(service,'office_drive_pending',{p_document:doc,p_actor:actor})});
  if(action==='archive'||action==='restore'){
   await rpc(service,'office_drive_archive',{p_id:id,p_document:doc,p_actor:actor,p_restore:action==='restore'});return res.json({ok:true})
  }
  if(action==='cancel'){
   await rpc(service,'office_drive_cancel',{p_id:id,p_document:doc,p_actor:actor});return res.json({ok:true})
  }
  const token=await driveToken(c,service)
  if(action==='start'){
   const size=body.size;must(Number.isSafeInteger(size)&&size>0&&size<=limit,400,'Batas lampiran 50 MB per file')
   const filename=cleanFilename(body.filename),mime=typeof body.mime==='string'&&/^[\w.+-]+\/[\w.+-]+$/.test(body.mime)?body.mime:'application/octet-stream'
   const replace=body.replace?uuid(body.replace):null
   const folder=await pathFor(service,token,record.category_id,yearWib())
   const u=await rpc(service,'office_drive_reserve',{p_id:id,p_document:doc,p_actor:actor,p_filename:filename,p_mime:mime,p_size:size,p_replace:replace,p_provider:await generateId(token),p_folder:folder})
   return res.json(await sessionStatus(service,token,u))
  }
  if(action==='chunk'){
   const u=await rpc(service,'office_drive_upload',{p_id:id,p_document:doc,p_actor:actor,p_session:null});must(u?.session_url,409,'Sesi unggahan belum tersedia. Gunakan kembali unggahan.')
   const offset=body.offset,bytes=Buffer.from(typeof body.data==='string'?body.data:'','base64')
   must(Number.isSafeInteger(offset)&&offset>=0&&bytes.length>0&&bytes.length<=chunk&&offset+bytes.length<=Number(u.size_bytes)&&(bytes.length===chunk||offset+bytes.length===Number(u.size_bytes)),400,'Potongan file tidak valid')
   const response=await google(token,sessionUrl(u.session_url),{method:'PUT',headers:{'Content-Length':String(bytes.length),'Content-Range':'bytes '+offset+'-'+(offset+bytes.length-1)+'/'+u.size_bytes,'Content-Type':u.mime_type},body:bytes})
   if(response.status===308)return res.json({done:false,offset:offsetFrom(response)})
   must(response.ok,502,'Potongan belum dapat disimpan. Coba lagi.')
   const result=await finish(service,token,u);must(result,502,'File belum terlihat di Drive. Coba lagi.');return res.json(result)
  }
  if(action==='download'){
   const a=await rpc(service,'office_drive_object',{p_id:id,p_document:doc});must(a,404,'File tidak tersedia')
   const offset=body.offset;must(Number.isSafeInteger(offset)&&offset>=0&&offset<Number(a.size_bytes),400,'Posisi file tidak valid')
   const end=Math.min(offset+chunk,Number(a.size_bytes))-1
   const response=await google(token,driveBase+'/files/'+encodeURIComponent(a.object_id)+'?alt=media&supportsAllDrives=true',{headers:{Range:'bytes='+offset+'-'+end}})
   must(response.status===206||(response.status===200&&offset===0&&end+1===Number(a.size_bytes)),502,'Lampiran belum dapat dibaca')
   const bytes=Buffer.from(await response.arrayBuffer());must(bytes.length===end-offset+1,502,'Ukuran potongan tidak sesuai')
   return res.json({data:bytes.toString('base64'),offset:end+1})
  }
  throw new HttpError(400,'Tindakan tidak valid')
 }catch(error){const status=error instanceof HttpError?error.status:500;return res.status(status).json({error:error instanceof HttpError?error.message:'Layanan dokumen mengalami gangguan'})}
}
export {yearWib,ensureFolder,offsetFrom,sessionUrl}
