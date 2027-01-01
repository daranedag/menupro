import Link from 'next/link';
import MarketingLayout from '@/components/MarketingLayout';
import { MessageCircle } from 'lucide-react';
import { solutions, whatsappPath, marketingMetadata } from '@/lib/marketing.mjs';
export const metadata = marketingMetadata('/contacto','Contacto','Conversa con MenuPro sobre tu catálogo digital, planes y demo para gastronomía, productos, servicios o negocios mixtos.');
export default function Contact() {
  return <MarketingLayout><section className="content-width contact-layout"><div><h1>Hablemos de<br/>tu próximo catálogo.</h1><p>Cuéntanos lo que ofreces, cómo atiendes a tus clientes y qué necesitas mostrar. Te ayudamos a comenzar con un catálogo digital, tengas o no un local físico.</p><Link href="/soluciones" className="button-secondary mt-8">Explorar ejemplos</Link></div><aside className="contact-help"><MessageCircle size={34} strokeWidth={1.5} aria-hidden="true"/><h2>¿Cuál es tu rubro?</h2><p>Elige una opción para iniciar una conversación por WhatsApp. Tú decides si envías el mensaje.</p><div className="contact-rubros">{solutions.map(s=><a key={s.type} href={whatsappPath(s)} target="_blank" rel="noopener noreferrer" className="button-secondary">{s.label}</a>)}</div><a className="button-primary mt-4" href={whatsappPath()} target="_blank" rel="noopener noreferrer">Contactar por WhatsApp</a><p className="!mb-0 !mt-5 text-sm">También puedes <Link href="/app/register" className="underline">probar por tu cuenta</Link> durante 15 días, sin tarjeta.</p></aside></section></MarketingLayout>;
}
