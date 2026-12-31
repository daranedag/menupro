export const MARKETING_ORIGIN = 'https://www.menupro.cl';

export const solutions = [
  { type: 'gastronomy', slug: 'gastronomia', path: '/menu-digital-restaurantes', label: 'Gastronomía', title: 'Menú digital para restaurantes', heading: 'Tu carta, siempre al día.', description: 'Publica la carta de tu restaurante, cafetería, bar o foodtruck con un QR que no cambia cuando editas tus platos y precios.', example: 'Café del Bosque', catalog: 'Carta de café', color: '#73503a', features: ['Secciones, platos y precios actualizables', 'Filtros y disponibilidad de platos', 'Carta en PDF y QR para la mesa'], rows: [['Café filtrado', '$2.900'], ['Tostadas de campo', '$5.900'], ['Tarta de temporada', '$3.500']] },
  { type: 'products', slug: 'productos', path: '/catalogo-digital-productos', label: 'Productos', title: 'Catálogo digital de productos', heading: 'Tu vitrina, donde esté tu cliente.', description: 'Muestra tus productos, precios, fotos y disponibilidad con un catálogo QR para tiendas, emprendimientos y comercios, incluso sin local físico.', example: 'Taller Raíz', catalog: 'Colección de hogar', color: '#315d52', features: ['Vista de productos en lista o cuadrícula', 'Precios, características y disponibilidad', 'Consultas por WhatsApp o enlaces externos'], rows: [['Taza de cerámica', '$12.900'], ['Vela de soja', '$8.500'], ['Cuenco artesanal', '$16.000']] },
  { type: 'services', slug: 'servicios', path: '/catalogo-digital-servicios', label: 'Servicios', title: 'Catálogo digital de servicios', heading: 'Que te encuentren y te contacten.', description: 'Presenta tus servicios, duración, modalidad y precios. Comparte un QR y dirige las consultas hacia WhatsApp o tu agenda externa.', example: 'Estudio Sur', catalog: 'Servicios de bienestar', color: '#735d76', features: ['Precio fijo, desde, gratuito o consultar', 'Duración y modalidad de atención', 'Contacto y enlaces de reserva externos'], rows: [['Sesión de relajación', 'Desde $25.000'], ['Asesoría inicial', 'Gratuito'], ['Atención personalizada', 'Consultar']] },
  { type: 'mixed', slug: 'mixto', path: '/catalogo-digital-mixto', label: 'Negocio mixto', title: 'Catálogo digital mixto', heading: 'Todo lo que ofreces, en un QR.', description: 'Combina productos, servicios y cartas en un catálogo o publica varios catálogos distintos bajo el mismo negocio.', example: 'Casa Verde', catalog: 'Tienda y talleres', color: '#426145', features: ['Productos y servicios en un mismo catálogo', 'Filtros por tipo de contenido', 'QR individual y QR general del negocio'], rows: [['Kit de cultivo', '$14.900'], ['Taller de huerto', 'Desde $18.000'], ['Asesoría de plantas', 'Consultar']] },
];

export const cities = [
  { slug: 'valdivia', name: 'Valdivia', commerce: 'Desde tiendas de artesanía y emprendimientos que participan en ferias hasta talleres y profesionales independientes, comparte tu catálogo en el local, en redes sociales o durante una atención.', food: 'Para cafeterías, restaurantes, cervecerías y locales gastronómicos que actualizan su oferta de temporada o reciben visitantes durante el verano.' },
  { slug: 'santiago', name: 'Santiago', commerce: 'Para comercios de barrio, showrooms, tiendas online y prestadores que reciben consultas desde distintas comunas: concentra tu oferta y el canal de contacto en un enlace compartible.', food: 'Para restaurantes, cafeterías y locales con cartas de almuerzo, delivery o especialidades que necesitan actualizar su menú sin volver a imprimir el QR.' },
];

export const solutionBySlug = slug => solutions.find(s => s.slug === slug);
export const solutionByPath = path => solutions.find(s => s.path === path);
export const validBusinessType = type => solutions.some(s => s.type === type) ? type : null;
/** @param {string|null|undefined} [type] */
export const registerPath = (type = null) => '/app/register' + (validBusinessType(type) ? '?rubro=' + type : '');
export const demoPath = solution => '/demo/' + solution.slug;
/** @param {typeof solutions[number]|null} [solution] */
export const whatsappPath = (solution = null) => 'https://wa.me/56967603803?text=' + encodeURIComponent(solution ? `Hola, me interesa MenuPro para ${solution.label.toLowerCase()}. ¿Me pueden orientar?` : 'Hola, me interesa conocer MenuPro. ¿Me pueden orientar?');

export const localPages = cities.flatMap(city => [
  { path: `/menu-digital-restaurantes-${city.slug}`, title: `Menú digital para restaurantes en ${city.name}`, description: `Crea una carta digital con QR para tu restaurante en ${city.name}. Actualiza platos, disponibilidad y precios sin reimprimir.`, city, solution: solutions[0], body: city.food },
  { path: `/catalogo-digital-${city.slug}`, title: `Catálogo digital con QR en ${city.name}`, description: `Publica productos, servicios y cartas con un código QR en ${city.name}. Administra tu catálogo y comparte tu contacto.`, city, solution: null, body: city.commerce },
]);
export const marketingPaths = ['/', '/soluciones', '/precios', '/contacto', '/quienes-somos', '/terminos', '/privacidad', ...solutions.map(s => s.path), ...localPages.map(p => p.path)];

export function isNonProduction(env = process.env) {
  if (env.VERCEL_ENV) return env.VERCEL_ENV !== 'production';
  if (env.NODE_ENV === 'development') return true;
  try { return new URL(env.APP_URL || 'http://localhost:3000').origin !== MARKETING_ORIGIN; } catch { return true; }
}

export function marketingMetadata(path, title, description, options = {}) {
  const url = new URL(path, MARKETING_ORIGIN).href;
  const image = options.image || '/images/og-catalogos.png';
  return { title, description, alternates: { canonical: url }, robots: { index: !options.noIndex && !isNonProduction(), follow: !isNonProduction() },
    openGraph: { title, description, url, siteName: 'MenuPro', locale: 'es_CL', type: 'website', images: [{ url: new URL(image, MARKETING_ORIGIN).href }] },
    twitter: { card: 'summary_large_image', title, description, images: [new URL(image, MARKETING_ORIGIN).href] } };
}

export const demoIntentKey = 'menupro-demo-rubro';
export function rememberDemoIntent(type, storage, now = Date.now()) {
  try { if (validBusinessType(type)) storage.setItem(demoIntentKey, JSON.stringify({ type, expires: now + 24 * 60 * 60 * 1000 })); else storage.removeItem(demoIntentKey); } catch { /* optional preference */ }
}
export function readDemoIntent(storage, now = Date.now()) {
  try { const value = JSON.parse(storage.getItem(demoIntentKey) || 'null'); return value?.expires > now ? validBusinessType(value.type) : null; } catch { return null; }
}
