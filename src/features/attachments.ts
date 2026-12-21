import { isUploadSizeWithinLimit } from '../domain/policy.ts'

export type AttachmentCollection={files:string[];attachmentFiles?:Record<string,File>}
export type AttachmentPreviewKind='image'|'pdf'|'text'|'download'

export function attachmentPreviewKind(file:Pick<File,'name'|'type'>):AttachmentPreviewKind {
 const mime=file.type.toLowerCase()
 const ext=file.name.split('.').at(-1)?.toLowerCase()
 if(['image/jpeg','image/png','image/gif','image/webp','image/bmp','image/avif','image/x-icon'].includes(mime))return 'image'
 if(mime==='application/pdf')return 'pdf'
 if(['text/plain','text/csv','text/markdown','application/json'].includes(mime))return 'text'
 if(!mime||mime==='application/octet-stream'){
  if(['jpg','jpeg','png','gif','webp','bmp','avif','ico'].includes(ext||''))return 'image'
  if(ext==='pdf')return 'pdf'
  if(['txt','csv','md','json','log'].includes(ext||''))return 'text'
 }
 return 'download'
}

export function addAttachmentFiles<T extends AttachmentCollection>(record:T,files:File[]):{record:T;rejected:number}{
 const valid=files.filter(file=>isUploadSizeWithinLimit(file.size))
 const attachmentFiles=Object.fromEntries([...Object.entries(record.attachmentFiles||{}),...valid.map(file=>[file.name,file] as const)])
 return {record:{...record,files:[...new Set([...record.files,...valid.map(file=>file.name)])],attachmentFiles},rejected:files.length-valid.length}
}

export function removeAttachmentFile<T extends AttachmentCollection>(record:T,name:string):T{
 const attachmentFiles={...record.attachmentFiles}
 delete attachmentFiles[name]
 return {...record,files:record.files.filter(file=>file!==name),attachmentFiles}
}

export function getAttachmentFile(record:AttachmentCollection,name:string):File|undefined{
 const files=record.attachmentFiles
 return files&&Object.hasOwn(files,name)?files[name]:undefined
}
