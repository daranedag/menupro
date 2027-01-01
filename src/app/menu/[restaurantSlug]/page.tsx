import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, MapPin, UtensilsCrossed, ShoppingBag, CalendarClock, Layers3 } from 'lucide-react';
import { getPublicEstablishment } from '@/server/public-menu';
import { menuPath } from '@/lib/menu.mjs';
import { catalogTypes } from '@/lib/catalog-ui.mjs';
import { catalogTheme, publicDescription } from '@/lib/public-catalog.mjs';
import PublicCatalogState from '@/components/menu/PublicCatalogState';

export const dynamic='force-dynamic';
type Props={params:Promise<{restaurantSlug:string}>};
type Catalog={id:string;name:string;slug:string;description:string;icon:string;catalog_type:keyof typeof catalogTypes};
const icons={gastronomy:UtensilsCrossed,products:ShoppingBag,services:CalendarClock,mixed:Layers3};
export async function generateMetadata({params}:Props):Promise<Metadata>{
  const {restaurantSlug}=await params;
  const data=await getPublicEstablishment(restaurantSlug);
  if(!data||data.unavailable)return {title:'Catálogos no disponibles',robots:{index:false,follow:false}};
  const title='Catálogos de '+data.establishment.name;
  const description=publicDescription('', 'Explora los catálogos publicados de '+data.establishment.name+'.');
  const path='/menu/'+encodeURIComponent(restaurantSlug);
  return {title,description,alternates:{canonical:path},openGraph:{title,description,url:path,type:'website'},twitter:{card:'summary',title,description},...(!data.catalogs.length?{robots:{index:false,follow:true}}:{})};
}
export default async function Directory({params}:Props){
  const {restaurantSlug}=await params;
  const data=await getPublicEstablishment(restaurantSlug);
  if(!data)notFound();
  if(data.unavailable)return <PublicCatalogState title="Catálogos no disponibles" message="Consulta directamente con el negocio." />;
  const establishment=data.establishment;
  return <div className="public-menu catalog-public catalog-directory" style={catalogTheme(establishment.theme)}>
    <a className="catalog-skip" href="#catalog-directory-list">Ir a los catálogos</a>
    <header className="public-menu-header catalog-header"><div className="catalog-header-inner"><Layers3 size={32} strokeWidth={1.5} aria-hidden="true"/><h1>{establishment.name}</h1>{!establishment.no_physical_location&&(establishment.address||establishment.city)&&<p className="catalog-location"><MapPin size={15} aria-hidden="true"/>{[establishment.address,establishment.city].filter(Boolean).join(', ')}</p>}</div></header>
    <main className="public-menu-main catalog-main" id="catalog-directory-list">
      {data.catalogs.length===0?<div className="catalog-empty"><h2>No hay catálogos publicados</h2><p>Vuelve más tarde para consultar la oferta.</p></div>:<>
        <h2 className="catalog-directory-title">Elige un catálogo</h2>
        <ul className="catalog-directory-list">{data.catalogs.map((catalog:Catalog)=>{
          const Icon=icons[catalog.catalog_type]??Layers3;
          return <li key={catalog.id}><Link href={menuPath(restaurantSlug,catalog.slug)} className="catalog-directory-card"><span className="catalog-directory-icon">{catalog.icon?<span className="catalog-custom-icon" aria-hidden="true">{catalog.icon}</span>:<Icon size={26} strokeWidth={1.5} aria-hidden="true"/>}</span><div><span className="catalog-directory-type">{catalogTypes[catalog.catalog_type]?.label??'Catálogo'}</span><h3>{catalog.name}</h3>{catalog.description&&<p>{catalog.description}</p>}</div><ArrowRight size={21} aria-hidden="true" className="catalog-directory-arrow"/></Link></li>;
        })}</ul>
      </>}
    </main>
    <footer className="public-menu-footer">Catálogo digital creado con <Link href="/">MenuPro</Link></footer>
  </div>;
}
