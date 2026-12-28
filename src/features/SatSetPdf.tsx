import {useState} from 'react'
import {ArrowDown,ArrowUp,Combine,FileImage,FileOutput,FilePenLine,RotateCw,Scissors,Upload} from 'lucide-react'
import {compressPdf,extractPdf,imagePdf,mergePdfs,rotatePdf,type PdfOperation} from './pdfTools'
import {PdfEditor} from './PdfEditor'
import {isUploadSizeWithinLimit} from '../domain/policy'
import {downloadBlob} from './letterExport'
type SatSetMode = PdfOperation | 'edit'
const options=[
 {id:'edit',title:'Edit PDF',description:'Ubah teks mengikuti font asli dan tambah foto.',icon:FilePenLine},
 {id:'merge',title:'Gabung PDF',description:'Satukan dokumen sesuai urutan.',icon:Combine},
 {id:'split',title:'Pisahkan PDF',description:'Ambil halaman tertentu menjadi PDF baru.',icon:Scissors},
 {id:'compress',title:'Kompres PDF',description:'Kurangi ukuran file PDF.',icon:FileOutput},
 {id:'rotate',title:'Putar PDF',description:'Putar semua atau halaman terpilih.',icon:RotateCw},
 {id:'images',title:'Gambar ke PDF',description:'Ubah PNG dan JPG menjadi satu PDF.',icon:FileImage},
] as const
export function SatSetPdf(){
 const [mode,setMode]=useState<SatSetMode>('edit'),[files,setFiles]=useState<File[]>([]),[range,setRange]=useState(''),[angle,setAngle]=useState(90),[quality,setQuality]=useState<'lossless'|'medium'|'small'>('lossless'),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[result,setResult]=useState<Blob|null>(null)
 const multi=mode==='merge'||mode==='images'
 function selectMode(next:SatSetMode){setMode(next);setFiles([]);setResult(null);setRange('');setMessage('')}
 function move(index:number,delta:number){setFiles(old=>{const next=[...old];[next[index],next[index+delta]]=[next[index+delta],next[index]];return next});setResult(null)}
 async function run(){
  setBusy(true);setResult(null);setMessage('')
  try{
   let output:Blob
   switch(mode){case 'merge':output=await mergePdfs(files);break;case 'split':output=await extractPdf(files[0],range);break;case 'rotate':output=await rotatePdf(files[0],range,angle);break;case 'images':output=await imagePdf(files);break;case 'compress':output=await compressPdf(files[0],quality,(n,total)=>setMessage('Memproses halaman '+n+' dari '+total+'…'));break;default:return}
   setResult(output);setMessage(mode==='compress'?'Ukuran awal '+(files[0].size/1e6).toFixed(2)+' MB · hasil '+(output.size/1e6).toFixed(2)+' MB':'PDF siap diunduh.')
  }catch(e){setMessage((e as Error).message||'PDF belum berhasil diproses. Periksa file.')}finally{setBusy(false)}
 }
 return <section className="satset"><div className="satset-options">{options.map(item=>{const Icon=item.icon;return <button type="button" key={item.id} className={'panel satset-option '+(mode===item.id?'active':'')} onClick={()=>selectMode(item.id)} disabled={busy}><Icon size={26}/><strong>{item.title}</strong><small>{item.description}</small></button>})}</div>
 <section className="panel satset-work"><h2>{options.find(x=>x.id===mode)?.title}</h2><p>File diproses di browser perangkat ini. Pilih file maksimal 50 MB per file.</p>
 {mode==='edit'?<PdfEditor/>:<>
 <label className="satset-picker"><Upload size={25}/><strong>Pilih {mode==='images'?'gambar':'file PDF'}</strong><input key={mode} type="file" accept={mode==='images'?'image/png,image/jpeg':'.pdf,application/pdf'} multiple={multi} disabled={busy} onChange={e=>{const chosen=Array.from(e.target.files||[]);if(chosen.some(f=>!isUploadSizeWithinLimit(f.size))){setMessage('Ukuran setiap file harus 1 byte hingga 50 MB.');return}setFiles(chosen);setResult(null);setMessage('')}}/></label>
 {files.map((f,i)=><div className="satset-file" key={i+f.name}><span>{i+1}. {f.name}</span><small>{(f.size/1e6).toFixed(2)} MB</small>{multi&&<><button type="button" className="icon-btn" aria-label="Naikkan urutan" disabled={busy||i===0} onClick={()=>move(i,-1)}><ArrowUp size={16}/></button><button type="button" className="icon-btn" aria-label="Turunkan urutan" disabled={busy||i===files.length-1} onClick={()=>move(i,1)}><ArrowDown size={16}/></button></>}</div>)}
 {(mode==='split'||mode==='rotate')&&<label>Halaman<input value={range} placeholder="Contoh 1,3-5 (kosong = semua)" disabled={busy} onChange={e=>{setRange(e.target.value);setResult(null)}}/></label>}
 {mode==='rotate'&&<label>Sudut putaran<select value={angle} disabled={busy} onChange={e=>{setAngle(Number(e.target.value));setResult(null)}}><option value={90}>90° kanan</option><option value={180}>180°</option><option value={270}>90° kiri</option></select></label>}
 {mode==='compress'&&<><label>Mode kompres<select value={quality} disabled={busy} onChange={e=>{setQuality(e.target.value as typeof quality);setResult(null)}}><option value="lossless">Optimasi tanpa rasterisasi</option><option value="medium">Kompres visual – kualitas sedang</option><option value="small">Kompres visual – ukuran kecil</option></select></label>{quality!=='lossless'&&<p className="drive-notice">Kompres visual mengubah halaman menjadi gambar. Teks tidak dapat dipilih pada hasil rasterisasi.</p>}</>}
 <div className="stage03-actions"><button type="button" className="primary" onClick={run} disabled={busy||files.length<(mode==='merge'?2:1)}>{busy?'Memproses…':'Proses PDF'}</button>{result&&<button type="button" className="secondary" onClick={()=>downloadBlob(result,'Sat-set-'+mode+'.pdf')}>Unduh hasil PDF</button>}</div>{message&&<p role="status">{message}</p>}
 </>}</section></section>
}
