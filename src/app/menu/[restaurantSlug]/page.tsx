import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getPublicEstablishment } from '@/server/public-menu';
import { menuPath } from '@/lib/menu.mjs';
import { catalogTypes } from '@/lib/catalog-ui.mjs';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ restaurantSlug: string }> };
export default async function Directory({params}: Props){
  const {restaurantSlug}=await params;
  const data=await getPublicEstablishment(restaurantSlug);
  if(!data)notFound();
  if(data.unavailable)return <main className="mx-auto max-w-xl p-8 text-center"><h1 className="text-2xl font-bold">Catálogos no disponibles</h1><p className="mt-3 text-muted">Consulta directamente con el negocio.</p></main>;
  return <main className="mx-auto min-h-screen max-w-2xl space-y-6 bg-surface p-6 text-ink sm:p-10"><header><h1 className="break-words text-3xl font-bold">{data.establishment.name}</h1><p className="mt-2 text-muted">Elige el catálogo que quieres explorar.</p></header>
    {data.catalogs.length===0?<p>No hay catálogos publicados por el momento.</p>:<ul className="space-y-3">{data.catalogs.map((catalog:{id:string;name:string;slug:string;description:string;icon:string;catalog_type:keyof typeof catalogTypes})=><li key={catalog.id}><Link className="flex items-center gap-4 rounded-xl border border-line p-5 hover:bg-canvas focus-visible:ring-2 focus-visible:ring-brand" href={menuPath(restaurantSlug,catalog.slug)}><span aria-hidden="true" className="text-3xl">{catalog.icon||catalogTypes[catalog.catalog_type]?.icon}</span><span className="min-w-0 flex-1"><span className="block font-semibold break-words">{catalog.name}</span><span className="block text-sm text-muted">{catalogTypes[catalog.catalog_type]?.label}</span>{catalog.description&&<span className="mt-1 block break-words text-sm text-muted">{catalog.description}</span>}</span><span aria-hidden="true">→</span></Link></li>)}</ul>}
  </main>;
}
