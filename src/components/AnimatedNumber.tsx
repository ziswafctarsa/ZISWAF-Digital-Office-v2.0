import {useEffect,useRef,useState} from 'react'

const numberFormat = new Intl.NumberFormat('id-ID')

export function AnimatedNumber({value,trigger=0,duration=520}:{value:number;trigger?:number;duration?:number}){
 const [display,setDisplay]=useState(value)
 const prevRef=useRef<{value:number;trigger:number}>({value:0,trigger:-1})

 useEffect(()=>{
  const target=Number.isFinite(value)?Math.max(0,Math.round(value)):0
  const reduced=typeof window!=='undefined'&&window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if(reduced||duration<=0){
   setDisplay(target)
   prevRef.current={value:target,trigger}
   return
  }
  const isRefresh=prevRef.current.trigger!==trigger
  const startValue=isRefresh?0:prevRef.current.value
  prevRef.current={value:target,trigger}
  if(startValue===target){
   setDisplay(target)
   return
  }
  let frame=0
  const startTime=performance.now()
  const step=(now:number)=>{
   const progress=Math.min(1,(now-startTime)/duration)
   const eased=1-Math.pow(1-progress,3)
   const next=Math.round(startValue+(target-startValue)*eased)
   setDisplay(next)
   if(progress<1)frame=requestAnimationFrame(step)
  }
  frame=requestAnimationFrame(step)
  return()=>cancelAnimationFrame(frame)
 },[value,trigger,duration])

 return <span className="rolling-number">{numberFormat.format(display)}</span>
}
