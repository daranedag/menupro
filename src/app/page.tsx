import Link from 'next/link';
import { Check, PencilLine, QrCode, Palette, Printer, Smartphone, MessageCircle, BookOpen } from 'lucide-react';
import MarketingLayout from '@/components/MarketingLayout';
import CatalogShowcase from '@/components/marketing/CatalogShowcase';
import SolutionCards from '@/components/marketing/SolutionCards';
import JsonLd from '@/components/marketing/JsonLd';
import { MARKETING_ORIGIN, marketingMetadata, whatsappPath } from '@/lib/marketing.mjs';

export const metadata = marketingMetadata('/', 'Catálogos digitales con QR para negocios', 'Crea cartas, catálogos de productos y servicios con MenuPro. Actualiza tu oferta, comparte un QR y prueba gratis durante 15 días.');
const features = [
  { icon: PencilLine, title: 'Un cambio y listo.', text: 'Edita precios, agrega novedades o pausa lo que se agotó. Tú tienes el control.' },
  { icon: QrCode, title: 'El mismo QR. Siempre.', text: 'Imprímelo una vez. Tus clientes encuentran el catálogo actualizado cada vez que lo escanean.' },
  { icon: Palette, title: 'Con el sello de tu negocio.', text: 'Elige colores y tipografías, suma fotos y organiza tu oferta a tu manera.' },
  { icon: Smartphone, title: 'Listo para el celular.', text: 'Una vitrina que se lee cómodamente, sin descargas y sin hacer zoom.' },
  { icon: Printer, title: 'También en papel.', text: 'Descarga tu catálogo en PDF cuando necesites una versión para imprimir.' },
  { icon: BookOpen, title: 'Cada catálogo en su lugar.', text: 'Organiza cartas, productos y servicios. Administra todo desde un solo panel.' },
];
export default function Home() {
  return <MarketingLayout>
    <JsonLd data={{ '@context': 'https://schema.org', '@graph': [{ '@type': 'Organization', '@id': MARKETING_ORIGIN+'/#organization', name: 'MenuPro', url: MARKETING_ORIGIN, logo: MARKETING_ORIGIN+'/favicon.png' }, { '@type': 'WebSite', name: 'MenuPro', url: MARKETING_ORIGIN, inLanguage: 'es-CL', publisher: { '@id': MARKETING_ORIGIN+'/#organization' } }, { '@type': 'SoftwareApplication', name: 'MenuPro', url: MARKETING_ORIGIN, applicationCategory: 'BusinessApplication', operatingSystem: 'Web', description: 'Catálogos digitales y cartas con QR para gastronomía, productos y servicios.' }] }} />
    <section className="home-hero content-width"><div className="hero-copy"><span className="trial-note"><span aria-hidden="true"/>15 días para probar con tu propio catálogo</span><h1>Tu negocio cambia.<br/>Tu catálogo también.</h1><p>Muestra tus platos, productos o servicios con un solo QR. Actualiza tu oferta cuando quieras y haz que tus clientes te encuentren y te contacten.</p><div className="hero-actions"><Link href="/app/register" className="button-primary">Crear mi catálogo gratis</Link><a href="#demo" className="button-secondary">Explorar ejemplos</a></div><div className="hero-assurances"><span><Check size={15}/> Sin tarjeta</span><span><Check size={15}/> Sin instalar apps</span><span><Check size={15}/> Hecho en Chile</span></div></div><CatalogShowcase/></section>
    <section id="soluciones" className="content-width home-features solution-section"><div className="section-intro"><h2>Una solución para<br/>lo que haces.</h2><p>Desde una carta sobre la mesa hasta una vitrina sin local físico. Elige el catálogo que represente tu negocio.</p></div><SolutionCards/></section>
    <section id="features" className="content-width home-features marketing-benefits"><div className="section-intro"><h2>Menos tiempo editando.<br/>Más tiempo en tu negocio.</h2><p>Todo lo que necesitas para mantener tu oferta al día, sin depender de nadie.</p></div><div className="feature-grid">{features.map(({ icon: Icon, title, text }) => <article key={title}><span className="feature-icon"><Icon size={23} strokeWidth={1.7} aria-hidden="true"/></span><h3>{title}</h3><p>{text}</p></article>)}</div></section>
    <section id="como-funciona" className="how-section"><div className="content-width how-layout"><div><h2>De tu negocio<br/>a su celular.</h2><p>Empieza con lo que ya tienes. Tu catálogo puede crecer contigo.</p><Link href="/app/register" className="text-link">Comenzar mis 15 días gratis</Link></div><ol>{[['Organiza tu oferta','Crea tu cuenta, elige tu rubro y organiza el catálogo por secciones.'], ['Hazlo tuyo','Agrega descripciones, precios y fotos. Elige la apariencia de tu negocio.'], ['Comparte el QR','Publica tu catálogo y comparte su enlace o QR. Actualízalo desde el panel.']].map(([title,text],i)=><li key={title}><span>{i+1}</span><div><h3>{title}</h3><p>{text}</p></div></li>)}</ol></div></section>
    <section className="home-invitation content-width"><div><h2>El próximo catálogo<br/>puede ser el tuyo.</h2><p>Prueba MenuPro durante 15 días con tu propia oferta y tu QR. Si continúas, conservas todo lo que creaste.</p><Link href="/app/register" className="button-primary">Crear mi catálogo gratis</Link><Link href="/precios" className="text-link">Consultar planes y precios</Link></div><div className="help-note"><MessageCircle size={30} strokeWidth={1.5}/><h3>¿Lo vemos juntos?</h3><p>Cuéntanos sobre tu negocio y te ayudamos a dar el primer paso.</p><a href={whatsappPath()} target="_blank" rel="noopener noreferrer" className="text-link">Conversar por WhatsApp</a></div></section>
  </MarketingLayout>;
}
