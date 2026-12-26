import { getVisibleMenu, getDishStatus } from '@/lib/menu.mjs';
import { catalogPrice, itemLabels } from '@/lib/catalog-ui.mjs';
import { providerImageUrl } from '@/lib/provider-image-loader.mjs';

function Contact({contact}) {
  if(contact?.mode!=='custom')return null;
  const phone=contact.phone?.replace(/\D/g,'');
  return <div className="flex flex-wrap gap-2">{phone&&<a className="rounded-lg border border-line px-3 py-2 text-sm font-medium text-brand" href={'https://wa.me/'+phone} target="_blank" rel="noopener noreferrer">WhatsApp</a>}{contact.url&&/^https?:\/\//i.test(contact.url)&&<a className="rounded-lg border border-line px-3 py-2 text-sm font-medium text-brand" href={contact.url} target="_blank" rel="noopener noreferrer">{contact.label||'Más información'}</a>}</div>;
}
export function usesCatalogPreview(menu, restaurant) {
  return (restaurant?.contact?.mode && restaurant.contact.mode!=='inherit')||(menu.catalogType && menu.catalogType!=='gastronomy')||(menu.contact?.mode && menu.contact.mode!=='inherit')||menu.sections?.some(s=>s.items.some(i=>(i.priceMode && i.priceMode!=='fixed')||i.images?.length>1||(i.contact?.mode && i.contact.mode!=='inherit')));
}
export default function CatalogPreview({restaurant,menu}) {
  const visible=getVisibleMenu(menu);
  const primary=restaurant.theme?.colors?.primary;
  return <article className="mx-auto max-w-3xl space-y-6 bg-surface p-5 text-ink sm:p-8" style={{fontFamily:restaurant.theme?.font?.fontFamily}}>
    <header className="space-y-2 border-b border-line pb-5"><p className="font-medium text-muted">{restaurant.name}</p><h1 className="break-words text-3xl font-bold" style={{color:primary}}>{menu.icon} {menu.name}</h1>{menu.description&&<p className="break-words text-muted">{menu.description}</p>}<Contact contact={menu.effectiveContact}/></header>
    {visible.sections.map(section=><section key={section.id} className="space-y-3"><h2 className="text-xl font-semibold">{section.icon} {section.name}</h2>{section.description&&<p className="text-sm text-muted">{section.description}</p>}{section.items.map(item=>{
      const unavailable=getDishStatus(item)==='unavailable';
      const images=item.images?.length?item.images:item.image?[{url:item.image}]:[];
      return <div key={item.id} className="space-y-3 rounded-xl border border-line p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0 flex-1"><p className="text-xs text-muted">{itemLabels[item.itemType]}</p><h3 className="break-words text-lg font-semibold">{item.name}</h3></div><p className="font-semibold tabular-nums">{item.discount>0&&item.price!=null?<><span className="mr-2 text-sm text-muted line-through">{catalogPrice(item)}</span>{catalogPrice(item,item.price*(1-item.discount/100))}</>:catalogPrice(item)}</p></div>{unavailable&&<p className="text-sm font-medium text-muted">{item.itemType==='product'?'Agotado':'No disponible'}</p>}
      {images.length>0&&<div className="flex gap-2 overflow-x-auto pb-1">{images.map((image,index)=><img key={image.id||index} src={providerImageUrl(image,{width:640,quality:80})||image.url} width={320} height={200} alt={item.name+' — imagen '+(index+1)} loading="lazy" referrerPolicy="no-referrer" className={'h-36 w-52 shrink-0 rounded-lg object-cover '+(unavailable?'opacity-60':'')}/>)}</div>}
      {item.description&&<p className="break-words text-sm text-muted">{item.description}</p>}{item.longDescription&&<p className="break-words text-sm text-muted">{item.longDescription}</p>}
      <p className="text-xs text-muted">{[item.brand,item.unit,item.durationMinutes&&item.durationMinutes+' min',({in_person:'Presencial',remote:'Remoto',hybrid:'Híbrido'})[item.serviceModality],item.prepTime&&item.prepTime+' min',item.calories&&item.calories+' kcal',item.isVegetarian&&'Vegetariano',item.isSpicy&&'Picante'].filter(Boolean).join(' · ')}</p>
      {!unavailable&&<Contact contact={item.effectiveContact}/>}</div>;
    })}</section>)}
    {!visible.sections.some(s=>s.items.length)&&<p className="text-muted">Todavía no hay ítems visibles.</p>}
  </article>;
}



