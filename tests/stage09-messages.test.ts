import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import {PGlite} from '@electric-sql/pglite'

test('message sandbox and external claim preserve staging, recipient mode and idempotency',async()=>{
  const db=new PGlite()
  const admin='86000000-0000-4000-8000-000000000001',staff='86000000-0000-4000-8000-000000000002'
  const email='86000000-0000-4000-8000-000000000010',wa='86000000-0000-4000-8000-000000000011',external='86000000-0000-4000-8000-000000000012'
  const dir=new URL('../supabase/migrations/',import.meta.url)
  try{
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;`)
    for(const name of (await readdir(dir)).sort().filter(name=>name.endsWith('.sql')))await db.exec(await readFile(new URL(name,dir),'utf8'))
    for(const [id,role] of [[admin,'administrator'],[staff,'staff']]){
      await db.query('insert into auth.users values($1)',[id])
      await db.query("insert into public.profiles(id,role_id,division_id,display_name,active) select $1,$2,id,'Uji pemberitahuan DEMO',true from public.divisions where code='program'",[id,role])
    }
    async function as(id:string){
      await db.exec('reset role')
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])
      await db.exec('set role authenticated')
    }
    const simulate=(id:string,channel:string,body='Pesan fiktif')=>db.query('select public.office_message_demo_send($1,$2,$3,$4)',[id,channel,'Cek DEMO',body])
    const claim=()=>db.query<{claimed:boolean}>('select public.office_message_external_claim($1,$2,$3) claimed',[external,admin,'email'])
    await as(admin)
    await simulate(email,'email')
    await simulate(email,'email')
    await simulate(wa,'whatsapp')
    await assert.rejects(simulate(email,'email','Isi berbeda'),/ID pesan/)
    await assert.rejects(claim(),/permission denied/)
    assert.equal((await db.query("select id from public.office_message_demo where status='received_demo'")).rows.length,2)
    await as(staff)
    await assert.rejects(simulate(wa,'whatsapp'),/Akses pemberitahuan/)
    assert.equal((await db.query('select id from public.office_message_demo')).rows.length,0)
    await db.exec('reset role; set role service_role')
    assert.equal((await claim()).rows[0].claimed,true)
    assert.equal((await claim()).rows[0].claimed,false)
    await db.query('select public.office_message_external_result($1,false)',[external])
    await as(admin)
    assert.equal((await db.query("select id from public.office_message_demo where status='unknown' and mode='external'")).rows.length,1)
    await db.exec("reset role; update office_private.release_state set environment='production',writes_enabled=false;")
    await as(admin)
    await assert.rejects(simulate(email,'email'),/staging aktif/)
  }finally{await db.close()}
})
