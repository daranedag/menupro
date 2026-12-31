'use client';
import { CircleOff } from 'lucide-react';
import DishTag from './DishTag';
import CatalogGallery from './CatalogGallery';
import CatalogContact from './CatalogContact';
import { catalogPrice, itemLabels } from '@/lib/catalog-ui.mjs';
import { getDishStatus } from '@/lib/menu.mjs';
import { availabilityLabel,itemImages,itemDetails } from '@/lib/public-catalog.mjs';

export default function MenuItem({item,grid=false,mixed=false,eager=false,legacy=false,demo=false}){
  const unavailable=getDishStatus(item)==='unavailable';
  const hasDiscount=item.price!=null&&['fixed','from'].includes(item.priceMode??'fixed')&&Number(item.discount)>0;
  const amount=hasDiscount?item.price*(1-Number(item.discount)/100):item.price;
  const details=itemDetails(item);
  const type=item.itemType??'dish';
  return <article className={'menu-item catalog-item catalog-item-'+type+(grid?' catalog-item-grid':'')+(unavailable?' menu-item-unavailable':'')}>
    <CatalogGallery images={itemImages(item)} name={item.name} grid={grid} placeholder={grid} eager={eager}/>
    <div className="menu-item-content catalog-item-body">
      {mixed&&<span className="catalog-item-type">{itemLabels[type]}</span>}
      <div className="menu-item-heading catalog-item-heading"><h3>{item.name}</h3><div className="menu-item-price">{hasDiscount&&<del>{catalogPrice(item)}</del>}{catalogPrice(item,amount)}</div></div>
      {unavailable&&<p className="catalog-availability"><CircleOff size={14} aria-hidden="true"/>{availabilityLabel(item)}</p>}
      {(hasDiscount||item.tags?.length>0)&&<div className="catalog-tags">{hasDiscount&&<DishTag variant="danger">-{item.discount}%</DishTag>}{item.tags?.map((tag,index)=><DishTag key={index} variant={tag.variant}><span className="break-words">{tag.label}</span></DishTag>)}</div>}
      {item.description&&<p className="menu-item-description">{item.description}</p>}
      {item.longDescription&&<details className="catalog-more"><summary>Ver detalles</summary><p>{item.longDescription}</p></details>}
      {details.length>0&&<ul className="catalog-item-details">{details.map((detail,i)=><li key={i}>{detail}</li>)}</ul>}
      {!unavailable&&(!legacy||item.contact?.mode==='custom')&&<CatalogContact contact={item.effectiveContact} name={item.name} demo={demo}/>}
    </div>
  </article>;
}
