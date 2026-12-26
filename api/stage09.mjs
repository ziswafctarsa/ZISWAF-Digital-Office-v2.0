import {createClient} from '@supabase/supabase-js'
import nodemailer from 'nodemailer'

const env=process.env
const demoSubject='[DEMO] Uji pengiriman Tahap 09'
const demoEmail='Ini pesan fiktif untuk memeriksa pengiriman email ZISWAF Digital Office di staging.'
const presets={
  undangan:'Undangan rapat koordinasi pendidikan pada Senin, 12 Januari 2027 pukul 09.00 WIB di Ruang DEMO, untuk Tim Program Fiktif.',
  tindak_lanjut:'Surat tindak lanjut berkas proposal kepada Mitra Fiktif, meminta kelengkapan daftar kegiatan paling lambat 15 Januari 2027.',
}
function emailReady(){
  return env.OFFICE_TEST_SMTP_URL?.startsWith('smtps://')&&env.OFFICE_TEST_EMAIL_FROM&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.OFFICE_TEST_EMAIL_TO||'')
}
function waReady(){
  return /^v\d+\.\d+$/.test(env.OFFICE_TEST_WA_API_VERSION||'')&&/^\d+$/.test(env.OFFICE_TEST_WA_PHONE_ID||'')&&
    /^\+[1-9]\d{7,14}$/.test(env.OFFICE_TEST_WA_TO||'')&&env.OFFICE_TEST_WA_TOKEN
}
function aiReady(){return env.OFFICE_TEST_AI_ENABLED==='true'&&env.OPENAI_API_KEY&&env.OFFICE_TEST_AI_MODEL}
function maskedEmail(email){const [name,domain]=email.split('@');return name.slice(0,1)+'***@'+domain}
function createClientFor(key,authorization){
  return createClient(env.VITE_SUPABASE_URL,key,{auth:{persistSession:false,autoRefreshToken:false},global:authorization?{headers:{Authorization:authorization}}:undefined})
}

async function providerSend(channel){
  if(channel==='email'){
    const smtp=new URL(env.OFFICE_TEST_SMTP_URL)
    const transport=nodemailer.createTransport({host:smtp.hostname,port:Number(smtp.port||465),secure:true,
      auth:{user:decodeURIComponent(smtp.username),pass:decodeURIComponent(smtp.password)},
      connectionTimeout:8000,greetingTimeout:8000,socketTimeout:15000,disableFileAccess:true,disableUrlAccess:true})
    try{
      const result=await transport.sendMail({from:env.OFFICE_TEST_EMAIL_FROM,to:env.OFFICE_TEST_EMAIL_TO,subject:demoSubject,text:demoEmail})
      return result.accepted?.length===1
    }finally{transport.close()}
  }
  const result=await fetch('https://graph.facebook.com/'+env.OFFICE_TEST_WA_API_VERSION+'/'+env.OFFICE_TEST_WA_PHONE_ID+'/messages',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{Authorization:'Bearer '+env.OFFICE_TEST_WA_TOKEN,'Content-Type':'application/json'},
    body:JSON.stringify({messaging_product:'whatsapp',to:env.OFFICE_TEST_WA_TO.slice(1),type:'template',template:{name:'hello_world',language:{code:'en_US'}}}),
  })
  if(!result.ok)return false
  return Boolean((await result.json()).messages?.[0]?.id)
}

export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store')
  const stop=(status,error)=>res.status(status).json({error})
  if(req.method!=='POST')return stop(405,'Metode tidak didukung.')
  if(env.VERCEL_ENV!=='preview'||env.VITE_APP_MODE==='production'||!env.VITE_SUPABASE_URL||!env.VITE_SUPABASE_PUBLISHABLE_KEY)
    return stop(403,'Layanan DEMO hanya aktif di Preview staging.')
  const bearer=String(req.headers.authorization||'')
  if(!bearer.startsWith('Bearer '))return stop(401,'Masuk terlebih dahulu.')
  try{
    const user=createClientFor(env.VITE_SUPABASE_PUBLISHABLE_KEY,bearer)
    const {data:identity,error:authError}=await user.auth.getUser(bearer.slice(7))
    if(authError||!identity?.user)return stop(401,'Sesi tidak valid.')
    const actor=identity.user.id
    const [profile,release]=await Promise.all([
      user.from('profiles').select('role_id,active').eq('id',actor).maybeSingle(),
      user.rpc('office_release_status'),
    ])
    if(profile.error||profile.data?.role_id!=='administrator'||!profile.data?.active)return stop(403,'Akses admin diperlukan.')
    if(release.error||release.data?.environment!=='staging'||!release.data?.writes_enabled)return stop(403,'Staging belum aktif.')
    const body=typeof req.body==='string'?JSON.parse(req.body):req.body
    const external=env.OFFICE_EXTERNAL_TEST_ENABLED==='true'&&Boolean(env.SUPABASE_SECRET_KEY)
    if(body?.action==='status')return res.json({
      email:external&&emailReady()?maskedEmail(env.OFFICE_TEST_EMAIL_TO):null,
      whatsapp:external&&waReady()?'••••'+env.OFFICE_TEST_WA_TO.slice(-4):null,
      ai:Boolean(aiReady()),
    })
    if(body?.action==='draft'){
      if(!aiReady())return stop(503,'Penyedia AI DEMO belum dikonfigurasi.')
      if(!Object.hasOwn(presets,body.preset))return stop(400,'Pilih contoh fiktif yang tersedia.')
      const result=await fetch('https://api.openai.com/v1/responses',{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
        headers:{Authorization:'Bearer '+env.OPENAI_API_KEY,'Content-Type':'application/json'},
        body:JSON.stringify({model:env.OFFICE_TEST_AI_MODEL,store:false,max_output_tokens:800,
          instructions:'Susun draf surat singkat berbahasa Indonesia dari contoh fiktif. Beri label DEMO dan jangan menambahkan nomor surat resmi, tanda tangan, atau data pribadi.',
          input:presets[body.preset]}),
      })
      if(!result.ok)return stop(502,'Penyedia AI belum menghasilkan draf.')
      const output=await result.json()
      const text=(output.output||[]).flatMap(item=>item.content||[]).filter(item=>item.type==='output_text').map(item=>item.text).join('\n').trim()
      if(!text)return stop(502,'Draf AI belum tersedia.')
      return res.json({text})
    }
    if(body?.action!=='send'||!['email','whatsapp'].includes(body.channel)||typeof body.id!=='string'||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.id))return stop(400,'Permintaan uji tidak valid.')
    if(!external||(body.channel==='email'?!emailReady():!waReady()))return stop(503,'Akun dan tujuan tes belum dikonfigurasi.')
    const service=createClientFor(env.SUPABASE_SECRET_KEY)
    const claim=await service.rpc('office_message_external_claim',{p_id:body.id,p_actor:actor,p_channel:body.channel})
    if(claim.error)return stop(409,'Pengiriman tidak dapat dimulai. Periksa riwayat atau batas uji.')
    if(!claim.data)return stop(409,'ID ini sudah dipakai. Periksa riwayat sebelum mengirim ulang.')
    let accepted=false
    try{accepted=await providerSend(body.channel)}catch{}
    const saved=await service.rpc('office_message_external_result',{p_id:body.id,p_accepted:accepted})
    if(saved.error||!accepted)return stop(502,'Status akhir perlu diperiksa pada penyedia. Jangan langsung kirim ulang.')
    return res.json({accepted:true})
  }catch{return stop(500,'Layanan uji belum dapat menyelesaikan permintaan.')}
}
