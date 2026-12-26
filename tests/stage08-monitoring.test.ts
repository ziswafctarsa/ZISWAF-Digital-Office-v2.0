import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import {PGlite} from '@electric-sql/pglite'

test('monitoring is scoped to its register and document access, with audit and freeze',async()=>{
  const db=new PGlite()
  const admin='84000000-0000-4000-8000-000000000001', assigned='84000000-0000-4000-8000-000000000002'
  const unassigned='84000000-0000-4000-8000-000000000003', outsider='84000000-0000-4000-8000-000000000004'
  const contract='84000000-0000-4000-8000-000000000010', proposal='84000000-0000-4000-8000-000000000011', other='84000000-0000-4000-8000-000000000012'
  const folder=new URL('../supabase/migrations/',import.meta.url)
  try{
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;`)
    for(const name of (await readdir(folder)).sort().filter(name=>name.endsWith('.sql')))await db.exec(await readFile(new URL(name,folder),'utf8'))
    for(const [id,role,division] of [[admin,'administrator','program'],[assigned,'staff','program'],[unassigned,'staff','program'],[outsider,'staff','secretariat']]){
      await db.query('insert into auth.users values($1)',[id])
      await db.query("insert into public.profiles(id,role_id,division_id,display_name,active) select $1,$2,id,'Uji DEMO',true from public.divisions where code=$3",[id,role,division])
    }
    for(const [id,category,person] of [[contract,'contract',assigned],[proposal,'proposal',null],[other,'outgoing',null]]){
      await db.query(`insert into public.documents(id,category_id,type_code,division_id,created_by,assigned_to,subject,party,document_date,classification)
        select $1,$2,(select code from public.document_types where category_id=$2 order by code limit 1),
        id,$3,$4,'Monitoring DEMO','Pihak DEMO','2026-12-27','internal' from public.divisions where code='program'`,
        [id,category,admin,person])
    }
    async function as(id:string){
      await db.exec('reset role')
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])
      await db.exec('set role authenticated')
    }
    const save=(id:string,revision:number|null,state='in_progress')=>db.query(
      'select public.office_monitoring_save($1,$2,$3,$4,$5)',[id,revision,state,'2027-01-15','Catatan DEMO'])
    await as(admin)
    await assert.rejects(save(other,null),/Register/)
    await save(contract,null)
    await save(proposal,null)
    await as(assigned)
    await save(contract,1,'completed')
    await assert.rejects(save(contract,1),/Monitoring berubah/)
    await as(unassigned)
    assert.equal((await db.query('select * from public.office_document_monitoring')).rows.length,2)
    await assert.rejects(save(contract,2),/Akses monitoring ditolak/)
    await as(outsider)
    assert.equal((await db.query('select * from public.office_document_monitoring')).rows.length,0)
    await assert.rejects(save(proposal,1),/Akses monitoring ditolak/)
    await as(admin)
    const audit=await db.query("select id from public.audit_events where event='monitoring.updated'")
    assert.equal(audit.rows.length,3)
    const snapshot=(await db.query<{id:string}>('select public.office_backup_create() id')).rows[0].id
    const restore=await db.query<{counts:Record<string,number>}>('select public.office_backup_verify($1) counts',[snapshot])
    assert.equal(restore.rows[0].counts['public.office_document_monitoring'],2)
    await db.exec("reset role; update office_private.release_state set environment='production',writes_enabled=false;")
    await as(admin)
    await assert.rejects(save(proposal,1),/freeze/)
  }finally{await db.close()}
})
