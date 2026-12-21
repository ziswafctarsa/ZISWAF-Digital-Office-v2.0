import test from 'node:test'
import assert from 'node:assert/strict'
import { alignColonRows, defaultLetterFormatting } from '../src/features/letterFormatting.ts'
import { layoutLetter, A4, signatureParagraphs, signatureValue, SIGNATURE_NAME_PLACEHOLDER } from '../src/features/letterLayout.ts'
import { newLetterFields, type LetterDraft } from '../src/features/letterTemplates.ts'

const draft:LetterDraft={templateId:'undangan',fields:{...newLetterFields('undangan'),recipient:'Tim fiktif'},body:'Waktu\t: 09.00 WIB\nTempat\t: Jakarta',alignment:'left',formatting:defaultLetterFormatting}
test('colon normalization aligns label/value rows and preserves normal prose',()=>{
 const body=alignColonRows('Waktu: 09.00 WIB\nTempat : Jakarta\nIni kalimat biasa. Lanjut: informasi')
 assert.equal(body,'Waktu\t: 09.00 WIB\nTempat\t: Jakarta\nIni kalimat biasa. Lanjut: informasi')
 assert.equal(alignColonRows(body),body)
})
test('tabular colon uses the same physical stop across lines',()=>{
 const pages=layoutLetter(draft,'DEMO-01',part=>part.text.length*2)
 const colons=pages[0].text.filter(run=>run.text===':')
 assert.equal(colons.length,5)
 assert.ok(colons.slice(0,3).every(run=>run.x===A4.left+14))
 assert.ok(colons.slice(3).every(run=>run.x===A4.left+35))
 const wide=layoutLetter({...draft,formatting:{...defaultLetterFormatting,tabStopCm:5}},'DEMO-01',part=>part.text.length*2)
 assert.ok(wide[0].text.filter(run=>run.text===':').slice(3).every(run=>run.x===A4.left+50))
})
test('long document lays out onto multiple A4 pages without dropping text',()=>{
 const text=Array.from({length:100},(_,i)=>'Detail'+i+' kegiatan fiktif.').join('\n')
 const pages=layoutLetter({...draft,body:text},'DEMO-01',part=>part.text.length*2)
 assert.ok(pages.length>1)
 const all=pages.flatMap(page=>page.text)
 assert.ok(all.some(run=>run.text==='Detail99'))
 assert.ok(all.every(run=>run.x>=A4.left&&run.y>=A4.top&&run.y<A4.height-A4.bottom))
})

test('mixed fonts and paragraph formatting remain local to the selected runs',()=>{
 const richBody=[
  {runs:[{text:'Tebal',font:'Times New Roman' as const,fontSize:18,bold:true},{text:' biasa',font:'Arial' as const,fontSize:11}],format:{alignment:'left' as const,lineSpacing:1.5,paragraphSpacing:0,indentLeftCm:1,indentRightCm:0,firstLineCm:0,tabStopCm:5}},
  {runs:[{text:'Paragraf berikut',font:'Arial' as const,fontSize:11}],format:{alignment:'left' as const,lineSpacing:1,paragraphSpacing:0,indentLeftCm:0,indentRightCm:0,firstLineCm:0,tabStopCm:3.5}}
 ]
 const runs=layoutLetter({...draft,richBody},'DEMO-01',part=>part.text.length*2).flatMap(page=>page.text)
 const bold=runs.find(run=>run.text==='Tebal')!
 const normal=runs.find(run=>run.text==='biasa')!
 const next=runs.find(run=>run.text==='Paragraf')!
 assert.equal(bold.fontSize,18);assert.equal(bold.font,'Times New Roman');assert.equal(bold.bold,true)
 assert.equal(normal.fontSize,11);assert.equal(normal.font,'Arial')
 assert.equal(bold.x,A4.left+10);assert.equal(next.x,A4.left)
})

test('signature selections preserve local formatting and do not persist placeholder names',()=>{
 const memo:LetterDraft={...draft,templateId:'memo',fields:{...newLetterFields('memo'),extras:{signer2:'Pemeriksa Demo',position2:'Manajer Demo'}}}
 const rich=signatureParagraphs(memo,1)
 rich[0].runs=[{text:'Pemeriksa',font:'Times New Roman',fontSize:16,bold:true},{text:' Demo',font:'Arial',fontSize:11}]
 const updated={...memo,signatureRich:{1:rich}}
 assert.equal(signatureParagraphs(updated,1)[0].runs[0].fontSize,16)
 const runs=layoutLetter(updated,'DEMO',part=>part.text.length*2).flatMap(page=>page.text)
 assert.ok(runs.some(run=>run.text==='Pemeriksa'&&run.font==='Times New Roman'&&run.fontSize===16))
 assert.equal(signatureValue(SIGNATURE_NAME_PLACEHOLDER,SIGNATURE_NAME_PLACEHOLDER),'')
 assert.notEqual(signatureParagraphs({...updated,fields:{...memo.fields,extras:{signer2:'Nama baru'}}},1)[0].runs[0].text,'Pemeriksa')
})

