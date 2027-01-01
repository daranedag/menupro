import Link from 'next/link';
import MarketingHeader from './marketing/MarketingHeader';
import Brand from './Brand';
import { MessageCircle } from 'lucide-react';

const footerGroups = [
  { title: 'Soluciones', links: [['/menu-digital-restaurantes', 'Gastronomía'], ['/catalogo-digital-productos', 'Productos'], ['/catalogo-digital-servicios', 'Servicios'], ['/catalogo-digital-mixto', 'Mixto'], ['/precios', 'Planes y precios']] },
  { title: 'Ciudades', links: [['/menu-digital-restaurantes-santiago', 'Restaurantes en Santiago'], ['/menu-digital-restaurantes-valdivia', 'Restaurantes en Valdivia'], ['/catalogo-digital-santiago', 'Catálogos en Santiago'], ['/catalogo-digital-valdivia', 'Catálogos en Valdivia']] },
  { title: 'Legal', links: [['/terminos', 'Términos de Uso'], ['/privacidad', 'Política de Privacidad']] },
];

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return <div className="marketing-site min-h-screen">
    <a href="#contenido" className="marketing-skip">Ir al contenido</a>
    <MarketingHeader />
    <main id="contenido">{children}</main>
    <footer className="marketing-footer">
      <div className="mx-auto max-w-7xl px-6 py-12">
        <div className="mb-8 grid grid-cols-1 gap-8 md:grid-cols-4">
          <div>
            <Brand />
            <p className="mb-4 mt-4 max-w-60 text-sm text-muted">Catálogos digitales con QR para negocios de todos los rubros.</p>
            <a href="https://wa.me/56967603803" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm text-muted transition hover:text-[var(--color-accent)]"><MessageCircle size={16} aria-hidden="true" /> Escríbenos</a>
          </div>
          {footerGroups.map(group => <nav key={group.title} aria-label={group.title}>
            <p className="mb-3 font-semibold">{group.title}</p>
            <ul className="space-y-2 text-sm">{group.links.map(([href, label]) => <li key={href}><Link href={href} className="text-muted transition hover:text-[var(--color-accent)]">{label}</Link></li>)}</ul>
          </nav>)}
        </div>
        <div className="flex flex-col items-center justify-between gap-4 border-t border-default pt-6 text-sm text-muted md:flex-row">
          <p>© {new Date().getFullYear()} MenuPro. Todos los derechos reservados.</p>
          <p className="text-xs">Hecho en Chile.</p>
        </div>
      </div>
    </footer>
  </div>;
}
