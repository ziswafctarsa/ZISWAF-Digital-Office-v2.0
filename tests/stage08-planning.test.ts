import assert from 'node:assert/strict'
import {readdir,readFile} from 'node:fs/promises'
import {test} from 'node:test'
import {PGlite} from '@electric-sql/pglite'
import {offsetDay, weekStart, wibDay, wibInput, wibTimestamp} from '../src/domain/officeCalendar.ts'

test('weekly agenda uses Monday and WIB at UTC day and year boundaries',()=>{
  assert.equal(wibDay(new Date('2026-12-31T17:00:00Z')), '2027-01-01')
  assert.equal(weekStart('2027-01-03'),'2026-12-28')
  assert.equal(offsetDay('2026-12-28',7),'2027-01-04')
  assert.equal(wibTimestamp('2027-01-01T00:00'),'2026-12-31T17:00:00.000Z')
  assert.equal(wibInput('2026-12-31T17:00:00.000Z'),'2027-01-01T00:00')
})

test('tasks and agenda enforce scope, transitions, revisions, and production freeze',async()=>{
  const db=new PGlite()
  const uid=(n:number)=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0')
  const admin=uid(1), leader=uid(2), assignee=uid(3), other=uid(4), colleague=uid(5)
  const task=uid(10), teamAgenda=uid(11), personalAgenda=uid(12)
  const migrationPath=new URL('../supabase/migrations/',import.meta.url)
  const moduleMigration='20261227110000_stage08_tasks_agenda.sql'
  try{
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to anon,authenticated;
      grant execute on function auth.uid() to anon,authenticated;
    `)
    for(const name of (await readdir(migrationPath)).sort().filter(n=>n.endsWith('.sql')&&n<moduleMigration)){
      await db.exec(await readFile(new URL(name,migrationPath),'utf8'))
    }
    for(const [id,role,division] of [
      [admin,'administrator','secretariat'],[leader,'leadership','program'],
      [assignee,'staff','program'],[other,'staff','secretariat'],[colleague,'staff','program'],
    ]){
      await db.query('insert into auth.users values($1)',[id])
      await db.query('insert into public.profiles(id,display_name,role_id,division_id,active) select $1,$2,$2,id,true from public.divisions where code=$3',[id,role,division])
    }
    async function as(id:string){
      await db.exec('reset role')
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id])
      await db.exec('set role authenticated')
    }
    const saveTask=(id:string,who:string,rev:number|null=null)=>db.query('select public.office_task_save($1,$2,$3,$4,$5,$6,$7)',[id,rev,'Tugas DEMO','Catatan DEMO',who,'2027-01-04','high'])
    const status=(id:string,rev:number,state:string)=>db.query('select public.office_task_status($1,$2,$3)',[id,rev,state])
    const meeting=(id:string,visibility:string,ending='2027-01-04T03:00:00Z')=>db.query('select public.office_agenda_save($1,null,$2,$3,$4,$5,$6,$7)',[id,'Agenda DEMO','','Ruang DEMO','2027-01-04T02:00:00Z',ending,visibility])
    const cancel=(id:string,rev:number)=>db.query('select public.office_agenda_cancel($1,$2)',[id,rev])
    const tasks=()=>db.query<{id:string;status:string;completed_at:Date|null}>('select id,status,completed_at from public.office_tasks')
    const agenda=()=>db.query<{id:string;cancelled_at:Date|null}>('select id,cancelled_at from public.office_agenda')

    await as(admin)
    const before=(await db.query<{id:string}>('select public.office_backup_create() id')).rows[0].id
    await db.exec('reset role')
    await db.exec(await readFile(new URL(moduleMigration,migrationPath),'utf8'))
    await as(leader)
    await saveTask(task,assignee)
    await meeting(teamAgenda,'division')
    await meeting(personalAgenda,'private')
    await assert.rejects(meeting(uid(13),'division','2027-01-04T01:00:00Z'),/setelah waktu mulai/)
    await as(assignee)
    assert.deepEqual((await tasks()).rows.map(row=>row.id),[task])
    assert.deepEqual((await agenda()).rows.map(row=>row.id),[teamAgenda])
    await assert.rejects(saveTask(uid(14),colleague),/Penanggung jawab/)
    await assert.rejects(saveTask(task,assignee,1),/Akses tugas/)
    await assert.rejects(cancel(teamAgenda,1),/Akses agenda/)
    await assert.rejects(db.query("update public.office_tasks set title='ubah langsung'"),/permission denied/)
    await status(task,1,'in_progress')
    await assert.rejects(status(task,1,'completed'),/berubah/)
    await status(task,2,'completed')
    assert.ok((await tasks()).rows[0].completed_at)
    await assert.rejects(status(task,3,'open'),/pembuat/)
    await as(colleague)
    assert.equal((await tasks()).rows.length,0)
    assert.deepEqual((await agenda()).rows.map(row=>row.id),[teamAgenda])
    await as(other)
    assert.equal((await agenda()).rows.length,0)
    await db.exec("reset role; update office_private.release_state set writes_enabled=false,environment='production';")
    await as(leader)
    await assert.rejects(status(task,3,'open'),/freeze/)
    await assert.rejects(cancel(teamAgenda,1),/freeze/)
    await assert.rejects(meeting(uid(15),'division'),/freeze/)
    await db.exec("reset role; update office_private.release_state set writes_enabled=true,environment='staging';")
    await as(leader)
    await status(task,3,'open')
    assert.equal((await tasks()).rows[0].completed_at,null)
    await cancel(teamAgenda,1)
    assert.ok((await agenda()).rows.find(row=>row.id===teamAgenda)?.cancelled_at)
    await as(admin)
    const verify=(id:string)=>db.query<{counts:Record<string,number>}>('select public.office_backup_verify($1) counts',[id])
    assert.equal((await verify(before)).rows[0].counts['public.office_tasks'],undefined)
    const backup=(await db.query<{id:string}>('select public.office_backup_create() id')).rows[0].id
    assert.equal((await verify(backup)).rows[0].counts['public.office_agenda'],2)
  }finally{await db.close()}
})
