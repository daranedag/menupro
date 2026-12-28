export default function Loading(){
  return <main className="public-menu catalog-public" aria-busy="true"><div className="public-menu-main"><section className="catalog-empty"><p role="status">Cargando catálogo…</p><div className="w-full max-w-md space-y-3" aria-hidden="true">{[1,2,3].map(i=><div key={i} className="h-20 rounded-xl border" style={{background:'var(--menu-bg)',borderColor:'var(--menu-line)'}}/>)}</div></section></div></main>;
}
