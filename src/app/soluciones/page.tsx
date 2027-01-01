import MarketingLayout from '@/components/MarketingLayout';
import SolutionCards from '@/components/marketing/SolutionCards';
import { marketingMetadata } from '@/lib/marketing.mjs';
export const metadata = marketingMetadata('/soluciones', 'Soluciones de catálogos QR', 'Descubre cartas gastronómicas, catálogos de productos, servicios y negocios mixtos. Explora ejemplos públicos sin registrarte.');
export default function Solutions() { return <MarketingLayout><section className="page-intro content-width"><h1>El catálogo que necesita tu negocio.</h1><p className="mt-5 text-lg text-muted">Explora un ejemplo de cada rubro, sin crear una cuenta. Cuando estés listo, crea tu propio catálogo con 15 días gratis.</p></section><section className="content-width home-features !pt-4"><h2 className="sr-only">Soluciones disponibles</h2><SolutionCards/></section></MarketingLayout>; }
