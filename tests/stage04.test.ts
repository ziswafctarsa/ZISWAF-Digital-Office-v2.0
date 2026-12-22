import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {PGlite} from '@electric-sql/pglite'
import {PDFDocument} from 'pdf-lib'
import {parsePages,mergePdfs,extractPdf,rotatePdf} from '../src/features/pdfCore.ts'

test('Sat-set PDF preserves actual pages, rotates only selected pages and rejects invalid ranges',async()=>{
 const source=await PDFDocument.create();source.addPage([300,400]);source.addPage([500,600]);source.addPage([700,800])
 const file=new File([new Uint8Array(await source.save())],'demo.pdf',{type:'application/pdf'})
 assert.deepEqual(parsePages('3,1-2,3',3),[2,0,1])
 assert.throws(()=>parsePages('0,4',3),/di luar/)
 const merged=await PDFDocument.load(await (await mergePdfs([file,file])).arrayBuffer());assert.equal(merged.getPageCount(),6)
 const extracted=await PDFDocument.load(await (await extractPdf(file,'3,1')).arrayBuffer());assert.equal(extracted.getPageCount(),2);assert.equal(extracted.getPage(0).getWidth(),700)
 const rotated=await PDFDocument.load(await (await rotatePdf(file,'2',90)).arrayBuffer());assert.equal(rotated.getPage(1).getRotation().angle,90);assert.equal(rotated.getPage(0).getRotation().angle,0)
 assert.equal((await PDFDocument.load(await file.arrayBuffer())).getPage(1).getRotation().angle,0)
})
test('Stage 04 folder claim, metadata privilege, 50 MB, version and restore',async()=>{
 const db=new PGlite()
 try{
  await db.exec("create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;")
  for(const f of ['20261221104721_stage02_foundation.sql','20261222103000_stage03_correspondence.sql','20261222104500_stage03_demo_seed_cleanup.sql','20261222120000_stage04_attachments.sql','20261222160000_stage05_operations.sql'])await db.exec(await readFile(new URL('../supabase/migrations/'+f,import.meta.url),'utf8'))
  const actor='00000000-0000-4000-8000-000000000001',doc='10000000-0000-4000-8000-000000000001',one='20000000-0000-4000-8000-000000000001',two='20000000-0000-4000-8000-000000000002',three='20000000-0000-4000-8000-000000000003'
  await db.query('insert into auth.users values($1)',[actor])
  await db.query("insert into public.profiles(id,display_name,role_id,division_id,active) select $1,'Demo','administrator',id,true from public.divisions limit 1",[actor])
  await db.query("insert into public.documents(id,category_id,type_code,division_id,created_by,subject,party,document_date) select $1,'outgoing','surat-dinas',division_id,id,'DEMO','Fiktif','2026-12-22' from public.profiles where id=$2",[doc,actor])
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[actor])
  await db.exec('set role authenticated')
  assert.equal((await db.query<{ok:boolean}>('select public.office_attachment_gate($1,true) ok',[doc])).rows[0].ok,true)
  await assert.rejects(db.query("select public.office_drive_folder('root','private')"),/permission denied/)
  await assert.rejects(db.query('select * from office_private.drive_uploads'),/permission denied/)
  await db.exec('reset role; set role service_role')
  const claim=(id:string)=>db.query<{id:string}>("select public.office_drive_folder('year:outgoing:2027',$1) id",[id])
  const results=await Promise.all([claim('provider-a'),claim('provider-b')]);assert.equal(results[0].rows[0].id,results[1].rows[0].id)
  const reserve=(id:string,size:number,replaces:string|null)=>db.query("select public.office_drive_reserve($1,$2,$3,'demo.pdf','application/pdf',$4,$5,$6,'folder')",[id,doc,actor,size,replaces,'provider-'+id])
  await assert.rejects(reserve(three,50_000_001,null),/check constraint/)
  await reserve(one,50_000_000,null)
  await db.exec('reset role; set role authenticated')
  await assert.rejects(db.query("select public.office_document_action($1,0,'submit')",[doc]),/Selesaikan/)
  await db.exec('reset role; set role service_role')
  await db.query('select public.office_drive_finish($1,$2,$3)',[one,doc,actor])
  await reserve(two,1,one)
  await db.query('select public.office_drive_finish($1,$2,$3)',[two,doc,actor])
  await db.query('select public.office_drive_archive($1,$2,$3,true)',[one,doc,actor])
  await db.exec('reset role; set role authenticated')
  const rows=(await db.query<{id:string;version:number;archived_at:string|null}>('select id,version,archived_at from public.attachments order by version')).rows
  assert.equal(rows.length,2);assert.equal(rows[0].archived_at,null);assert.ok(rows[1].archived_at);assert.equal(rows[1].version,2)
  await assert.rejects(db.query('select * from office_private.attachment_objects'),/permission denied/)
  await db.query("select public.office_document_action($1,0,'submit')",[doc])
  assert.equal((await db.query<{ok:boolean}>('select public.office_attachment_gate($1,true) ok',[doc])).rows[0].ok,false)
  const backup=(await db.query<{id:string}>('select public.office_backup_create() id')).rows[0].id
  const verified=(await db.query<{counts:Record<string,number>}>('select public.office_backup_verify($1) counts',[backup])).rows[0].counts
  assert.equal(verified['public.documents'],1);assert.equal(verified['public.attachments'],2)
  assert.ok((await db.query<{verified_at:string}>('select verified_at from public.office_backup_list() where id=$1',[backup])).rows[0].verified_at)
  await db.exec('reset role')
  await db.exec(await readFile(new URL('../supabase/migrations/20261222170000_stage06_sources.sql',import.meta.url),'utf8'))
  await db.exec('set role authenticated')
  await db.query("select public.office_legacy_source_save('director','demo_folder_123')")
  assert.equal((await db.query<{folder_id:string}>("select folder_id from public.office_legacy_sources() where category_id='director'")).rows[0].folder_id,'demo_folder_123')
  await assert.rejects(db.query('select * from office_private.legacy_drive_sources'),/permission denied/)
  await db.query('select public.office_backup_verify($1)',[backup])
  const nextBackup=(await db.query<{id:string}>('select public.office_backup_create() id')).rows[0].id
  assert.equal((await db.query<{counts:Record<string,number>}>('select public.office_backup_verify($1) counts',[nextBackup])).rows[0].counts['office_private.legacy_drive_sources'],1)
  await assert.rejects(db.query('delete from public.audit_events'),/permission denied/)
  await assert.rejects(db.query('select * from office_private.metadata_backups'),/permission denied/)
  await db.exec('reset role');await db.query("update public.profiles set role_id='staff' where id=$1",[actor]);await db.exec('set role authenticated')
  await assert.rejects(db.query('select public.office_legacy_sources()'),/Akses administrator/)
  await assert.rejects(db.query('select public.office_backup_create()'),/Akses administrator/)
  await assert.rejects(db.query('select public.office_backup_verify($1)',[backup]),/Akses administrator/)
 }finally{await db.close()}
})

test('Gateway uses one provider folder ID across concurrent creation and WIB year rollover',async()=>{
 const entry=new URL('../api/drive.mjs',import.meta.url).href
 const {yearWib,ensureFolder,sessionUrl}=await import(entry)
 assert.equal(yearWib(new Date('2026-12-31T16:59:59Z')),'2026')
 assert.equal(yearWib(new Date('2026-12-31T17:00:00Z')),'2027')
 assert.throws(()=>sessionUrl('https://evil.example/upload/drive/v3/files'))
 let candidate=0,claimed='',actual:string|null=null,creates=0
 const db={rpc:async(_name:string,args:{p_candidate:string})=>({data:claimed||(claimed=args.p_candidate),error:null})}
 const original=globalThis.fetch
 globalThis.fetch=(async(input:RequestInfo|URL,options?:RequestInit)=>{
  const url=String(input)
  if(url.includes('/generateIds'))return Response.json({ids:['candidate-'+(++candidate)]})
  if(url.includes('fields=id,name,mimeType,size'))return actual?Response.json({id:actual,mimeType:'application/vnd.google-apps.folder',parents:['parent']}):new Response(null,{status:404})
  if(options?.method==='POST'){
   if(actual)return new Response(null,{status:409})
   actual=JSON.parse(String(options.body)).id;creates++
   return Response.json({id:actual,mimeType:'application/vnd.google-apps.folder',parents:['parent']})
  }
  throw Error('Unexpected test request')
 }) as typeof fetch
 try{const ids=await Promise.all([ensureFolder(db,'synthetic','year:outgoing:2027','2027','parent'),ensureFolder(db,'synthetic','year:outgoing:2027','2027','parent')]);assert.equal(ids[0],ids[1]);assert.equal(creates,1)}finally{globalThis.fetch=original}
})



