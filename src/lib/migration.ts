export const migrationFields = ['category','type','number','subject','party','date','attachment'] as const
export type MigrationField = typeof migrationFields[number]
export type Mapping = Record<MigrationField,number>
export type Sheet = { name:string; headers:string[]; rows:string[][]; rowNumbers:number[]; mapping:Mapping; defaultCategory:string; defaultType:string }
export type Category = { id:string; label:string; number_family:string }
export type DocumentType = { category_id:string; code:string; label:string; active:boolean }
export type Existing = { category_id:string; number:string|null; subject:string; party:string; document_date:string }
export type MigrationRow = { source:string; row:number; sourceId:string; sourceType:string; rawDate:string; category:string; type:string; number:string; subject:string; party:string; date:string; attachment:string; driveId:string; outcome:'ready'|'duplicate'|'exception'; reason:string }

const aliases:Record<MigrationField,string[]> = {
 category:['kategori','register','kategori surat','jenis register','category'],
 type:['jenis','jenis surat','jenisdokumen','tipe','type'], number:['nomor','nomor surat','no surat','nomor dokumen','number','agenda'],
 subject:['perihal','hal','judul','subject','tujuan'], party:['pihak','pengirim','dari','penerima','kepada','pengirim penerima','party','instansi'],
 date:['tanggal','tanggal surat','tgl surat','tglsurat','date','tglterima'], attachment:['berkasurl','link drive','link','url','tautan','file','attachment','lampiran']
}
const norm=(value:string)=>value.normalize('NFKC').trim().toLowerCase().replace(/[\s/_-]+/g,' ')
const numberKey=(value:string)=>value.normalize('NFKC').trim().toUpperCase().replace(/\s+/g,'')
export function parseSheet(name:string,csv:string):Sheet {
 const content=csv.replace(/^\uFEFF/,'')
 const first=content.split(/\r?\n/,1)[0]
 const delimiter=([',',';','\t'] as const).reduce((a,b)=>first.split(b).length>first.split(a).length?b:a,',')
 const rows:string[][]=[],rowNumbers:number[]=[];let row:string[]=[],cell='',quoted=false,closed=false,record=0
 const field=()=>{row.push(cell);cell='';closed=false}
 const next=()=>{field();record++;if(row.some(value=>value.trim())){rows.push(row);rowNumbers.push(record)}row=[]}
 for(let index=0;index<content.length;index++){
  const c=content[index]
  if(quoted){if(c==='"'){if(content[index+1]==='"'){cell+='"';index++}else{quoted=false;closed=true}}else cell+=c;continue}
  if(c==='"'&&!cell&&!closed){quoted=true;continue}
  if(c===delimiter){field();continue}
  if(c==='\r'||c==='\n'){if(c==='\r'&&content[index+1]==='\n')index++;next();continue}
  if(delimiter!=='\t'&&(closed||c==='"'))throw Error('Format kutip CSV tidak valid.')
  if(delimiter==='\t')closed=false
  cell+=c
 }
 if(quoted)throw Error('Kutip CSV belum ditutup.')
 if(cell||row.length||closed)next()
 const headers=rows.shift()?.map(value=>value.trim())||[]
 rowNumbers.shift()
 if(!headers.length||headers.length<2)throw Error('CSV perlu header dan setidaknya dua kolom.')
 if(rows.some(r=>r.length!==headers.length))throw Error('Jumlah kolom CSV tidak konsisten.')
 const mapping=Object.fromEntries(migrationFields.map(key=>[key,aliases[key].map(alias=>headers.findIndex(h=>norm(h)===alias)).find(i=>i>=0)??-1])) as Mapping
 const sourceName=norm(name).replace(/\s/g,'')
 const defaultCategory=Object.entries({suratmasuk:'incoming',suratkeluar:'outgoing',suratdirektur:'director',suratkontraktual:'contract',proposalbantuan:'proposal'}).find(([key])=>sourceName.includes(key))?.[1]||''
 return {name,headers,rows,rowNumbers,mapping,defaultCategory,defaultType:''}
}
export function canonicalDate(input:string){
 const match=input.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)||input.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/)
 if(!match)return ''
 const [year,month,day]=match[1].length===4?[match[1],match[2],match[3]]:[match[3],match[2],match[1]]
 const value=`${year}-${month.padStart(2,'0')}-${day.padStart(2,'0')}`
 const date=new Date(value+'T00:00:00Z')
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value?value:''
}
export function historicalCalendarDate(input:string){
 const value=input.trim()
 const formatted=canonicalDate(value)
 if(formatted)return formatted
 if(!/^\d+(?:\.\d+)?$/.test(value))return ''
 const days=Math.floor(Number(value))
 // Historical registers use the 1900 spreadsheet date system and track current-era records.
 if(days<36526||days>2958465)return ''
 return new Date(Date.UTC(1899,11,30)+days*86400000).toISOString().slice(0,10)
}
export function driveFileId(input:string){
 if(!input)return ''
 try{const url=new URL(input);if(url.protocol!=='https:'||!['drive.google.com','docs.google.com'].includes(url.hostname))return ''
 const id=url.pathname.match(/\/d\/([\w-]+)(?:\/|$)/)?.[1]||url.searchParams.get('id')||''
 return /^[\w-]{10,150}$/.test(id)?id:''}catch{return ''}
}
const same=(a:MigrationRow,b:MigrationRow)=>[a.category,a.type,norm(a.subject),norm(a.party),a.date,a.driveId].join('\0')===[b.category,b.type,norm(b.subject),norm(b.party),b.date,b.driveId].join('\0')
export function reconcile(sheets:Sheet[],categories:Category[],types:DocumentType[],existing:Existing[]){
 const rows:MigrationRow[]=[]
 for(const sheet of sheets)for(const [index,values] of sheet.rows.entries()){
  const get=(field:MigrationField)=>values[sheet.mapping[field]]?.trim()||''
  const category=categories.find(c=>[c.id,c.label].some(value=>norm(value)===norm(get('category')||sheet.defaultCategory)))
  const rawType=get('type')||values[sheet.headers.findIndex(h=>aliases.type.includes(norm(h)))]?.trim()||''
  const sourceType=norm(get('type')||sheet.defaultType)
  const typeKey=category?.id==='contract'&&['pks','perjanjian kerja sama','perjanjian kerjasama'].includes(sourceType)?'ppp':sourceType
  const type=types.find(t=>t.active&&t.category_id===category?.id&&[t.code,t.label].some(value=>norm(value)===typeKey))
  const number=get('number'),subject=get('subject'),party=get('party'),rawDate=get('date'),date=canonicalDate(rawDate),attachment=get('attachment'),driveId=driveFileId(attachment)
  const family=number.match(/^(02|03|04)\./)?.[1]
  const issues=[!category&&'Register belum dipetakan',!type&&'Jenis surat belum dipetakan',!number&&'Nomor kosong',!subject&&'Perihal kosong',!party&&'Pihak kosong',!date&&'Tanggal tidak valid',date&&date<'2000-01-01'&&'Tanggal sebelum 2000; periksa konversi sumber',family&&category&&['02','03','04'].includes(category.number_family)&&family!==category.number_family&&'Keluarga nomor berbeda dari register',attachment&&!driveId&&'Tautan Drive tidak valid'].filter(Boolean)
  rows.push({source:sheet.name,row:sheet.rowNumbers[index],sourceId:values[sheet.headers.findIndex(h=>norm(h)==='id')]?.trim()||'',sourceType:rawType,rawDate,category:category?.id||get('category'),type:type?.code||get('type'),number,subject,party,date,attachment,driveId,outcome:issues.length?'exception':'ready',reason:issues.join('; ')||((typeKey==='ppp'&&sourceType!==typeKey)?'PKS historis dipetakan ke PPP':'')})
 }
 const groups=new Map<string,MigrationRow[]>()
 for(const row of rows){if(!row.number)continue;const key=numberKey(row.number);const group=groups.get(key)||[];group.push(row);groups.set(key,group)}
 const current=new Map(existing.filter(row=>row.number).map(row=>[numberKey(row.number!),row]))
 for(const [key,group] of groups){
  const first=group[0],prior=current.get(key)
  if(group.length>1&&(group.some(row=>row.outcome==='exception')||group.some(row=>!same(row,first)))){
   for(const row of group){row.outcome='exception';row.reason=[row.reason,'Nomor sama dengan isi berbeda'].filter(Boolean).join('; ')}
  }else if(prior){
   for(const row of group){if(row.outcome==='exception')continue;const matches=prior.category_id===row.category&&norm(prior.subject)===norm(row.subject)&&norm(prior.party)===norm(row.party)&&prior.document_date===row.date;row.outcome=matches?'duplicate':'exception';row.reason=matches?'Sudah ada di staging; cek lampiran':'Nomor sudah dipakai dengan isi berbeda'}
  }else for(const row of group.slice(1)){if(row.outcome==='ready'){row.outcome='duplicate';row.reason='Duplikat identik lintas baris/sumber'}}
 }
 const highWater:Record<string,number>={}
 for(const row of rows){if(row.outcome==='exception')continue;const family=categories.find(c=>c.id===row.category)?.number_family;const match=row.number.match(/^(02|03|04)\.(\d+)(?:\/|$)/);if(match&&match[1]===family){const key=`${match[1]}/${row.date.slice(0,4)}`;const sequence=Number(match[2]);if(Number.isSafeInteger(sequence))highWater[key]=Math.max(highWater[key]||0,sequence)}}
 return {rows,highWater}
}
