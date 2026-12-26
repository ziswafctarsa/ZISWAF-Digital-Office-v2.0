import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import {PGlite} from '@electric-sql/pglite'

test('contact visibility, revisions, archive, backup and freeze are enforced',async()=>{
  const db=new PGlite()
  const owner='83000000-0000-4000-8000-000000000001', colleague='83000000-0000-4000-8000-000000000002'
  const outsider='83000000-0000-4000-8000-000000000003', admin='83000000-0000-4000-8000-000000000004'
  const contact='83000000-0000-4000-8000-000000000010'
  const path=new URL('../supabase/migrations/',import.meta.url)
  try{
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;`)
    for(const name of (await readdir(path)).sort().filter(name=>name.endsWith('.sql')))await db.exec(await readFile(new URL(name,path),'utf8'))
    for(const [id,division,role] of [[owner,'program','staff'],[colleague,'program','staff'],[outsider,'secretariat','staff'],[admin,'secretariat','administrator']]){
      await db.query('insert into auth.users values($1)',[id])
      await db.query("insert into public.profiles(id,role_id,division_id,display_name,active) select $1,$3,id,'Uji DEMO',true from public.divisions where code=$2",[id,division,role])
    }
    async function as(id:string){
      await db.exec('reset role')
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])
      await db.exec('set role authenticated')
    }
    const change=(revision:number|null,action:string,visibility='private')=>db.query(
      'select public.office_contact_change($1,$2,$3,$4::jsonb)',
      [contact,revision,action,JSON.stringify({display_name:'Kontak DEMO',organization:'Organisasi Fiktif',category:'mitra',email:'demo@example.invalid',visibility})])
    const rows=()=>db.query<{search_text:string;archived_at:Date|null}>('select search_text,archived_at from public.office_contacts')
    await as(owner)
    await change(null,'save')
    await as(colleague)
    assert.equal((await rows()).rows.length,0)
    await as(owner)
    await change(1,'save','division')
    await assert.rejects(change(1,'archive'),/Kontak berubah/)
    await as(colleague)
    assert.match((await rows()).rows[0].search_text,/Organisasi Fiktif/)
    await assert.rejects(change(2,'archive'),/Akses kontak ditolak/)
    await assert.rejects(db.query("update public.office_contacts set display_name='ubah'"),/permission denied/)
    await as(outsider)
    assert.equal((await rows()).rows.length,0)
    await as(owner)
    await change(2,'archive')
    assert.ok((await rows()).rows[0].archived_at)
    await assert.rejects(change(3,'save'),/Pulihkan/)
    await change(3,'restore')
    assert.equal((await rows()).rows[0].archived_at,null)
    await as(admin)
    const backup=(await db.query<{id:string}>('select public.office_backup_create() id')).rows[0].id
    const verified=await db.query<{counts:Record<string,number>}>('select public.office_backup_verify($1) counts',[backup])
    assert.equal(verified.rows[0].counts['public.office_contacts'],1)
    await db.exec("reset role; update office_private.release_state set writes_enabled=false,environment='production';")
    await as(owner)
    await assert.rejects(change(4,'archive'),/freeze/)
  }finally{await db.close()}
})
