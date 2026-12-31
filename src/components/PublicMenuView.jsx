'use client';
import { useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Search, LayoutGrid, List, MapPin, UtensilsCrossed, ShoppingBag, CalendarClock, Layers3, X } from 'lucide-react';
import MenuSection from './menu/MenuSection';
import CatalogContact from './menu/CatalogContact';
import { catalogTheme, catalogVocabulary, contactLinks, filterCatalog } from '@/lib/public-catalog.mjs';
import { demoContactLinks } from '@/lib/marketing-demos.mjs';

const typeIcons={gastronomy:UtensilsCrossed,products:ShoppingBag,services:CalendarClock,mixed:Layers3};
const plurals={dish:'Platos',product:'Productos',service:'Servicios'};
export default function PublicMenuView({restaurant,menu,preview=false,demo=false}){
  const [query,setQuery]=useState(''),[type,setType]=useState('all'),[availableOnly,setAvailableOnly]=useState(false),[vegetarianOnly,setVegetarianOnly]=useState(false);
  const catalogType=menu.catalogType??'gastronomy';
  const [layout,setLayout]=useState(catalogType==='products'?'grid':'list');
  const id=useId();
  const vocab=catalogVocabulary[catalogType]??catalogVocabulary.mixed;
  const allSections=useMemo(()=>filterCatalog(menu),[menu]);
  const sections=useMemo(()=>filterCatalog(menu,{query,type,availableOnly,vegetarianOnly}),[menu,query,type,availableOnly,vegetarianOnly]);
  const total=allSections.reduce((n,s)=>n+s.items.length,0);
  const count=sections.reduce((n,s)=>n+s.items.length,0);
  const kinds=[...new Set(allSections.flatMap(s=>s.items.map(i=>i.itemType??'dish')))];
  const showVegetarian=(catalogType==='gastronomy'||catalogType==='mixed')&&allSections.some(s=>s.items.some(i=>i.isVegetarian));
  const filtersActive=!!query.trim()||type!=='all'||availableOnly||vegetarianOnly;
  const Icon=typeIcons[catalogType]??Layers3;
  const legacy=catalogType==='gastronomy'&&menu.contact?.mode==='inherit'&&!!(menu.phoneNumber||menu.deliveryUrl)&&menu.showCallToAction!==false;
  const effectiveContact=menu.effectiveContact??(legacy?{mode:'custom',phone:menu.phoneNumber,url:menu.deliveryUrl}:null);
  const clear=()=>{setQuery('');setType('all');setAvailableOnly(false);setVegetarianOnly(false);};
  const mainId='catalog-content-'+id;
  return <div className={'public-menu catalog-public catalog-kind-'+catalogType} style={catalogTheme(restaurant.theme)}>
    <a className="catalog-skip" href={'#'+mainId}>Ir al contenido</a>
    <header className="public-menu-header catalog-header">
      <div className="catalog-header-inner">
        {!preview&&restaurant.slug&&<Link href={'/menu/'+encodeURIComponent(restaurant.slug)} className="catalog-back"><ArrowLeft size={16} aria-hidden="true"/>Todos los catálogos</Link>}
        {menu.icon?<span className="catalog-header-icon catalog-custom-icon" aria-hidden="true">{menu.icon}</span>:<Icon className="catalog-header-icon" size={30} strokeWidth={1.5} aria-hidden="true"/>}
        <p className="catalog-business-name">{restaurant.name}</p>
        <h1>{menu.name}</h1>
        {!restaurant.no_physical_location&&(restaurant.address||restaurant.city)&&<p className="catalog-location"><MapPin size={15} aria-hidden="true"/>{[restaurant.address,restaurant.city].filter(Boolean).join(', ')}</p>}
      </div>
    </header>
    <main id={mainId} className="public-menu-main catalog-main">
      {menu.description&&<p className="catalog-description">{menu.description}</p>}
      {total>0&&<div className="catalog-tools">
        <div className="catalog-search-row">
          <label className="catalog-search"><Search size={20} aria-hidden="true"/><span className="sr-only">Buscar {vocab.plural}</span><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder={vocab.search} autoComplete="off" maxLength={150}/>{query&&<button type="button" onClick={()=>setQuery('')} aria-label="Limpiar búsqueda"><X size={18} aria-hidden="true"/></button>}</label>
          {catalogType==='products'&&<div className="catalog-layout-toggle" aria-label="Modo de visualización"><button type="button" aria-label="Vista cuadrícula" title="Cuadrícula" aria-pressed={layout==='grid'} onClick={()=>setLayout('grid')}><LayoutGrid size={19} aria-hidden="true"/></button><button type="button" aria-label="Vista lista" title="Lista" aria-pressed={layout==='list'} onClick={()=>setLayout('list')}><List size={19} aria-hidden="true"/></button></div>}
        </div>
        <div className="catalog-filter-row">
          {catalogType==='mixed'&&kinds.length>1&&<label className="catalog-select"><span className="sr-only">Tipo de contenido</span><select value={type} onChange={e=>{setType(e.target.value);if(e.target.value!=='dish'&&e.target.value!=='all')setVegetarianOnly(false);}}><option value="all">Todos los tipos</option>{kinds.map(k=><option key={k} value={k}>{plurals[k]}</option>)}</select></label>}
          <label className="catalog-check"><input type="checkbox" checked={availableOnly} onChange={e=>setAvailableOnly(e.target.checked)}/>Solo disponibles</label>
          {showVegetarian&&(type==='all'||type==='dish')&&<label className="catalog-check"><input type="checkbox" checked={vegetarianOnly} onChange={e=>setVegetarianOnly(e.target.checked)}/>Vegetarianos</label>}
        </div>
        {filtersActive&&<div className="catalog-results"><p role="status">{count} de {total} {vocab.plural}</p><button type="button" onClick={clear}>Limpiar filtros</button></div>}
      </div>}
      {sections.length>1&&<nav className="public-menu-sections catalog-section-nav" aria-label="Secciones del catálogo">{sections.map(s=><a key={s.id} href={'#'+s.id}>{s.name}</a>)}</nav>}
      {sections.length?sections.map((section,index)=><MenuSection key={section.id} section={section} grid={layout==='grid'&&catalogType==='products'} mixed={catalogType==='mixed'} first={index===0} legacy={legacy} demo={demo}/>):<section className="catalog-empty"><Search size={30} strokeWidth={1.5} aria-hidden="true"/><h2>{filtersActive?'No encontramos resultados':'Todavía no hay contenido publicado'}</h2><p>{filtersActive?'Prueba otra búsqueda o quita los filtros.':'Vuelve más tarde para consultar la oferta.'}</p>{filtersActive&&<button type="button" onClick={clear}>Limpiar filtros</button>}</section>}
      {(demo?demoContactLinks(effectiveContact):contactLinks(effectiveContact,{legacy})).length>0&&<section className="public-menu-cta catalog-footer-cta"><h2>{legacy?(menu.ctaTitle||'¿Te gustó nuestra carta?'):'Contacta con '+restaurant.name}</h2>{legacy&&menu.ctaDescription&&<p>{menu.ctaDescription}</p>}<CatalogContact contact={effectiveContact} legacy={legacy} footer demo={demo}/></section>}
    </main>
    <footer className="public-menu-footer">Catálogo digital creado con <Link href="/">MenuPro</Link></footer>
  </div>;
}
