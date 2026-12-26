import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import {PGlite} from '@electric-sql/pglite'

test('minutes inherit agenda visibility, protect drafts and revisions, and honor freeze',async()=>{
  const db=new PGlite()
  const owner='82000000-0000-4000-8000-000000000001', colleague='82000000-0000-4000-8000-000000000002'
  const outsider='82000000-0000-4000-8000-000000000003', meeting='82000000-0000-4000-8000-000000000010'
  const path=new URL('../supabase/migrations/',import.meta.url)
  try{
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to anon,authenticated;
      grant execute on function auth.uid() to anon,authenticated;`)
    for(const name of (await readdir(path)).sort().filter(name=>name.endsWith('.sql')))await db.exec(await readFile(new URL(name,path),'utf8'))
    for(const [id,division] of [[owner,'program'],[colleague,'program'],[outsider,'secretariat']]){
      await db.query('insert into auth.users values($1)',[id])
      await db.query("insert into public.profiles(id,role_id,division_id,display_name,active) select $1,'staff',id,'Uji DEMO',true from public.divisions where code=$2",[id,division])
    }
    async function as(id:string){
      await db.exec('reset role')
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])
      await db.exec('set role authenticated')
    }
    const save=(revision:number|null,action:string,attendees='Peserta DEMO')=>db.query(
      'select public.office_meeting_minutes_save($1,$2,$3,$4,$5,$6,$7)',
      [meeting,revision,attendees,'Pembahasan DEMO','Keputusan DEMO','Tindak lanjut DEMO',action])
    const read=()=>db.query<{status:string;revision:number;decisions:string}>('select status,revision,decisions from public.office_meeting_minutes')
    await as(owner)
    await db.query("select public.office_agenda_save($1,null,'Rapat DEMO','','','2027-01-05 09:00+07','2027-01-05 10:00+07','division')",[meeting])
    await assert.rejects(save(null,'finalize',''),/Isi peserta/)
    await save(null,'save')
    await as(colleague)
    assert.equal((await read()).rows.length,0)
    await assert.rejects(save(1,'finalize'),/Akses notulen/)
    await as(owner)
    await assert.rejects(save(null,'finalize'),/Notulen berubah/)
    await save(1,'finalize')
    await assert.rejects(save(2,'save'),/Buka kembali/)
    await as(colleague)
    assert.equal((await read()).rows[0].status,'final')
    await as(outsider)
    assert.equal((await read()).rows.length,0)
    await db.exec("reset role; update office_private.release_state set writes_enabled=false,environment='production';")
    await as(owner)
    await assert.rejects(save(2,'reopen'),/freeze/)
    await db.exec("reset role; update office_private.release_state set writes_enabled=true,environment='staging';")
    await as(owner)
    await save(2,'reopen')
    assert.equal((await read()).rows[0].decisions,'Keputusan DEMO')
    await as(colleague)
    assert.equal((await read()).rows.length,0)
    await as(owner)
    await db.query('select public.office_agenda_cancel($1,1)',[meeting])
    await assert.rejects(save(3,'finalize'),/dibatalkan/)
  }finally{await db.close()}
})
