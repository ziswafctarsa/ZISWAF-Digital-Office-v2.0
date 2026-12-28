import {test} from 'node:test'
import assert from 'node:assert/strict'
import {canonicalDate,historicalCalendarDate,driveFileId,parseSheet,reconcile} from '../src/lib/migration.ts'

const categories=[{id:'outgoing',label:'Surat Keluar',number_family:'03'},{id:'director',label:'Surat Direktur',number_family:'02'}]
const types=[{category_id:'outgoing',code:'surat-dinas',label:'Surat Dinas',active:true},{category_id:'director',code:'sk-direktur',label:'SK Direktur',active:true}]
const header='Register,Jenis,Nomor,Perihal,Pihak,Tanggal,Lampiran\n'
test('dry-run preserves historical numbers and quarantines conflicting duplicates',()=>{
 const one=parseSheet('a',header+'Surat Keluar,Surat Dinas,03.002/XII/2026,"Halo, dunia",A,22/12/2026,\nSurat Direktur,SK Direktur,02.013/XII/2026,SK,A,2026-12-22,\n')
 const two=parseSheet('b',header+'Surat Keluar,Surat Dinas,03.002/XII/2026,"Halo, dunia",A,22/12/2026,\nSurat Direktur,SK Direktur,02.013/XII/2026,Beda,A,2026-12-22,\n')
 const result=reconcile([one,two],categories,types,[])
 assert.deepEqual(result.rows.map(r=>r.outcome),['ready','exception','duplicate','exception'])
 assert.equal(result.rows[0].number,'03.002/XII/2026');assert.equal(result.rows[0].subject,'Halo, dunia')
 assert.deepEqual(result.highWater,{'03/2026':2})
})
test('dry-run flags invalid rows and reconciles existing document without writing',()=>{
 const one=parseSheet('a',header+'Surat Keluar,Surat Dinas,03.002/XII/2026,Halo,A,2026-12-22,\nSurat Keluar,Surat Dinas,03.004/XII/2026,Invalid,A,2026-02-30,https://example.com\n')
 const existing=[{category_id:'outgoing',number:'03.002/XII/2026',subject:'Halo',party:'A',document_date:'2026-12-22'}]
 assert.deepEqual(reconcile([one],categories,types,existing).rows.map(r=>r.outcome),['duplicate','exception'])
 assert.equal(canonicalDate('29/02/2024'),'2024-02-29');assert.equal(canonicalDate('29/02/2025'),'')
 assert.equal(driveFileId('https://drive.google.com/file/d/abcdefghijk/view'),'abcdefghijk')
 assert.equal(driveFileId('https://drive.google.com.evil.org/file/d/abcdefghijk/view'),'')
 assert.throws(()=>parseSheet('bad','a,b\n"bad,b'))
 assert.equal(parseSheet('semi','Nomor;Perihal\n001;"a\nb"').rows[0][1],'a\nb')
 assert.equal(parseSheet('clipboard','Nomor\tPerihal\n001\tSurat "contoh" dengan tanda kutip').rows[0][1],'Surat "contoh" dengan tanda kutip')
})
test('legacy register tabs map headers without a register column',()=>{
 const sheet=parseSheet('Workbook - SuratKeluar','id\tjenis\tnomor\ttanggal\tperihal\tkepada\tlampiran\tberkasUrl\n1\tSurat Dinas\t03.050/DEMO\t22/12/2026\tHalo\tA\t1 lembar\thttps://drive.google.com/file/d/abcdefghijk/view')
 assert.equal(sheet.defaultCategory,'outgoing');assert.equal(sheet.mapping.attachment,7)
 const result=reconcile([sheet],categories,types,[]);assert.equal(result.rows[0].outcome,'ready');assert.equal(result.rows[0].driveId,'abcdefghijk')
})
test('legacy PKS uses approved PPP mapping and preserves anomalous dates and source row identity',()=>{
 const sheet=parseSheet('SuratKontraktual','id,jenis,nomor,tanggal,perihal,pihak\n\nA,PKS,04.001/DEMO,2026-12-22,Kerja sama,Mitra\nB,PKS,04.002/DEMO,1905-12-22,Kerja sama,Mitra\n')
 const cats=[{id:'contract',label:'Surat Kontraktual',number_family:'04'}]
 const typs=[{category_id:'contract',code:'ppp',label:'PPP',active:true}]
 const rows=reconcile([sheet],cats,typs,[]).rows
 assert.equal(rows[0].type,'ppp');assert.equal(rows[0].sourceType,'PKS');assert.equal(rows[0].row,3);assert.equal(rows[0].sourceId,'A');assert.equal(rows[0].outcome,'ready')
 assert.equal(rows[1].rawDate,'1905-12-22');assert.equal(rows[1].outcome,'exception')
})

test('historical dates display spreadsheet serials without changing canonical migration parsing',()=>{
 assert.equal(historicalCalendarDate('46379.0'),'2026-12-23')
 assert.equal(historicalCalendarDate('46379.5'),'2026-12-23')
 assert.equal(historicalCalendarDate('23/12/2026'),'2026-12-23')
 assert.equal(historicalCalendarDate('2026-12-23'),'2026-12-23')
 assert.equal(historicalCalendarDate('2026-02-30'),'')
 assert.equal(historicalCalendarDate('2026'),'')
 assert.equal(historicalCalendarDate(''),'')
 assert.equal(canonicalDate('46379.0'),'')
})
