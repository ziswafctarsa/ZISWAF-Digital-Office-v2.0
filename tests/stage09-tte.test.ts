import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import {PGlite} from '@electric-sql/pglite'

test('TTE simulation checks signer, forces DEMO, prevents stale decisions and respects freeze',async()=>{
  const db=new PGlite()
  const admin='85000000-0000-4000-8000-000000000001', signer='85000000-0000-4000-8000-000000000002'
  const doc='85000000-0000-4000-8000-000000000010', draft='85000000-0000-4000-8000-000000000011'
  const req='85000000-0000-4000-8000-000000000012', req2='85000000-0000-4000-8000-000000000013'
  const dir=new URL('../supabase/migrations/',import.meta.url)
  try{
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;`)
    for(const name of (await readdir(dir)).sort().filter(name=>name.endsWith('.sql')))await db.exec(await readFile(new URL(name,dir),'utf8'))
    for(const [id,role] of [[admin,'administrator'],[signer,'leadership']]){
      await db.query('insert into auth.users values($1)',[id])
      await db.query("insert into public.profiles(id,role_id,division_id,display_name,active) select $1,$2,id,'Uji TTE DEMO',true from public.divisions where code='program'",[id,role])
    }
    for(const [id,n,status] of [[doc,'DEMO-03.880','approved'],[draft,null,'draft']]){
      await db.query(`insert into public.documents(id,category_id,type_code,division_id,created_by,number,subject,party,document_date,classification,status)
        select $1,'outgoing','surat-dinas',id,$2,$3,'TTE DEMO','Pihak fiktif','2026-12-27','restricted',$4 from public.divisions where code='program'`,[id,admin,n,status])
    }
    async function as(id:string){
      await db.exec('reset role')
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])
      await db.exec('set role authenticated')
    }
    const request=(id:string,target:string)=>db.query('select public.office_tte_demo_request($1,$2,$3)',[id,target,signer])
    const decide=(id:string,action:string,note='')=>db.query('select public.office_tte_demo_decide($1,$2,$3)',[id,action,note])
    await as(admin)
    await assert.rejects(request(req,draft),/DEMO yang telah disetujui/)
    await request(req,doc)
    await request(req,doc)
    await assert.rejects(request(req2,doc),/unique constraint/)
    await assert.rejects(decide(req,'approved_demo'),/penandatangan yang ditunjuk/)
    await as(signer)
    await assert.rejects(decide(req,'rejected'),/alasan/)
    await decide(req,'approved_demo')
    await assert.rejects(decide(req,'rejected','Uji'),/sudah diputuskan/)
    await as(admin)
    await request(req2,doc)
    await db.exec('reset role')
    await db.query('update public.documents set revision=revision+1 where id=$1',[doc])
    await as(signer)
    await assert.rejects(decide(req2,'approved_demo'),/Dokumen berubah/)
    await db.exec("reset role; update office_private.release_state set environment='production',writes_enabled=false;")
    await as(admin)
    await assert.rejects(decide(req2,'cancelled'),/staging aktif/)
  }finally{await db.close()}
})
