import Link from 'next/link';
import { notFound } from 'next/navigation';
import MarketingLayout from '@/components/MarketingLayout';
import SolutionPage from '@/components/marketing/SolutionPage';
import SolutionCards from '@/components/marketing/SolutionCards';
import JsonLd from '@/components/marketing/JsonLd';
import { solutions, localPages, solutionByPath, marketingMetadata, demoPath, registerPath, MARKETING_ORIGIN } from '@/lib/marketing.mjs';
type Props = { params: Promise<{ marketingSlug: string }> };
export function generateStaticParams() { return [...solutions.slice(1).map(s=>s.path), ...localPages.map(p=>p.path)].map(path=>({ marketingSlug: path.slice(1) })); }
export async function generateMetadata({ params }: Props) {
  const path = '/'+(await params).marketingSlug;
  const page = solutionByPath(path) ?? localPages.find(p=>p.path===path);
  if (!page) notFound();
  return marketingMetadata(path, page.title, page.description);
}
export default async function Page({ params }: Props) {
  const path = '/'+(await params).marketingSlug;
  const solution = solutionByPath(path);
  if (solution) return <SolutionPage solution={solution}/>;
  const local = localPages.find(p=>p.path===path);
  if (!local) notFound();
  return <MarketingLayout><JsonLd data={{ '@context':'https://schema.org','@type':'BreadcrumbList', itemListElement:[{'@type':'ListItem',position:1,name:'Inicio',item:MARKETING_ORIGIN},{'@type':'ListItem',position:2,name:local.solution?.title??'Soluciones',item:MARKETING_ORIGIN+(local.solution?.path??'/soluciones')},{'@type':'ListItem',position:3,name:local.title,item:MARKETING_ORIGIN+local.path}] }}/><section className="page-intro content-width !pb-12"><p className="text-sm font-semibold text-[var(--color-accent)]">MenuPro en {local.city.name}</p><h1 className="mt-4">{local.title}</h1><p className="mt-6 text-lg leading-relaxed text-muted">{local.body}</p><p className="mt-4 text-muted">MenuPro es una plataforma en línea disponible en Chile. Publica tu oferta, imprime el QR o comparte tu enlace con tus clientes, y actualiza el contenido sin cambiar el código.</p><div className="mt-8 flex flex-wrap gap-3"><Link href={registerPath(local.solution?.type)} className="button-primary">Probar gratis 15 días</Link><Link href={local.solution?demoPath(local.solution):'/soluciones'} className="button-secondary">Explorar {local.solution?'una demo':'soluciones'}</Link></div></section><section className="content-width home-features !pt-8"><div className="section-intro"><h2>Encuentra tu catálogo.</h2></div><SolutionCards/></section></MarketingLayout>;
}
