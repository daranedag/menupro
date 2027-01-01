'use client';
export default function CatalogError({retry}:{retry:()=>void}){
  return <main className="public-menu catalog-public"><div className="public-menu-main"><section className="catalog-empty"><h1 className="text-2xl font-semibold">No pudimos cargar el catálogo</h1><p>Comprueba tu conexión y vuelve a intentarlo.</p><button type="button" onClick={retry}>Reintentar</button></section></div></main>;
}
