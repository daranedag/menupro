import type { Metadata } from 'next';
import './globals.css';
import './design.css';
import { MARKETING_ORIGIN, isNonProduction } from '@/lib/marketing.mjs';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || 'http://localhost:3000'),
  title: { default: 'MenuPro | Catálogos digitales con QR', template: '%s | MenuPro' },
  description: 'Crea y comparte cartas, catálogos de productos y servicios. Actualiza tu oferta sin reimprimir tu código QR.',
  ...(isNonProduction() ? { robots: { index: false, follow: false } } : {}),
  icons: { icon: '/favicon.png' },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es" suppressHydrationWarning>
    <head>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@400;500;600;700;800&family=DM+Sans:wght@400;500;600;700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
      <script dangerouslySetInnerHTML={{ __html: `(function(){var t;try{t=localStorage.getItem('theme')}catch(e){}document.documentElement.dataset.marketingTheme=t==='dark'||(t!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light'})()` }} />
    </head>
    <body>{children}</body>
  </html>;
}
