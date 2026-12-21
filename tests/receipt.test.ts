import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {inflateSync} from 'node:zlib'
import {unzipSync,strFromU8} from 'fflate'
import {amountWords,LAST_RECEIPT_NUMBER,nextReceiptNumber,receiptItems,receiptTotal,type Receipt} from '../src/features/receipt.ts'
import {createReceiptPdf,createReceiptWord} from '../src/features/receiptExport.ts'
test('receipt numbering resumes from the supplied seed and amount words are automatic',()=>{
 assert.equal(nextReceiptNumber(LAST_RECEIPT_NUMBER,'2026-12-21'),'DEMO-05.001/ZISWAF-CTARSA/XII/2026')
 assert.equal(nextReceiptNumber('DEMO-05.001/ZISWAF-CTARSA/XII/2026','2026-12-21'),'DEMO-05.002/ZISWAF-CTARSA/XII/2026')
 assert.equal(nextReceiptNumber('05.100/ZISWAF-CTARSA/XII/2026','2026-12-21'),'05.101/ZISWAF-CTARSA/XII/2026')
 assert.equal(amountWords(200000),'Dua ratus ribu rupiah')
 assert.equal(amountWords(1250000),'Satu juta dua ratus lima puluh ribu rupiah')
 assert.equal(amountWords(0),'')
})
test('receipt exports generate concrete PDF and editable Word documents',async()=>{
 const logo=await readFile(new URL('../public/brand/receipt-logo.png',import.meta.url))
 const original=globalThis.fetch
 globalThis.fetch=async()=>new Response(new Uint8Array(logo),{status:200})
 try{
  const receipt:Receipt={number:'05.999/ZISWAF-CTARSA/XII/2026',fields:{date:'2026-12-21',period:'Desember 2026',name:'Muzaki Fiktif',npwz:'',npwp:'',address:'Jakarta',contact:'contoh@example.test',object:'Zakat',description:'Zakat Fitrah',via:'Website',amount:'200000',words:'Dua ratus ribu rupiah',amil:'Petugas Fiktif',depositor:'Muzaki Fiktif'}}
  assert.equal(receiptItems(receipt.fields).length,1)
  assert.equal(receiptTotal(receipt.fields),200000)
  receipt.fields.items=[...receiptItems(receipt.fields),{object:'Zakat',description:'Zakat Maal',via:'Tunai',amount:'300000'}]
  assert.equal(receiptTotal(receipt.fields),500000)
  receipt.fields.words=amountWords(receiptTotal(receipt.fields))
  const pdf=await createReceiptPdf(receipt),word=await createReceiptWord(receipt)
  const pdfText=Buffer.from(await pdf.arrayBuffer()).toString('latin1')
  const streams=[...pdfText.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)].map(match=>{try{return inflateSync(Buffer.from(match[1],'latin1')).toString('latin1')}catch{return ''}}).join('\n')
  assert.ok(streams.includes('Zakat Fitrah')&&streams.includes('Zakat Maal')&&streams.includes('500.000'))
  assert.ok(streams.includes('pencucian uang.'))
  assert.equal([...pdfText.matchAll(/\/Type\s*\/Page\b/g)].length,1)
  const xml=strFromU8(unzipSync(new Uint8Array(await word.arrayBuffer()))['word/document.xml'])
  assert.ok(xml.includes('Zakat Fitrah')&&xml.includes('Zakat Maal')&&xml.includes('500.000'))
  for(const side of ['top','bottom','left','right'])assert.ok(xml.includes(`w:${side}="1134"`))
  assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0,5).toString(),'%PDF-')
  assert.equal(Buffer.from(await word.arrayBuffer()).subarray(0,2).toString(),'PK')
  assert.ok(pdf.size>1000&&word.size>1000)
 }finally{globalThis.fetch=original}
})
