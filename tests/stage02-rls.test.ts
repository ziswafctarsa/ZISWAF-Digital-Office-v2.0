import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import {PGlite} from '@electric-sql/pglite'

const ids={admin:'00000000-0000-4000-8000-000000000001',secretariat:'00000000-0000-4000-8000-000000000002',staff:'00000000-0000-4000-8000-000000000003',other:'00000000-0000-4000-8000-000000000004',reviewer:'00000000-0000-4000-8000-000000000005',inactive:'00000000-0000-4000-8000-000000000006',unassigned:'00000000-0000-4000-8000-000000000007'}
const docs={secretariat:'10000000-0000-4000-8000-000000000001',program:'10000000-0000-4000-8000-000000000002',restricted:'10000000-0000-4000-8000-000000000003'}

test('Stage 02 migration enforces RLS, protected master data and negative direct queries',async()=>{
 const db=new PGlite()
 try{
  // Minimal Supabase role/auth.uid contract for local PostgreSQL tests; live Auth follows staging smoke tests.
  await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;`)
  const directory=new URL('../supabase/migrations/',import.meta.url)
  const files=(await readdir(directory)).filter(x=>x.endsWith('_stage02_foundation.sql'))
  assert.equal(files.length,1)
  await db.exec(await readFile(new URL(files[0],directory),'utf8'))
  for(const id of Object.values(ids))await db.query('insert into auth.users values ($1)',[id])
  for(const [id,role,division,active] of [[ids.admin,'administrator','secretariat',true],[ids.secretariat,'secretariat','secretariat',true],[ids.staff,'staff','program',true],[ids.other,'staff','secretariat',true],[ids.reviewer,'reviewer','program',true],[ids.inactive,'staff','program',false]]){
   await db.query('insert into public.profiles(id,display_name,role_id,division_id,active) select $1,$2,$3,id,$4 from public.divisions where code=$5',[id,role,role,active,division])
  }
  for(const [id,subject,owner,division,classification] of [[docs.secretariat,'DEMO sekretariat',ids.secretariat,'secretariat','internal'],[docs.program,'DEMO program',ids.staff,'program','internal'],[docs.restricted,'DEMO restricted',ids.staff,'program','restricted']]){
   await db.query(`insert into public.documents(id,category_id,type_code,division_id,created_by,number,subject,party,document_date,classification) select $1,'outgoing','surat-dinas',id,$2,$3,$4,'Fiktif','2026-12-21',$5 from public.divisions where code=$6`,[id,owner,'DEMO-'+id.slice(-1),subject,classification,division])
  }
  await db.query('insert into public.attachments(document_id,filename,size_bytes) values($1,$2,123)',[docs.restricted,'dummy.pdf'])
  await db.query('insert into public.document_access(document_id,profile_id,granted_by) values($1,$2,$3)',[docs.restricted,ids.reviewer,ids.admin])
  await db.query(`insert into public.zakat_receipts(id,created_by,division_id,number,receipt_date,period,muzaki_name) select '20000000-0000-4000-8000-000000000001',$1,id,'DEMO-ZAKAT-01','2026-12-21','Desember','Fiktif' from public.divisions where code='program'`,[ids.staff])
  await db.exec(`insert into public.zakat_receipt_items(receipt_id,position,object,description,channel,amount_rupiah) values('20000000-0000-4000-8000-000000000001',1,'Zakat','Fiktif','Tunai',1000)`)
  const as=async(id:string,role='authenticated')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role '+role)}
  const subjects=async()=> (await db.query<{subject:string}>('select subject from public.documents order by subject')).rows.map(row=>row.subject)
  const count=async(table:string)=>Number((await db.query<{n:number}>(`select count(*)::int n from public.${table}`)).rows[0].n)
  await as('','anon');await assert.rejects(db.query('select * from public.documents'),/permission denied/)
  await as(ids.unassigned);assert.deepEqual(await subjects(),[]);assert.equal(await count('document_categories'),0)
  await as(ids.inactive);assert.deepEqual(await subjects(),[]);assert.equal(await count('profiles'),0)
  await as(ids.admin);assert.deepEqual(await subjects(),['DEMO program','DEMO restricted','DEMO sekretariat']);assert.equal(await count('profiles'),6);assert.equal(await count('document_templates'),18);assert.equal(await count('zakat_receipts'),1)
  await as(ids.secretariat);assert.deepEqual(await subjects(),['DEMO program','DEMO sekretariat']);assert.equal(await count('attachments'),0);assert.equal(await count('zakat_receipts'),0)
  await as(ids.staff);assert.deepEqual(await subjects(),['DEMO program','DEMO restricted']);assert.equal(await count('zakat_receipt_items'),1);assert.equal(await count('profiles'),1)
  await as(ids.other);assert.deepEqual(await subjects(),['DEMO sekretariat']);assert.equal(await count('zakat_receipt_items'),0)
  await as(ids.reviewer);assert.deepEqual(await subjects(),['DEMO program','DEMO restricted']);assert.equal(await count('audit_events'),2)
  await assert.rejects(db.query('update public.profiles set role_id=$1 where id=$2',['administrator',ids.reviewer]),/permission denied/)
  await assert.rejects(db.query('update public.documents set status=$1 where id=$2',['approved',docs.program]),/permission denied/)
  await assert.rejects(db.query('delete from public.audit_events'),/permission denied/)
  await assert.rejects(db.query('select * from office_private.attachment_objects'),/permission denied/)
  await db.exec('reset role');await assert.rejects(db.query('update public.documents set number=$1 where id=$2',['02.100/PRODUCTION',docs.program]),/check constraint/)
  await assert.rejects(db.query('insert into public.attachments(document_id,filename,size_bytes) values($1,$2,50000001)',[docs.program,'large.pdf']),/check constraint/)
  const seed=await readFile(new URL('../supabase/seed/staging_demo.sql',import.meta.url),'utf8')
  await db.exec(seed);await db.exec(seed)
  assert.equal(await count('documents'),8)
 }finally{await db.close()}
})
