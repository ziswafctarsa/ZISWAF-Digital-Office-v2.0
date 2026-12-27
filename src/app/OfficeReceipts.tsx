import {useMemo} from 'react'
import type {SupabaseClient} from '@supabase/supabase-js'
import {ReceiptPage, type ReceiptStorage} from '../features/ReceiptPage'
import {emptyReceiptItem, receiptItems, type Receipt} from '../features/receipt'

const columns='number,receipt_date,period,muzaki_name,npwz,npwp,address,contact,amil,depositor,amount_words,zakat_receipt_items(position,object,description,channel,amount_rupiah)'
type StoredReceipt = {
  number:string|null
  receipt_date:string
  period:string
  muzaki_name:string
  npwz:string|null
  npwp:string|null
  address:string|null
  contact:string|null
  amil:string|null
  depositor:string|null
  amount_words:string|null
  zakat_receipt_items:{
    position:number
    object:string
    description:string
    channel:string
    amount_rupiah:number
  }[]
}

function asReceipt(row:StoredReceipt):Receipt {
  if(!row.number)throw new Error('Nomor bukti setor belum tersedia.')
  const items=[...row.zakat_receipt_items].sort((a,b)=>a.position-b.position)
    .map(item=>({object:item.object,description:item.description,via:item.channel,amount:String(item.amount_rupiah)}))
  return {
    number:row.number,
    fields:{
      date:row.receipt_date,period:row.period,name:row.muzaki_name,npwz:row.npwz||'',npwp:row.npwp||'',
      address:row.address||'',contact:row.contact||'',amil:row.amil||'',depositor:row.depositor||'',
      words:row.amount_words||'',...(items[0]||emptyReceiptItem()),items,
    },
  }
}

export function OfficeReceipts({client,writesEnabled}:{client:SupabaseClient;writesEnabled:boolean}){
  const storage=useMemo<ReceiptStorage>(()=>({
    async list(signal){
      const receipts:Receipt[]=[]
      for(let start=0;;start+=1000){
        const {data,error}=await client.from('zakat_receipts').select(columns).not('number','is',null)
          .order('created_at',{ascending:false}).order('id').range(start,start+999).abortSignal(signal)
        if(error)throw new Error(error.message)
        receipts.push(...(data as StoredReceipt[]).map(asReceipt))
        if(data.length<1000)return receipts
      }
    },
    async issue(id,fields){
      const result=await client.rpc('office_issue_zakat_receipt',{p_id:id,p_data:{
        ...fields,items:receiptItems(fields).map(item=>({...item,amount:String(Number(item.amount))})),
      }})
      if(result.error)throw new Error(result.error.message)
      const {data,error}=await client.from('zakat_receipts').select(columns).eq('id',id).single()
      if(error)throw new Error('Bukti mungkin sudah terbit. Coba lagi dengan data setoran yang sama.')
      return asReceipt(data as StoredReceipt)
    },
  }),[client])
  return <ReceiptPage storage={storage} writesEnabled={writesEnabled}/>
}
