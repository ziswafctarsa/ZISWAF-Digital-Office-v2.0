export function DashboardSkeleton(){
 return <div className="skeleton-wrap" role="status" aria-label="Memuat dashboard">
  <div className="skeleton-box skeleton-banner"/>
  <div className="skeleton-grid-5">
   {Array.from({length:5}).map((_,i)=><div key={i} className="skeleton-card">
    <div className="skeleton-box skeleton-icon"/>
    <div className="skeleton-box skeleton-num"/>
    <div className="skeleton-box skeleton-line short"/>
   </div>)}
  </div>
  <div className="panel skeleton-panel">
   <div className="skeleton-box skeleton-title"/>
   {Array.from({length:3}).map((_,i)=><div key={i} className="skeleton-row">
    <div className="skeleton-box skeleton-avatar"/>
    <div className="skeleton-col">
     <div className="skeleton-box skeleton-line"/>
     <div className="skeleton-box skeleton-line short"/>
    </div>
   </div>)}
  </div>
 </div>
}

export function ListSkeleton({rows=5}:{rows?:number}){
 return <section className="panel skeleton-panel" role="status" aria-label="Memuat halaman">
  <div className="skeleton-box skeleton-title"/>
  {Array.from({length:rows}).map((_,i)=><div key={i} className="skeleton-row">
   <div className="skeleton-box skeleton-avatar"/>
   <div className="skeleton-col">
    <div className="skeleton-box skeleton-line"/>
    <div className="skeleton-box skeleton-line short"/>
   </div>
   <div className="skeleton-box skeleton-pill"/>
  </div>)}
 </section>
}
