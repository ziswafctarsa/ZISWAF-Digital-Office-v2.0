export type ReceiptItem = {object:string;description:string;via:string;amount:string}
export type ReceiptFields = {date:string;period:string;name:string;npwz:string;npwp:string;address:string;contact:string;object:string;description:string;via:string;amount:string;words:string;amil:string;depositor:string;items?:ReceiptItem[]}
export type Receipt = {id?:string;number:string;fields:ReceiptFields;cancelledAt?:string;cancellationReason?:string}
export const RECEIPT_MARGIN_MM=20
export const RECEIPT_NOTES_FONT_PT=6.5
export const receiptAddress='Menara Bank Mega Syariah, Jl. H. R. Rasuna Said No. 19 A, Kecamatan Setiabudi, Kota Jakarta Selatan, Daerah Khusus Ibukota Jakarta 12950'
export const receiptPhone='+62 821-1243-0909'
export const emptyReceiptItem=():ReceiptItem=>({object:'Zakat',description:'',via:'Transfer Bank',amount:''})
// Previously issued receipts have only one legacy item; keep their exports available.
export function receiptItems(fields:ReceiptFields):ReceiptItem[]{return fields.items?.length?fields.items:[{object:fields.object,description:fields.description,via:fields.via,amount:fields.amount}]}
export function receiptTotal(fields:ReceiptFields){return receiptItems(fields).reduce((sum,item)=>sum+(Number(item.amount)||0),0)}
export const LAST_RECEIPT_NUMBER=import.meta.env?.VITE_DEMO_RECEIPT_LAST_NUMBER?.trim()||'DEMO-05.000/ZISWAF-CTARSA/XII/2026'
const months=['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII']
export function nextReceiptNumber(last:string,date:string){
 const match=/^(DEMO-)?05\.(\d+)\/ZISWAF-CTARSA\/[IVX]+\/(\d{4})$/.exec(last)
 if(!match||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!months[Number(date.slice(5,7))-1])throw Error('Nomor atau tanggal tidak valid.')
 const year=date.slice(0,4)
 if(Number(year)<Number(match[3]))throw Error('Tanggal tidak boleh lebih lama dari tahun nomor terakhir.')
 return `${match[1]||""}05.${String(Number(match[2])+1).padStart(3,'0')}/ZISWAF-CTARSA/${months[Number(date.slice(5,7))-1]}/${year}`
}
export const money=(value:number)=>'Rp '+new Intl.NumberFormat('id-ID').format(value)
const units=['','satu','dua','tiga','empat','lima','enam','tujuh','delapan','sembilan','sepuluh','sebelas']
function say(n:number):string{
 if(n<12)return units[n]; if(n<20)return say(n-10)+' belas'; if(n<100)return say(Math.floor(n/10))+' puluh '+say(n%10); if(n<200)return 'seratus '+say(n-100); if(n<1000)return say(Math.floor(n/100))+' ratus '+say(n%100); if(n<2000)return 'seribu '+say(n-1000)
 for(const [size,label] of [[1e12,'triliun'],[1e9,'miliar'],[1e6,'juta'],[1000,'ribu']] as const){if(n>=size)return say(Math.floor(n/size))+' '+label+' '+say(n%size)}
 return ''
}
export function amountWords(n:number){if(!Number.isSafeInteger(n)||n<=0||n>=1e15)return '';return (say(n).trim().replace(/\s+/g,' ')+' rupiah').replace(/^./,c=>c.toUpperCase())}
export const receiptNotes=[
 'Kepada para muzaki, ZISWAF CTARSA memberikan bukti setoran zakat sesuai dengan UU No. 23 Tahun 2011 pasal 23 ayat 1.',
 'Bukti Setoran Zakat ini dapat digunakan sebagai pengurang penghasilan kena pajak (UU No. 23 Tahun 2011 pasal 23 ayat 2).',
 'ZISWAF CTARSA hanya menerima donasi dari sumber yang halal, tidak bertentangan dengan peraturan yang berlaku, dan bukan merupakan pencucian uang.',
 'Harta Wajib Zakat dimiliki secara sempurna (Kepemilikan Penuh).'
]
export const receiptPrayer=(name:string)=>`Semoga Allah SWT memberikan pahala kepada Bapak/Ibu ${name||'[Nama muzaki]'} atas harta yang telah dikeluarkan dan menjadi berkah dan suci atas harta yang lainnya.`
export function receiptRows(f:ReceiptFields,number:string){return [['Nomor',number],['Periode',f.period],['Telah terima dari',f.name],['NPWZ',f.npwz||'-'],['NPWP',f.npwp||'-'],['Alamat',f.address],['Telepon/Email',f.contact]]}
