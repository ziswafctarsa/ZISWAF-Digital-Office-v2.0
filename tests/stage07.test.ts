import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import {PGlite} from '@electric-sql/pglite'

test('release freeze, archive import idempotency and cumulative numbering are enforced by PostgreSQL',async()=>{
 const db=new PGlite()
 const actor='00000000-0000-4000-8000-000000000001',staff='00000000-0000-4000-8000-000000000002',batch='10000000-0000-4000-8000-000000000001',doc='20000000-0000-4000-8000-000000000001'
 try{
  await db.exec("create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;")
  const folder=new URL('../supabase/migrations/',import.meta.url)
  for(const name of (await readdir(folder)).sort())if(name.endsWith('.sql'))await db.exec(await readFile(new URL(name,folder),'utf8'))
  for(const [id,role] of [[actor,'administrator'],[staff,'staff']]){
   await db.query('insert into auth.users values($1)',[id]);await db.query('insert into public.profiles(id,display_name,role_id,division_id,active) select $1,$2,$2,id,true from public.divisions limit 1',[id,role])
  }
  const row={source_key:'demo:one',source_name:'DEMO',record_kind:'document',category_id:'outgoing',original_number:'03.002',subject:'Contoh',party:'',raw:{nomor:'03.002'},attachments:[],flags:['Pihak belum tercatat']}
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[actor]);await db.exec('set role authenticated')
  const put=(item:unknown)=>db.query<{result:{processed:number;changed:number}}>('select public.office_archive_import($1,$2::jsonb) result',[batch,JSON.stringify([item])])
  await assert.rejects(put({...row,source_key:'workbook:actual'}),/Staging hanya/)
  assert.equal((await put(row)).rows[0].result.changed,1)
  assert.equal((await put(row)).rows[0].result.changed,0)
  await assert.rejects(db.query('update public.historical_archive set subject=\'x\''),/permission denied/)
  const demoReceipt='30000000-0000-4000-8000-000000000001', officialReceipt='30000000-0000-4000-8000-000000000002'
  const receipt={date:'2026-12-23',name:'Muzaki DEMO',period:'Desember 2026',address:'Contoh',contact:'demo@example.invalid',amil:'Amil DEMO',words:'Tiga puluh ribu rupiah',
   items:[{object:'Zakat',description:'Zakat pertama',via:'Transfer',amount:'10000'},{object:'Zakat',description:'Zakat kedua',via:'Tunai',amount:'20000'}]}
  const issue=(id:string,data=receipt)=>db.query('select public.office_issue_zakat_receipt($1,$2::jsonb)',[id,JSON.stringify(data)])
  await assert.rejects(issue(demoReceipt,{...receipt,items:[{...receipt.items[0],amount:'0'}]}),/jumlah zakat/)
  await issue(demoReceipt)
  await issue(demoReceipt)
  assert.deepEqual((await db.query('select number from public.zakat_receipts where id=$1',[demoReceipt])).rows,[{number:'DEMO-05.001/ZISWAF-CTARSA/XII/2026'}])
  assert.equal((await db.query('select position from public.zakat_receipt_items where receipt_id=$1',[demoReceipt])).rows.length,2)
  await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[staff]);await db.exec('set role authenticated')
  assert.equal((await db.query('select * from public.historical_archive')).rows.length,0)
  await assert.rejects(put(row),/administrator/)
  await assert.rejects(issue(officialReceipt),/administrator/)
  const cancel=(id:string,reason:string)=>db.query('select public.office_cancel_zakat_receipt($1,$2)',[id,reason])
  await assert.rejects(cancel(demoReceipt,'Uji pembatalan'),/administrator/)
  await assert.rejects(db.query('select public.office_zakat_receipt_last_number()'),/administrator/)
  assert.equal((await db.query('select id from public.zakat_receipts')).rows.length,0)
  await db.exec('reset role');await db.exec("update office_private.release_state set environment='production',writes_enabled=false; insert into office_private.document_counters values ('03',0,468);")
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[actor]);await db.exec('set role authenticated')
  const currentRelease=()=>db.query<{release:{environment:string;writes_enabled:boolean;secretariat_modules_ready:boolean}}>('select public.office_release_status() release')
  assert.equal((await currentRelease()).rows[0].release.secretariat_modules_ready,true)
  assert.equal((await currentRelease()).rows[0].release.writes_enabled,false)
  await db.exec('reset role; begin; alter table public.office_document_monitoring rename to office_document_monitoring_test; set local role authenticated;')
  assert.equal((await currentRelease()).rows[0].release.secretariat_modules_ready,false)
  await db.exec('rollback; set role authenticated;')
  assert.equal((await put({...row,source_key:'workbook:actual'})).rows[0].result.changed,1)
  const draft={category_id:'outgoing',type_code:'surat-dinas',subject:'DEMO',party:'Mitra fiktif',document_date:'2026-12-23',classification:'internal',note:''}
  const save=()=>db.query('select public.office_save_document($1,null,$2::jsonb)',[doc,JSON.stringify(draft)])
  await assert.rejects(save(),/freeze/)
  await assert.rejects(issue(officialReceipt),/freeze/)
  await assert.rejects(cancel(demoReceipt,'Uji pembatalan'),/freeze/)
  await db.exec('reset role');await db.exec('update office_private.release_state set writes_enabled=true');await db.exec('set role authenticated')
  await assert.rejects(issue(officialReceipt),/Nomor terakhir/)
  await db.exec("reset role; insert into office_private.document_counters values ('05',0,273); set role authenticated;")
  const lastNumber=()=>db.query<{number:string}>('select public.office_zakat_receipt_last_number() number')
  assert.equal((await lastNumber()).rows[0].number,'05.273')
  await issue(officialReceipt)
  await issue(officialReceipt)
  assert.deepEqual((await db.query('select number from public.zakat_receipts where id=$1',[officialReceipt])).rows,[{number:'05.274/ZISWAF-CTARSA/XII/2026'}])
  await assert.rejects(cancel(officialReceipt,'  '),/alasan/)
  await cancel(officialReceipt,'Salah nama pada uji')
  await cancel(officialReceipt,'Tidak mengganti alasan asli')
  assert.deepEqual((await db.query('select number,cancelled_by,cancellation_reason from public.zakat_receipts where id=$1',[officialReceipt])).rows,[{
   number:'05.274/ZISWAF-CTARSA/XII/2026',cancelled_by:actor,cancellation_reason:'Salah nama pada uji',
  }])
  assert.equal((await lastNumber()).rows[0].number,'05.274/ZISWAF-CTARSA/XII/2026')
  await issue('30000000-0000-4000-8000-000000000003')
  assert.equal((await lastNumber()).rows[0].number,'05.275/ZISWAF-CTARSA/XII/2026')
  await save();await db.query("select public.office_document_action($1,0,'submit')",[doc]);const approved=await db.query<{number:string}>("select number from public.office_document_action($1,1,'approve')",[doc]);assert.match(approved.rows[0].number,/^03\.469\/ZISWAF-CTARSA\//)
  const snapshot=(await db.query<{id:string}>('select public.office_backup_create() id')).rows[0].id
  const counts=(await db.query<{counts:Record<string,number>}>('select public.office_backup_verify($1) counts',[snapshot])).rows[0].counts;assert.equal(counts['public.historical_archive'],2)
 }finally{await db.close()}
})
