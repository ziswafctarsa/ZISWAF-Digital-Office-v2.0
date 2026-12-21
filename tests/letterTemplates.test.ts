import test from 'node:test'
import assert from 'node:assert/strict'
import { letterTemplates, generateLetterBody, newLetterFields, getLetterTemplate, createTemplateRichBody, templateDefaultFormatting } from '../src/features/letterTemplates.ts'
import { types, templates } from '../src/features/demo.ts'
import { letterHeader, letterTable, signatureColumns } from '../src/features/letterLayout.ts'

test('all existing letter templates are retained and map to valid register types',()=>{
 assert.equal(new Set(letterTemplates.map(item=>item.id)).size,letterTemplates.length)
 for(const title of templates)assert.ok(letterTemplates.some(item=>item.title===title),title)
 for(const item of letterTemplates)assert.ok(types[item.category].includes(item.type),item.title)
})

test('each generated letter uses entered context without unresolved placeholders',()=>{
 for(const item of letterTemplates){
  const fields={...newLetterFields(item.id),activity:'Program Contoh',schedule:'21 Desember 2026',location:'Ruang Demo',details:'Rincian Fiktif',recipient:'Mitra Demo',extras:Object.fromEntries((item.extraFields||[]).map(field=>[field.key,'Isian Demo']))}
  const body=generateLetterBody(item.id,fields)
  for(const value of [fields.activity,fields.schedule,fields.location,fields.details])assert.ok(body.toLowerCase().includes(value.toLowerCase()),item.title+' '+value)
  assert.doesNotMatch(body,/\[[^\]]+\]/)
  assert.match(fields.documentDate,/^\d{4}-\d{2}-\d{2}$/)
 }
})

test('empty context remains visibly unfinished for draft review',()=>{
 const fields=newLetterFields('undangan')
 assert.match(generateLetterBody('undangan',fields),/\[Agenda rapat\]/)
})

test('catalog reflects approved ZISWAF document type changes',()=>{
 assert.equal(letterTemplates.length,18)
 assert.ok(letterTemplates.some(item=>item.id==='ppp'&&item.type==='PPP'))
 assert.ok(letterTemplates.some(item=>item.id==='memo'&&item.type==='Memo Internal'))
 assert.ok(!letterTemplates.some(item=>['mou','pks','instruksi'].includes(item.id)))
 assert.deepEqual(types.director,['SK Direktur'])
 assert.deepEqual(types.contract,['PPP','SPK'])
 assert.equal(getLetterTemplate('pks').id,'ppp')
 assert.equal(getLetterTemplate('instruksi').id,'sk-direktur')
})

test('formal reference templates expose correct document structures',()=>{
 const make=(id:string)=>({templateId:id,fields:{...newLetterFields(id),subject:'Program Contoh',recipient:'Mitra Demo',extras:{taskPeople:'Petugas Demo | Jabatan Demo'}},body:'Draf contoh',alignment:'left' as const})
 const decision=letterHeader(make('sk-direktur'),'DEMO')
 assert.ok(decision.some(p=>p.text==='KEPUTUSAN DIREKTUR'))
 assert.ok(decision.some(p=>p.text==='TENTANG'))
 assert.ok(!decision.some(p=>p.text==='Kepada Yth.'))
 assert.deepEqual(letterTable(make('tugas'))?.headers,['NO','NAMA','JABATAN'])
 assert.deepEqual(letterTable(make('tugas'))?.rows,[['1','Petugas Demo','Jabatan Demo']])
 assert.deepEqual(signatureColumns(make('ppp')).map(column=>column.label),['PIHAK PERTAMA','PIHAK KEDUA'])
 assert.deepEqual(signatureColumns(make('memo')).map(column=>column.label),['Disetujui','Diperiksa','Disusun'])
})

test('decision and article headings follow the reference alignment',()=>{
 const sk=generateLetterBody('sk-direktur',newLetterFields('sk-direktur'))
 assert.ok(sk.includes('**MEMUTUSKAN:**'))
 const skRich=createTemplateRichBody('sk-direktur',sk,templateDefaultFormatting('sk-direktur'))
 assert.equal(skRich.find(p=>p.runs.map(r=>r.text).join('')==='MEMUTUSKAN:')?.format.alignment,'center')
 const ppp=generateLetterBody('ppp',newLetterFields('ppp'))
 assert.match(ppp,/\*\*Pasal 1\*\*\n\*\*MAKSUD DAN TUJUAN\*\*/)
})

test('invitation reference includes date, time, agenda, optional meeting credentials and centered signature',()=>{
 const fields={...newLetterFields('undangan'),recipient:'Tim Demo',activity:'Rapat Demo',schedule:'Pukul 09.00 WIB',location:'Ruang Demo',details:'Koordinasi program',extras:{meetingDate:'Senin, 21 Desember 2026',meetingId:'ID DEMO',attachments:'1 berkas'}}
 const body=generateLetterBody('undangan',fields)
 assert.match(body,/Hari\/ Tanggal/)
 assert.match(body,/Meeting ID\t: ID DEMO/)
 assert.doesNotMatch(body,/Passcode/)
 const draft={templateId:'undangan',fields,body,alignment:'left' as const,formatting:templateDefaultFormatting('undangan')}
 const header=letterHeader(draft,'DEMO')
 assert.ok(header.some(p=>p.text.includes('Lamp.')&&p.text.includes('1 berkas')))
 assert.ok(header.some(p=>p.text.startsWith('Hal')))
 assert.equal(draft.formatting.signatureAlignment,'center')
 assert.match(signatureColumns(draft)[0].label,/ZISWAF CTARSA/)
})
