import {createServer} from 'vite'
import {readFileSync} from 'node:fs'
import {parseEnv} from 'node:util'
import {fileURLToPath} from 'node:url'
import {execFile} from 'node:child_process'
import driveHandler from '../api/drive.mjs'

const cwd=fileURLToPath(new URL('..',import.meta.url)),port=5174,host='127.0.0.1'
const filename=fileURLToPath(new URL('../.env.production-local.local',import.meta.url))
const env=parseEnv(readFileSync(filename,'utf8'))
if(env.VITE_APP_MODE!=='production'||!env.VITE_SUPABASE_URL||!env.VITE_SUPABASE_PUBLISHABLE_KEY)throw Error('Konfigurasi production-local belum tersedia.')
for(const name of ['VITE_APP_MODE','VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY','SUPABASE_SECRET_KEY','GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','GOOGLE_DRIVE_REDIRECT_URI','GOOGLE_DRIVE_OWNER_EMAIL','CRON_SECRET']){
 if(Object.hasOwn(env,name))process.env[name]=env[name];else delete process.env[name]
}
if(env.GOOGLE_DRIVE_REDIRECT_URI&&new URL(env.GOOGLE_DRIVE_REDIRECT_URI).origin!==`http://${host}:${port}`)throw Error('Redirect OAuth lokal harus menggunakan alamat localhost aplikasi ini.')
const apiPlugin={name:'office-local-drive-api',configureServer(server){server.middlewares.use(async(req,res,next)=>{
 const url=new URL(req.url||'/',`http://${host}:${port}`)
 if(url.pathname!=='/api/drive')return next()
 try{
  let body=[];let size=0
  for await(const part of req){size+=part.length;if(size>4_000_000){res.writeHead(413);res.end();return}body.push(part)}
  req.query=Object.fromEntries(url.searchParams);req.body=Buffer.concat(body).toString('utf8')
  res.status=(n)=>{res.statusCode=n;return res}
  res.json=(value)=>{res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(value));return res}
  res.redirect=(status,location)=>{res.writeHead(status,{Location:location});res.end();return res}
  await driveHandler(req,res)
 }catch{if(!res.headersSent)res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Layanan lokal gagal memproses permintaan.'}))}
 })}}
const server=await createServer({root:cwd,mode:'production-local',server:{host,port,strictPort:true},plugins:[apiPlugin]})
await server.listen();server.printUrls()
if(process.argv.includes('--open')&&process.platform==='win32')execFile('rundll32.exe',['url.dll,FileProtocolHandler',`http://${host}:${port}/`],()=>{})
