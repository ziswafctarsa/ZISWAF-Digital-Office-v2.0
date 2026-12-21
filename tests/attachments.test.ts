import test from 'node:test'
import assert from 'node:assert/strict'
import { addAttachmentFiles, attachmentPreviewKind, getAttachmentFile, removeAttachmentFile } from '../src/features/attachments.ts'

test('local attachment contents are associated with their record and can be replaced or removed',()=>{
 const first=new File(['first'],'photo.jpeg',{type:'image/jpeg'})
 const second=new File(['replacement'],'photo.jpeg',{type:'image/jpeg'})
 const original={files:['Contoh dokumen.pdf']}
 const added=addAttachmentFiles(original,[first]).record
 assert.equal(getAttachmentFile(added,'photo.jpeg'),first)
 assert.equal(getAttachmentFile(added,'Contoh dokumen.pdf'),undefined)
 const replacement=addAttachmentFiles(added,[second]).record
 assert.equal(getAttachmentFile(replacement,'photo.jpeg'),second)
 assert.equal(replacement.files.filter(name=>name==='photo.jpeg').length,1)
 const removed=removeAttachmentFile(replacement,'photo.jpeg')
 assert.equal(getAttachmentFile(removed,'photo.jpeg'),undefined)
 assert.deepEqual(removed.files,['Contoh dokumen.pdf'])
 assert.equal(getAttachmentFile(added,'photo.jpeg'),first)
})

test('preview identifies images, PDF, text and unsupported downloads without unsafe HTML embedding',()=>{
 assert.equal(attachmentPreviewKind({name:'foto.jpeg',type:'image/jpeg'}),'image')
 assert.equal(attachmentPreviewKind({name:'scan.pdf',type:''}),'pdf')
 assert.equal(attachmentPreviewKind({name:'letter.txt',type:'text/plain'}),'text')
 assert.equal(attachmentPreviewKind({name:'file.docx',type:'application/octet-stream'}),'download')
 assert.equal(attachmentPreviewKind({name:'markup.html',type:'text/html'}),'download')
 assert.equal(addAttachmentFiles({files:[]},[new File([],'empty.pdf')]).rejected,1)
})
