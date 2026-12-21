import { createServer } from 'node:http'
import { createReadStream, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve, sep, extname } from 'node:path'
import { execFile } from 'node:child_process'
const root=fileURLToPath(new URL('../dist/',import.meta.url))
const port=5173, host='127.0.0.1'
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.wasm':'application/wasm','.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml'}
const server=createServer((req,res)=>{
 try{
  const url=new URL(req.url,'http://127.0.0.1'),path=resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname))
  if(!path.startsWith(resolve(root)+sep)||!['GET','HEAD'].includes(req.method)){res.writeHead(403);res.end();return}
  if(!statSync(path).isFile()){res.writeHead(404);res.end();return}
  res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream','X-Content-Type-Options':'nosniff'})
  if(req.method==='HEAD')res.end();else createReadStream(path).pipe(res)
 }catch{res.writeHead(404);res.end('Not found')}
})
server.on('error',e=>{console.error('Tidak dapat membuka port 5173: '+e.message);process.exitCode=1})
server.listen(port,host,()=>{
 const url='http://127.0.0.1:'+port
 console.log('ZISWAF Digital Office — '+url+'\nTutup terminal untuk menghentikan preview.')
 if(process.argv.includes('--open')&&process.platform==='win32')execFile('rundll32.exe',['url.dll,FileProtocolHandler',url],()=>{})
})

