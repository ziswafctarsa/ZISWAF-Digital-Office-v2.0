import type { DocumentCategoryId } from '../domain/policy'
import type { LetterDraft } from './letterTemplates'
export const statuses = ['Draft', 'Menunggu persetujuan', 'Disetujui', 'Ditolak', 'Diarsipkan'] as const
export type Status = typeof statuses[number]
export type Letter = {id:string; category:DocumentCategoryId; number:string; subject:string; party:string; date:string; type:string; status:Status; note:string; files:string[]; attachmentFiles?:Record<string,File>; assignee?:string; expires?:string; generatedDraft?:LetterDraft}
export const types: Record<DocumentCategoryId,string[]> = {director:['SK Direktur'],outgoing:['SK','SIP','Surat Dinas','Surat Tugas','Memo Internal'],incoming:['Surat Dinas','Undangan','Permohonan'],contract:['PPP','SPK'],proposal:['Bantuan Pendidikan','Bantuan Kemanusiaan','Bantuan Kesehatan','Lainnya']}
const row = (id:number, category:DocumentCategoryId, subject:string, party:string, date:string, status:Status):Letter => ({id:String(id),category,number:'DEMO-'+String(id).padStart(3,'0'),subject,party,date,status,type:types[category][0],assignee:category==='proposal'?'Tim Program':'Sekretariat',expires:category==='contract'?'2027-01-15':undefined,note:'Catatan simulasi untuk meninjau alur administrasi dan persetujuan.',files:status==='Draft'?[]:['Contoh dokumen.pdf']})
export const initialLetters:Letter[] = [
 row(1,'incoming','Undangan koordinasi program akhir tahun','Mitra A (fiktif)','2026-12-18','Menunggu persetujuan'),
 row(2,'outgoing','Permohonan kerja sama program pendidikan','Mitra B (fiktif)','2026-12-17','Disetujui'),
 row(3,'director','Penetapan tim pelaksana kegiatan sosial','Tim internal (fiktif)','2026-12-16','Disetujui'),
 row(4,'proposal','Pengajuan bantuan pendidikan','Komunitas C (fiktif)','2026-12-15','Menunggu persetujuan'),
 row(5,'contract','Perjanjian pelaksanaan program distribusi bantuan','Mitra D (fiktif)','2026-12-14','Draft'),
 row(6,'incoming','Permohonan audiensi program sosial','Komunitas E (fiktif)','2026-12-12','Diarsipkan'),
 row(7,'outgoing','Pemberitahuan pelaksanaan kegiatan','Mitra F (fiktif)','2026-12-11','Draft'),
 row(8,'proposal','Pengajuan dukungan fasilitas belajar','Komunitas G (fiktif)','2026-11-25','Disetujui'),
 row(9,'director','Penetapan koordinator relawan','Tim internal (fiktif)','2026-11-20','Diarsipkan'),
 row(10,'contract','Perjanjian pelaksanaan program pemberdayaan','Mitra H (fiktif)','2026-11-18','Disetujui'),
 row(11,'incoming','Undangan pertemuan mitra','Mitra I (fiktif)','2026-11-12','Disetujui'),
 row(12,'outgoing','Ucapan terima kasih dukungan kegiatan','Mitra J (fiktif)','2026-11-10','Diarsipkan'),
 row(13,'incoming','Permohonan informasi kegiatan','Komunitas K (fiktif)','2026-10-20','Draft')
]
export const templates = ['Undangan Rapat','Permohonan Donasi','Permohonan Kerjasama','Laporan Kegiatan','Surat Pemberitahuan','Ucapan Terima Kasih','Surat Keterangan','Surat Tugas','Surat Izin Prinsip']
export const templateBodies = [
 'Dengan hormat,\n\nSehubungan dengan agenda koordinasi program, kami mengundang Bapak/Ibu untuk menghadiri rapat pada waktu dan tempat yang akan disepakati.\n\nAtas perhatian dan kehadirannya, kami ucapkan terima kasih.',
 'Dengan hormat,\n\nKami mengajukan permohonan dukungan donasi untuk pelaksanaan program sosial. Rincian kegiatan dan kebutuhan akan disampaikan sebagai lampiran.\n\nAtas perhatian dan dukungan Bapak/Ibu, kami ucapkan terima kasih.',
 'Dengan hormat,\n\nKami bermaksud menjajaki kerja sama pelaksanaan program yang bermanfaat bagi masyarakat. Kami berharap dapat membahas ruang lingkup kegiatan bersama.\n\nTerima kasih atas perhatian dan kesempatan yang diberikan.',
 'Dengan hormat,\n\nBersama surat ini kami menyampaikan laporan pelaksanaan kegiatan sebagai bahan evaluasi dan tindak lanjut.\n\nDemikian kami sampaikan. Terima kasih.',
 'Dengan hormat,\n\nKami menyampaikan pemberitahuan mengenai rencana kegiatan. Informasi pelaksanaan akan dikomunikasikan lebih lanjut.\n\nAtas perhatian Bapak/Ibu, kami ucapkan terima kasih.',
 'Dengan hormat,\n\nKami menyampaikan apresiasi dan terima kasih atas dukungan dalam pelaksanaan kegiatan. Semoga kerja sama ini memberikan manfaat yang berkelanjutan.',
 'Yang bertanda tangan di bawah ini menerangkan bahwa pihak yang disebutkan dalam surat ini telah memenuhi keterangan sebagaimana dicantumkan.\n\nSurat keterangan ini dibuat untuk digunakan sebagaimana mestinya.',
 'Dengan ini menugaskan pihak yang disebutkan dalam surat ini untuk melaksanakan kegiatan sesuai ruang lingkup penugasan.\n\nDemikian surat tugas ini dibuat untuk dilaksanakan dengan penuh tanggung jawab.',
 'Dengan hormat,\n\nKami menyampaikan permohonan izin prinsip untuk rencana kegiatan yang akan dijabarkan lebih lanjut melalui dokumen pendukung.\n\nDemikian permohonan ini kami sampaikan.'
]
export function matchesLetter(letter:Letter, q:string, status:string, year:string):boolean {
 return (!q || [letter.subject,letter.number,letter.party,letter.type,letter.assignee||''].join(' ').toLowerCase().includes(q.trim().toLowerCase())) && (!status || letter.status===status) && (!year || letter.date.startsWith(year))
}
export function formatDate(value:string) {return new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z'))}

