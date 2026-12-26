export function selectOcrPages(range:string,total:number):number[]{
  const match=/^(\d+)(?:\s*-\s*(\d+))?$/.exec(range.trim())
  if(!match)throw Error('Isi satu halaman atau rentang, misalnya 1 atau 2-5.')
  const start=Number(match[1]),end=Number(match[2]??start)
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<1||end<start||end>total)
    throw Error('Pilih halaman 1 sampai '+total+' sesuai jumlah halaman PDF.')
  if(end-start+1>20)throw Error('Pilih maksimal 20 halaman per proses.')
  return Array.from({length:end-start+1},(_,i)=>start+i)
}
