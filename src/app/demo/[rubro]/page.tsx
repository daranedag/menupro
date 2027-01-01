import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import PublicMenuView from '@/components/PublicMenuView';
import { solutions, marketingMetadata, demoPath, registerPath } from '@/lib/marketing.mjs';
import { marketingDemo } from '@/lib/marketing-demos.mjs';
type Props = { params: Promise<{ rubro: string }> };
export function generateStaticParams() { return solutions.map(s => ({ rubro: s.slug })); }
export async function generateMetadata({ params }: Props) {
  const demo = marketingDemo((await params).rubro);
  if (!demo) notFound();
  return marketingMetadata(demoPath(demo.solution), 'Demo de '+demo.solution.label, 'Ejemplo ficticio de un catálogo digital creado con MenuPro.', { noIndex: true });
}
export default async function Demo({ params }: Props) {
  const demo = marketingDemo((await params).rubro);
  if (!demo) notFound();
  return <div className="marketing-demo-page"><aside className="demo-banner"><div><Link href={demo.solution.path}><ArrowLeft size={16} aria-hidden="true"/> Volver a MenuPro</Link><p>Estás explorando una demo de {demo.solution.label.toLowerCase()}. Las acciones de contacto son simuladas.</p></div><Link className="button-primary" href={registerPath(demo.solution.type)}>Crear mi catálogo gratis</Link></aside><PublicMenuView restaurant={demo.restaurant} menu={demo.menu} preview demo/><nav className="demo-other-links" aria-label="Otras demos">{solutions.map(s=><Link key={s.type} aria-current={s.type===demo.solution.type?'page':undefined} href={demoPath(s)}>{s.label}</Link>)}</nav></div>;
}
