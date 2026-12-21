export type Task = { id: string; title: string; due: string; done: boolean }
export type AgendaItem = { id: string; date: string; title: string; time: string; place: string; notes: string }
export type DispositionSheetData = {from:string;number:string;letterDate:string;other:string;receivedDate:string;agendaNumber:string;priority:string[];subject:string;officer:string;initials:string;issuedDate:string;notes:string;followUp:string}
export type Disposition = { id: string; letterId: string; target: string; due: string; instruction: string; done: boolean; sheet?:DispositionSheetData }
export const demoTasks: Task[] = [
 {id:'t1',title:'Rekap surat bulan Desember',due:'2026-12-18',done:false},
 {id:'t2',title:'Periksa lampiran proposal bantuan',due:'2026-12-18',done:false},
 {id:'t3',title:'Konfirmasi agenda koordinasi',due:'2026-12-18',done:true}
]
export const demoAgenda: AgendaItem[] = [
 {id:'a1',date:'2026-12-18',title:'Koordinasi sekretariat',time:'09:00',place:'Ruang rapat',notes:'Bahas register dan arsip bulan berjalan.'},
 {id:'a2',date:'2026-12-21',title:'Review program akhir tahun',time:'13:30',place:'Ruang rapat',notes:'Siapkan rangkuman proposal.'},
 {id:'a3',date:'2026-12-23',title:'Rapat evaluasi kontrak',time:'10:00',place:'Ruang rapat',notes:'Tinjau kontrak aktif.'}
]
export const demoDispositions:Disposition[]=[
 {id:'d1',letterId:'1',target:'Tim Program',due:'2026-12-18',instruction:'Konfirmasi jadwal dan siapkan tindak lanjut.',done:false},
 {id:'d2',letterId:'4',target:'Tim Fundraising',due:'2026-12-21',instruction:'Periksa kelengkapan proposal.',done:false},
 {id:'d3',letterId:'6',target:'Sekretariat',due:'2026-12-12',instruction:'Sampaikan jawaban kepada pemohon.',done:true}
]
export const demoUsers=[{name:'Pengguna Demo',role:'Sekretariat',initial:'PD'},{name:'Admin Demo',role:'Administrator',initial:'AD'},{name:'Pimpinan Demo',role:'Pimpinan',initial:'PM'},{name:'Tim Program',role:'Staf',initial:'TP'},{name:'Pemeriksa Demo',role:'Pemeriksa',initial:'PR'}]
export function dateShift(date:string,days:number) {const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)}
export function csvEscape(value:string){return '"'+(/^[\s]*[=+@-]/.test(value)?"'"+value:value).replaceAll('"','""')+'"'}

