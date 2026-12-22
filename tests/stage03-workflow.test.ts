import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {PGlite} from '@electric-sql/pglite'

test('Stage 03 workflow: drafts, permissions, rejection, disposition, unique numbers and archive',async()=>{
 const db=new PGlite()
 try{
  await db.exec("create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;")
  for(const file of ['20261221104721_stage02_foundation.sql','20261222103000_stage03_correspondence.sql'])await db.exec(await readFile(new URL('../supabase/migrations/'+file,import.meta.url),'utf8'))
  const admin='00000000-0000-4000-8000-000000000001',staff='00000000-0000-4000-8000-000000000002',other='00000000-0000-4000-8000-000000000003'
  for(const [id,role,division] of [[admin,'administrator','secretariat'],[staff,'staff','program'],[other,'staff','secretariat']]){
   await db.query('insert into auth.users values($1)',[id])
   await db.query('insert into public.profiles(id,display_name,role_id,division_id,active) select $1,$2,$2,id,true from public.divisions where code=$3',[id,role,division])
  }
  const as=async(id:string,role='authenticated')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role '+role)}
  const data={category_id:'outgoing',type_code:'surat-dinas',subject:'DEMO Uji',party:'Fiktif',document_date:'2026-12-22',classification:'restricted',note:'',template_id:'undangan',draft_content:{body:'Uji'}}
  const ids=['10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002']
  const save=(id:string,revision:number|null)=>db.query('select r.* from public.office_save_document($1,$2,$3) r',[id,revision,JSON.stringify(data)])
  const action=(id:string,revision:number,act:string)=>db.query<{revision:number;number:string;status:string}>('select r.* from public.office_document_action($1,$2,$3) r',[id,revision,act])
  await as('','anon');await assert.rejects(save(ids[0],null),/permission denied/)
  await as(staff); await save(ids[0],null);await assert.rejects(action(ids[0],0,'approve'),/Akses/)
  await save(ids[0],0);await assert.rejects(save(ids[0],0),/berubah/)
  await action(ids[0],1,'submit')
  await as(other);await assert.rejects(action(ids[0],2,'archive'),/Akses/)
  await as(admin);await action(ids[0],2,'reject')
  await as(staff);await action(ids[0],3,'submit');await save(ids[1],null);await action(ids[1],0,'submit')
  await as(admin);const results=await Promise.all([action(ids[0],4,'approve'),action(ids[1],1,'approve')])
  const numbers=results.map(r=>r.rows[0].number);assert.equal(new Set(numbers).size,2);assert.ok(numbers.every(n=>n.startsWith('DEMO-03.')))
  await assert.rejects(action(ids[0],4,'approve'),/berubah/)
  await action(ids[0],5,'archive');const restored=await action(ids[0],6,'restore');assert.equal(restored.rows[0].number,numbers[0])
  const disposition='20000000-0000-4000-8000-000000000001'
  await db.query('select public.office_disposition($1,$2,$3,$4,false)',[disposition,ids[0],other,'DEMO tindak lanjut'])
  await as(other);assert.equal((await db.query('select id from public.documents where id=$1',[ids[0]])).rows.length,1)
  await db.query('select public.office_disposition($1,$2,$3,$4,true)',[disposition,ids[0],other,''])
  await assert.rejects(db.query('update public.documents set number=null'),/permission denied/)
  await as(admin)
  for(const [index,category,type,family] of [[1,'incoming','undangan','SM'],[2,'director','sk-direktur','02'],[3,'contract','ppp','04'],[4,'proposal','pendidikan','PR']] as const){
   const id='30000000-0000-4000-8000-00000000000'+index
   const payload={...data,category_id:category,type_code:type,template_id:null}
   await db.query('select r.* from public.office_save_document($1,$2,$3) r',[id,null,JSON.stringify(payload)])
   await db.query('select r.* from public.office_save_document($1,$2,$3) r',[id,0,JSON.stringify({...payload,subject:'DEMO Revisi'})])
   await action(id,1,'submit')
   const issued=await action(id,2,'approve')
   assert.ok(issued.rows[0].number.startsWith('DEMO-'+family+'.001/'))
   await action(id,3,'archive')
   assert.equal((await action(id,4,'restore')).rows[0].status,'approved')
  }
 }finally{await db.close()}
})



