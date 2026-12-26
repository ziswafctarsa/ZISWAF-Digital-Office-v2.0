import assert from 'node:assert/strict'
import {readdir, readFile} from 'node:fs/promises'
import {test} from 'node:test'
import {PGlite} from '@electric-sql/pglite'

test('forwarding stays scoped, records the chain, and honors freeze and older snapshots', async () => {
  const db = new PGlite()
  const uid = (n: number) => '70000000-0000-4000-8000-' + String(n).padStart(12, '0')
  const admin = uid(1), first = uid(2), second = uid(3), outsider = uid(4), crossDivision = uid(5)
  const document = uid(10), root = uid(11), child = uid(12)
  const migrationPath = new URL('../supabase/migrations/', import.meta.url)
  const stage08 = '20261227100000_stage08_dispositions.sql'
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role;
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to anon,authenticated;
      grant execute on function auth.uid() to anon,authenticated;
    `)
    for (const name of (await readdir(migrationPath)).sort().filter(n => n.endsWith('.sql') && n < stage08)) {
      await db.exec(await readFile(new URL(name, migrationPath), 'utf8'))
    }
    for (const [id, role, division, name] of [
      [admin, 'administrator', 'secretariat', 'Admin DEMO'],
      [first, 'staff', 'program', 'Penerima DEMO'],
      [second, 'staff', 'program', 'Pelaksana DEMO'],
      [outsider, 'staff', 'program', 'Staf lain DEMO'],
      [crossDivision, 'staff', 'secretariat', 'Unit lain DEMO'],
    ]) {
      await db.query('insert into auth.users values($1)', [id])
      await db.query('insert into public.profiles(id,role_id,division_id,display_name,active) select $1,$2,id,$4,true from public.divisions where code=$3', [id, role, division, name])
    }
    async function as(id: string) {
      await db.exec('reset role')
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id])
      await db.exec('set role authenticated')
    }
    const finalise = (id: string, recipient: string) => db.query('select public.office_disposition($1,$2,$3,$4,true)', [id, document, recipient, ''])
    const forward = (id: string, parent: string, recipient: string) => db.query('select public.office_disposition_forward($1,$2,$3,$4)', [id, parent, recipient, 'Teruskan DEMO'])
    const thread = () => db.query<{id: string; parent_id: string | null; sender_name: string; state: string; open_children: number}>('select * from public.office_disposition_thread($1)', [document])

    await as(admin)
    const draft = {category_id:'outgoing',type_code:'surat-dinas',subject:'Draf DEMO',party:'Fiktif',document_date:'2026-12-26',classification:'restricted',note:''}
    await db.query('select public.office_save_document($1,null,$2::jsonb)', [document, JSON.stringify(draft)])
    await db.query('select public.office_disposition($1,$2,$3,$4,false)', [root, document, first, 'Awal DEMO'])
    const previous = (await db.query<{id: string}>('select public.office_backup_create() id')).rows[0].id
    await db.exec('reset role')
    await db.exec(await readFile(new URL(stage08, migrationPath), 'utf8'))

    await as(outsider)
    assert.equal((await thread()).rows.length, 0)
    await assert.rejects(forward(child, root, second), /Akses disposisi ditolak/)
    await as(first)
    const targets = (await db.query<{id: string}>('select id from public.office_disposition_forward_targets($1)', [root])).rows.map(row => row.id)
    assert.deepEqual(new Set(targets), new Set([second, outsider]))
    await assert.rejects(forward(child, root, crossDivision), /Penerima terusan tidak tersedia/)
    await assert.rejects(forward(child, root, admin), /Penerima terusan tidak tersedia/)
    await forward(child, root, second)
    await forward(child, root, second)
    assert.equal((await thread()).rows.length, 2)
    await assert.rejects(finalise(root, first), /terusan terlebih dahulu/)
    await as(second)
    assert.deepEqual((await thread()).rows.map(row => row.id), [child])
    assert.equal((await thread()).rows[0].sender_name, 'Penerima DEMO')
    await assert.rejects(forward(uid(13), child, first), /Penerima terusan tidak tersedia/)
    await db.exec("reset role; update office_private.release_state set environment='production',writes_enabled=false;")
    await as(second)
    await assert.rejects(forward(uid(13), child, outsider), /freeze/)
    await assert.rejects(finalise(child, second), /freeze/)
    await db.exec("reset role; update office_private.release_state set environment='staging',writes_enabled=true;")
    await as(second)
    await finalise(child, second)
    await as(first)
    await finalise(root, first)
    await as(admin)
    const records = (await thread()).rows
    assert.equal(records.find(row => row.id === child)?.parent_id, root)
    assert.equal(records.filter(row => row.state === 'completed').length, 2)
    const audit = await db.query("select event from public.audit_events where event='disposition.forwarded'")
    assert.equal(audit.rows.length, 1)
    const verified = await db.query<{counts: Record<string, number>}>('select public.office_backup_verify($1) counts', [previous])
    assert.equal(verified.rows[0].counts['public.dispositions'], 1)
    const updated = (await db.query<{id: string}>('select public.office_backup_create() id')).rows[0].id
    const checked = await db.query<{counts: Record<string, number>}>('select public.office_backup_verify($1) counts', [updated])
    assert.equal(checked.rows[0].counts['office_private.disposition_links'], 1)
  } finally {
    await db.close()
  }
})
