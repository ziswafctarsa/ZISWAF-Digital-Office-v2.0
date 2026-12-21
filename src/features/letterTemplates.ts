import type { DocumentCategoryId } from '../domain/policy'
import { defaultLetterFormatting, richBodyFromPlain, alignColonRows, type LetterFormatting, type LetterAlignment, type RichParagraph } from './letterFormatting.ts'

export type LetterFields = {
 recipient: string
 subject: string
 documentDate: string
 activity: string
 schedule: string
 location: string
 details: string
 signer: string
 position: string
 expires: string
 extras?:Record<string,string>
}

type Context = Pick<LetterFields, 'activity'|'schedule'|'location'|'details'|'recipient'|'subject'|'documentDate'|'signer'|'position'|'extras'>
export type TemplateField={key:string;label:string;placeholder?:string;multiline?:boolean;optional?:boolean}
export type TemplatePresentation='invitation'|'standard'|'decision'|'assignment'|'memo'|'agreement'|'work-order'
type Template = {
 id: string
 title: string
 category: Exclude<DocumentCategoryId, 'incoming'>
 type: string
 activityLabel: string
 detailsLabel: string
 presentation?:TemplatePresentation
 extraFields?:TemplateField[]
 generate: (fields: Context) => string
}

const closing = 'Demikian surat ini disampaikan. Atas perhatian dan kerja sama Bapak/Ibu, kami ucapkan terima kasih.'
const intro = 'Dengan hormat,'
const lines = (...paragraphs: string[]) => paragraphs.join('\n\n')
const schedule = (f: Context) => 'Waktu : '+f.schedule+'\nTempat : '+f.location

export const letterTemplates: Template[] = [
 {id:'undangan',title:'Undangan Rapat',category:'outgoing',type:'Surat Dinas',presentation:'invitation',activityLabel:'Agenda rapat',detailsLabel:'Latar belakang dan tujuan rapat',extraFields:[{key:'meetingDate',label:'Hari / tanggal rapat',placeholder:'Contoh: Senin, 21 Desember 2026'},{key:'attachments',label:'Lampiran',optional:true},{key:'meetingId',label:'Meeting ID (jika daring)',optional:true},{key:'meetingPasscode',label:'Passcode (jika daring)',optional:true}],generate:f=>lines('_Assalamu’alaikum Warahmatullahi Wabarakatuh_','Salam silaturrahim teriring doa, semoga Bapak/Ibu senantiasa dalam keadaan sehat dan lancar melaksanakan aktivitas sehari-hari. Aamiin.','Sehubungan dengan '+f.details+', kami bermaksud mengundang '+f.recipient+' untuk menghadiri rapat yang akan dilaksanakan pada:','Hari/ Tanggal : '+extra(f,'meetingDate','Hari dan tanggal rapat')+'\nWaktu : '+f.schedule+'\nAgenda : '+f.activity+'\nTempat : '+f.location+(f.extras?.meetingId?.trim()?'\nMeeting ID : '+f.extras.meetingId:'')+(f.extras?.meetingPasscode?.trim()?'\nPasscode : '+f.extras.meetingPasscode:''),'Besar harapan kami agar Bapak/Ibu berkenan hadir untuk bertukar gagasan demi memperkuat program ZISWAF CTARSA.','Demikian surat undangan ini kami sampaikan. Atas perhatian dan kerja sama Bapak/Ibu, kami ucapkan terima kasih.','_Wassalamu’alaikum Warahmatullahi Wabarakatuh_')},
 {id:'donasi',title:'Permohonan Donasi',category:'outgoing',type:'Surat Dinas',activityLabel:'Program yang didukung',detailsLabel:'Kebutuhan atau bentuk dukungan',generate:f=>lines(intro,'Dalam rangka pelaksanaan '+f.activity+', kami mengajukan permohonan dukungan donasi.', 'Rencana pelaksanaan : '+f.schedule+'\nLokasi : '+f.location+'\nKebutuhan : '+f.details,'Dukungan yang diberikan akan digunakan sesuai kebutuhan program. '+closing)},
 {id:'kerjasama',title:'Permohonan Kerjasama',category:'outgoing',type:'Surat Dinas',activityLabel:'Program kerja sama',detailsLabel:'Ruang lingkup yang diusulkan',generate:f=>lines(intro,'Kami bermaksud menjajaki kerja sama dalam pelaksanaan '+f.activity+'.','Rencana waktu : '+f.schedule+'\nLokasi : '+f.location+'\nRuang lingkup : '+f.details,'Kami berharap dapat membahas rencana ini bersama Bapak/Ibu. '+closing)},
 {id:'laporan',title:'Laporan Kegiatan',category:'outgoing',type:'Surat Dinas',activityLabel:'Nama kegiatan',detailsLabel:'Hasil kegiatan dan tindak lanjut',generate:f=>lines(intro,'Bersama surat ini kami menyampaikan laporan pelaksanaan '+f.activity+'.',schedule(f)+'\nHasil dan tindak lanjut : '+f.details,'Laporan ini disampaikan sebagai bahan evaluasi dan tindak lanjut. '+closing)},
 {id:'pemberitahuan',title:'Surat Pemberitahuan',category:'outgoing',type:'Surat Dinas',activityLabel:'Hal yang diberitahukan',detailsLabel:'Informasi penting',generate:f=>lines(intro,'Kami menyampaikan pemberitahuan mengenai '+f.activity+'.',schedule(f)+'\nKeterangan : '+f.details,closing)},
 {id:'terima-kasih',title:'Ucapan Terima Kasih',category:'outgoing',type:'Surat Dinas',activityLabel:'Kegiatan yang didukung',detailsLabel:'Bentuk kontribusi',generate:f=>lines(intro,'Kami menyampaikan apresiasi dan terima kasih atas dukungan Bapak/Ibu dalam '+f.activity+'.','Kontribusi '+f.details+' pada '+f.schedule+' di '+f.location+' sangat berarti bagi terlaksananya kegiatan tersebut.','Semoga kerja sama ini membawa manfaat yang berkelanjutan. Terima kasih atas kepercayaan Bapak/Ibu.')},
 {id:'keterangan',title:'Surat Keterangan',category:'outgoing',type:'Surat Dinas',activityLabel:'Hal yang diterangkan',detailsLabel:'Keterangan yang telah diverifikasi',generate:f=>lines('Yang bertanda tangan di bawah ini menerangkan hal berikut:', 'Keperluan : '+f.activity+'\nWaktu : '+f.schedule+'\nTempat : '+f.location+'\nKeterangan : '+f.details,'Surat keterangan ini dibuat untuk digunakan sebagaimana mestinya.')},
 {id:'tugas',title:'Surat Tugas',category:'outgoing',type:'Surat Tugas',presentation:'assignment',activityLabel:'Nama kegiatan / agenda',detailsLabel:'Rincian penugasan',extraFields:[{key:'taskPeople',label:'Daftar petugas (Nama | Jabatan)',placeholder:'Satu petugas per baris, contoh: Nama petugas | Jabatan',multiline:true}],generate:f=>lines('_Assalamu’alaikum Warahmatullahi Wabarakatuh_','Bersama surat ini kami Pengurus Lembaga Amil Zakat, Infak, Sedekah dan Wakaf (ZISWAF CTARSA) menyatakan surat tugas dengan agenda **'+f.activity+'** yang dilaksanakan di '+f.location+' pada '+f.schedule+'.','Rincian penugasan: '+f.details+'.','Penugasan diberikan kepada nama-nama di bawah ini:')},
 {id:'sip',title:'Surat Izin Prinsip',category:'outgoing',type:'SIP',activityLabel:'Rencana kegiatan',detailsLabel:'Ruang lingkup dan syarat izin',generate:f=>lines(intro,'Kami mengajukan permohonan izin prinsip untuk rencana '+f.activity+'.',schedule(f)+'\nRuang lingkup : '+f.details,'Pelaksanaan kegiatan akan mengikuti persetujuan dan ketentuan yang berlaku. '+closing)},
 {id:'sk',title:'Surat Keputusan',category:'outgoing',type:'SK',presentation:'decision',activityLabel:'Tentang penetapan',detailsLabel:'Isi keputusan / diktum utama',extraFields:decisionFields(),generate:f=>decision(f)},
 {id:'sk-direktur',title:'SK Direktur',category:'director',type:'SK Direktur',presentation:'decision',activityLabel:'Tentang penetapan',detailsLabel:'Isi keputusan / diktum utama',extraFields:decisionFields(),generate:f=>decision(f)},
 {id:'memo',title:'Memo Internal',category:'outgoing',type:'Memo Internal',presentation:'memo',activityLabel:'Pokok memo / proses yang diajukan',detailsLabel:'Uraian, pertimbangan dan kebutuhan',extraFields:[{key:'memoFrom',label:'Dari (pengirim memo)'},{key:'attachments',label:'Lampiran',optional:true},{key:'memoTable',label:'Tabel perbandingan (Spesifikasi | Jumlah | Penawaran | Keterangan)',placeholder:'Satu baris per item, pisahkan kolom dengan |',multiline:true,optional:true},{key:'signer2',label:'Nama pemeriksa'},{key:'position2',label:'Jabatan pemeriksa',optional:true},{key:'signer3',label:'Nama penyusun'},{key:'position3',label:'Jabatan penyusun',optional:true}],generate:f=>lines('Sehubungan dengan proses '+f.activity+', kami sampaikan informasi sebagai berikut.','Waktu : '+f.schedule+'\nLokasi : '+f.location,'Keterangan lain : '+f.details)},
 {id:'ppp',title:'Perjanjian Pelaksanaan Program (PPP)',category:'contract',type:'PPP',presentation:'agreement',activityLabel:'Nama program',detailsLabel:'Ruang lingkup dan tujuan program',extraFields:[{key:'partnerNumber',label:'Nomor pihak kedua',optional:true},{key:'party1Identity',label:'Identitas dan kewenangan pihak pertama',multiline:true},{key:'party2Identity',label:'Identitas dan kewenangan pihak kedua',multiline:true},{key:'rights',label:'Hak dan kewajiban para pihak',multiline:true},{key:'payment',label:'Pembiayaan dan tata cara pembayaran',multiline:true},{key:'terms',label:'Ketentuan penutup / penyelesaian perbedaan',multiline:true},{key:'signer2',label:'Nama penandatangan pihak kedua'},{key:'position2',label:'Jabatan pihak kedua'}],generate:f=>agreement(f)},
 {id:'spk',title:'Surat Perintah Kerja (SPK)',category:'contract',type:'SPK',presentation:'work-order',activityLabel:'Nama pekerjaan',detailsLabel:'Jenis dan lingkup pekerjaan',extraFields:[{key:'party1Identity',label:'Identitas pemberi tugas (nama, penanggung jawab, jabatan, alamat)',multiline:true},{key:'party2Identity',label:'Identitas penerima tugas (nama, alamat, jabatan)',multiline:true},{key:'value',label:'Nilai pekerjaan'},{key:'payment',label:'Cara pembayaran dan dokumen pendukung',multiline:true},{key:'terms',label:'Ketentuan serah terima dan keterlambatan',multiline:true},{key:'signer2',label:'Nama penerima tugas / penandatangan'},{key:'position2',label:'Jabatan penerima tugas'}],generate:f=>workOrder(f)},
 ...(['Pendidikan','Kemanusiaan','Kesehatan','Lainnya'] as const).map((kind):Template=>({id:'proposal-'+kind.toLowerCase(),title:'Proposal Bantuan '+kind,category:'proposal',type:kind==='Lainnya'?'Lainnya':'Bantuan '+kind,activityLabel:'Program bantuan',detailsLabel:'Sasaran, kebutuhan, anggaran dan hasil yang diharapkan',generate:f=>lines(intro,'Kami mengajukan usulan bantuan untuk '+f.activity+'.', 'Rencana waktu : '+f.schedule+'\nLokasi : '+f.location+'\nRincian usulan : '+f.details,'Kami berharap usulan ini dapat dipertimbangkan sesuai ketentuan dan proses verifikasi yang berlaku. '+closing)}))
]

function extra(f:Context,key:string,label:string){return f.extras?.[key]?.trim()||'['+label+']'}
function decisionFields():TemplateField[]{
 return [{key:'considerations',label:'Menimbang (dasar pertimbangan)',multiline:true},{key:'legalBasis',label:'Mengingat (dasar hukum / kebijakan terverifikasi)',multiline:true},{key:'attention',label:'Memperhatikan (usulan / dokumen pendukung)',multiline:true,optional:true},{key:'effective',label:'Tanggal berlaku / ketentuan perubahan'},{key:'hijriDate',label:'Tanggal Hijriah',optional:true},{key:'copies',label:'Tembusan, satu penerima per baris',multiline:true,optional:true}]
}
function decision(f:Context) {
 return lines('DIREKTUR LEMBAGA ZISWAF CTARSA,','Menimbang\t: '+extra(f,'considerations','Pertimbangan yang disetujui'),'Mengingat\t: '+extra(f,'legalBasis','Dasar hukum atau pedoman terverifikasi'),...(f.extras?.attention?.trim()?['Memperhatikan\t: '+f.extras.attention]:[]),'**MEMUTUSKAN:**','Menetapkan\t: KEPUTUSAN TENTANG '+f.activity.toUpperCase(),'KESATU\t: '+f.details,'KEDUA\t: Pelaksanaan pada '+f.schedule+' di '+f.location+'.','KETIGA\t: '+extra(f,'effective','Tanggal berlaku dan ketentuan perubahan'))
}
function agreement(f:Context) {
 return lines('Pada tanggal '+f.documentDate+', bertempat di '+f.location+', yang bertanda tangan di bawah ini:','1. Lembaga ZISWAF CTARSA, '+extra(f,'party1Identity','Identitas dan kewenangan pihak pertama')+', selanjutnya disebut PIHAK PERTAMA.','2. '+f.recipient+', '+extra(f,'party2Identity','Identitas dan kewenangan pihak kedua')+', selanjutnya disebut PIHAK KEDUA.','PIHAK PERTAMA dan PIHAK KEDUA, selanjutnya disebut PARA PIHAK, sepakat melaksanakan program '+f.activity+' dengan ketentuan berikut.','**Pasal 1**\n**MAKSUD DAN TUJUAN**','Pelaksanaan program '+f.activity+'.','**Pasal 2**\n**RUANG LINGKUP**',f.details,'**Pasal 3**\n**HAK DAN KEWAJIBAN**',extra(f,'rights','Hak dan kewajiban yang disepakati'),'**Pasal 4**\n**TATA CARA PEMBAYARAN**',extra(f,'payment','Pembiayaan dan cara pembayaran yang disepakati'),'**Pasal 5**\n**WAKTU PELAKSANAAN**',f.schedule+' di '+f.location+'.','**Pasal 6**\n**KETENTUAN PENUTUP**',extra(f,'terms','Ketentuan penutup yang disepakati'))
}
function workOrder(f:Context) {
 return lines('Sehubungan dengan hasil pembahasan mengenai pekerjaan '+f.activity+', kami:','PEMBERI TUGAS\t: '+extra(f,'party1Identity','Identitas pemberi tugas'),'PENERIMA TUGAS\t: '+f.recipient+' — '+extra(f,'party2Identity','Identitas penerima tugas'),'Untuk melaksanakan:','Pekerjaan\t: '+f.activity+'\nLokasi\t: '+f.location,'**JENIS DAN LINGKUP PEKERJAAN**',f.details,'**SYARAT-SYARAT PEKERJAAN**','1. Nilai pekerjaan: '+extra(f,'value','Nilai pekerjaan yang disepakati'),'2. Periode pelaksanaan: '+f.schedule,'3. Cara pembayaran: '+extra(f,'payment','Cara pembayaran dan kelengkapan dokumen'),'4. Serah terima dan keterlambatan: '+extra(f,'terms','Ketentuan yang disepakati'))
}
export function getLetterTemplate(id: string) {
 const currentId=id==='pks'?'ppp':id==='instruksi'?'sk-direktur':id
 return letterTemplates.find(template=>template.id===currentId) ?? letterTemplates[0]
}

export function generateLetterBody(id: string, fields: LetterFields) {
 const template=getLetterTemplate(id)
 return alignColonRows(template.generate({
  activity:fields.activity.trim()||'['+template.activityLabel+']',
  schedule:fields.schedule.trim()||'[Waktu pelaksanaan]',
  location:fields.location.trim()||'[Lokasi]',
  details:fields.details.trim()||'['+template.detailsLabel+']',
  recipient:fields.recipient.trim()||'[Nama pihak / penerima]',subject:fields.subject,documentDate:fields.documentDate?new Intl.DateTimeFormat('id-ID',{dateStyle:'long',timeZone:'UTC'}).format(new Date(fields.documentDate+'T00:00:00Z')):'[Tanggal]',signer:fields.signer,position:fields.position,extras:fields.extras
 }))
}

export function newLetterFields(id:string):LetterFields {
 return {
  recipient:'',subject:getLetterTemplate(id).title,documentDate:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta'}).format(new Date()),
  activity:'',schedule:'',location:'',details:'',signer:'',position:'',expires:'',extras:{}
 }
}

export type LetterDraft = {templateId:string; fields:LetterFields; body:string; alignment:LetterAlignment; formatting?:LetterFormatting; richBody?:RichParagraph[]; signatureRich?:Record<number,RichParagraph[]>}



export function templateDefaultFormatting(id:string):LetterFormatting {
 const kind=getLetterTemplate(id).presentation
 return kind==='decision'?{...defaultLetterFormatting,font:'Times New Roman',fontSize:12,lineSpacing:1.5,tabStopCm:3.5}:kind==='agreement'?{...defaultLetterFormatting,font:'Times New Roman',fontSize:12,lineSpacing:1.15}:(kind==='assignment'||kind==='invitation')?{...defaultLetterFormatting,signatureAlignment:'center'}:{...defaultLetterFormatting}
}


export function createTemplateRichBody(id:string,body:string,formatting:LetterFormatting,alignment:LetterAlignment='left'):RichParagraph[]{
 const kind=getLetterTemplate(id).presentation
 const formal=kind==='decision'||kind==='agreement'||kind==='work-order'||kind==='assignment'||kind==='invitation'
 const paragraphs=richBodyFromPlain(body,formatting,formal?'justify':alignment)
 for(const paragraph of paragraphs){
  const content=paragraph.runs.map(run=>run.text).join('')
  if(kind==='invitation'){if(content.includes('\t')||/^(Assalamu|Wassalamu)/.test(content)){paragraph.format.alignment='left'}else if(content.trim()){paragraph.format.firstLineCm=1}}
  if(/^MEMUTUSKAN:?$|^Pasal \d+$|^(MAKSUD DAN TUJUAN|RUANG LINGKUP|HAK DAN KEWAJIBAN|TATA CARA PEMBAYARAN|WAKTU PELAKSANAAN|KETENTUAN PENUTUP)$/.test(content.trim())){
   paragraph.format.alignment='center'
  }
 }
 return paragraphs
}


