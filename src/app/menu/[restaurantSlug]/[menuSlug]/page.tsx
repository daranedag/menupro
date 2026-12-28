import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPublicMenu } from '@/server/public-menu';
import PublicMenuView from '@/components/PublicMenuView';
import PublicCatalogState from '@/components/menu/PublicCatalogState';
import { menuPath } from '@/lib/menu.mjs';
import { itemImages, publicDescription, imageDelivery, filterCatalog } from '@/lib/public-catalog.mjs';

type Props = { params: Promise<{ restaurantSlug: string; menuSlug: string }> };
export const dynamic = 'force-dynamic';
export async function generateMetadata({params}:Props):Promise<Metadata>{
  const {restaurantSlug,menuSlug}=await params;
  const data=await getPublicMenu(restaurantSlug,menuSlug);
  if(!data||data.unavailable)return {title:'Catálogo no disponible',description:'El catálogo no está disponible.',robots:{index:false,follow:false}};
  const {menu,restaurant}=data;
  const title=menu.name+' — '+restaurant.name;
  const description=publicDescription(menu.description,'Consulta '+menu.name+' de '+restaurant.name+'.');
  const path=menuPath(restaurantSlug,menuSlug);
  const cover=filterCatalog(menu).flatMap((section:{items:unknown[]})=>section.items).flatMap(itemImages)[0];
  const image=cover?imageDelivery(cover,[640,960,1200]).src:undefined;
  return {title,description,alternates:{canonical:path},openGraph:{title,description,url:path,type:'website',...(image?{images:[{url:image,alt:menu.name}]}:{})},twitter:{card:image?'summary_large_image':'summary',title,description,...(image?{images:[image]}:{})}};
}
export default async function PublicMenu({params}:Props){
  const {restaurantSlug,menuSlug}=await params;
  const data=await getPublicMenu(restaurantSlug,menuSlug);
  if(!data)notFound();
  if(data.unavailable)return <PublicCatalogState title="Carta no disponible temporalmente" message="Consulta directamente con el negocio para conocer su oferta actual." back={'/menu/'+encodeURIComponent(restaurantSlug)}/>;
  return <PublicMenuView {...data}/>;
}
