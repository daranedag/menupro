# Etapa 7 — Landing, marketing y SEO

## Implementación local (31-12-2026)

- La propuesta transversal conserva MenuPro, la identidad verde y amarilla, tipografías y modo claro/oscuro. El hero contiene un selector de ejemplos; las cuatro soluciones muestran beneficios y acceso a una demostración o registro. Se mantiene la landing gastronómica y su ejemplo anterior.
- `/soluciones`, `/menu-digital-restaurantes`, `/catalogo-digital-productos`, `/catalogo-digital-servicios` y `/catalogo-digital-mixto`.
- `/demo/gastronomia`, `/demo/productos`, `/demo/servicios` y `/demo/mixto` son datos sintéticos estáticos, sin autenticación ni consultas a la base de datos. Reutilizan el renderizador público; contactos simulados, sin números/enlaces reales, cobros ni reservas. Las demos están excluidas del sitemap y tienen `noindex`.
- `/app/register?rubro=...` acepta únicamente los cuatro tipos conocidos, conserva el rubro al llegar al formulario y guarda una preferencia editable durante un máximo de 24 horas en el navegador. No es una credencial ni modifica permisos; la selección del administrador y los establecimientos existentes conservan precedencia. La activación exitosa limpia la preferencia. Si cambia de navegador/dispositivo, puede elegir el rubro en el onboarding.
- `/precios`, `/contacto` y `/quienes-somos` generalizados. Se conservan valores, descuento de bienvenida, impuestos, disponibilidad de Grupo y anual, y reglas comerciales. Contacto por WhatsApp con mensaje prellenado por rubro, sin envío automático.
- Mantiene `/menu-digital-restaurantes-santiago` y `/menu-digital-restaurantes-valdivia`; suma `/catalogo-digital-santiago` y `/catalogo-digital-valdivia` con contenido contextual, sin afirmar sucursales físicas ni duplicar combinaciones de rubro/ciudad. El registro central permite ampliar ciudades cuando haya contenido útil y diferenciado.
- Metadata API (Next 16.4.3), canonical y OG/Twitter absolutos hacia `https://www.menupro.cl`, sitemap de páginas indexables, JSON-LD Organization, WebSite, SoftwareApplication y BreadcrumbList. En Preview y desarrollo se evita la indexación mediante robots/meta. No se cambian las rutas QR existentes ni su autorización.
- Nueva tarjeta social `public/images/og-catalogos.png` (1200×630) y generador reproducible `pnpm exec node scripts/generate-marketing-og.mjs`. Los textos de uso y privacidad describen los catálogos, proveedores de imágenes, publicación y enlaces externos; son ajustes de alcance, no una revisión jurídica integral. La pieza promocional previa exclusivamente gastronómica no se elimina.

## Criterios visuales

Skills aplicadas: `frontend-design`, `web-design-guidelines` (guía vigente consultada) y `ui-ux-pro-max` (búsquedas en el sistema de diseño, UX y stack Next.js). La recomendación general de página de conversión se adapta a MenuPro: propuesta y demo inmediatamente visibles, precios transparentes, navegación y CTA de baja fricción. No se cambia la identidad por una paleta genérica ni se inventa prueba social. Paleta: verde #234d3c, fondo #ffffff, tinta #20382e, verde suave #eff5f0, amarillo #f2d675, borde #dce5de. Bricolage Grotesque para títulos y DM Sans para texto. Distinción mediante el ejemplo de catálogo seleccionable, no animaciones decorativas ni tarjetas de métricas. Controles semánticos, foco visible, objetivos táctiles, enlaces descriptivos, adaptación móvil y movimiento reducido.

## Material promocional actualizado (propuesta)

**Mensaje transversal:** Tu negocio cambia. Tu catálogo también. Publica tus platos, productos o servicios con un QR y mantén tu oferta actualizada sin reimprimir. Prueba MenuPro gratis durante 15 días, sin tarjeta.

- Gastronomía: actualiza platos y precios sin cambiar tu QR. `/menu-digital-restaurantes`.
- Productos: muestra tu vitrina digital y disponibilidad y recibe consultas por tus canales habituales. `/catalogo-digital-productos`.
- Servicios: presenta precios, duración y modalidades; facilita el contacto o dirige a tu agenda externa. `/catalogo-digital-servicios`.
- Mixto: reúne productos, servicios y cartas en la oferta de un solo negocio. `/catalogo-digital-mixto`.

No se anuncian checkout para clientes finales, control de cantidades, agenda integrada ni almacenamiento central de imágenes; los costos del proveedor externo son independientes. No se han publicado campañas, redes sociales ni anuncios.

## Checklist de aceptación en Preview

- [ ] V7.1 Inicio, cabecera, navegación móvil, modo oscuro y selección de los cuatro rubros; comprobar enlaces y llamadas a la acción.
- [ ] V7.2 Abrir las cuatro demos como visitante no autenticado; búsqueda, filtros, disponibilidad, vista alternativa de productos, precio fijo/desde/gratuito/consultar y contacto simulado. Validar que no sale un mensaje ni se genera una reserva.
- [ ] V7.3 Desde cada solución/demo, iniciar registro; comprobar rubro preseleccionado en onboarding tras acceso por correo/Google con cuentas de prueba. Verificar que el rubro sigue siendo editable y que invitaciones asistidas conservan su precedencia. No activar cobros ni envío comercial real.
- [ ] V7.4 Precios de Local/Grupo y mensual/anual según controles administrativos, oferta de bienvenida, datos fiscales y límites; validar sin iniciar pagos.
- [ ] V7.5 Revisar textos, privacidad, términos y enlaces de contacto; aprobación editorial y jurídica antes de publicación definitiva.
- [ ] V7.6 Verificar URLs anteriores y locales nuevas (200), inválidas (404), canonical, metadata, sitemap y robots; revisar previsualización de tarjeta social. Preview no debe indexarse; después del lanzamiento, verificar producción y enviar sitemap a Search Console si corresponde.
- [ ] V7.7 Auditoría de accesibilidad y Lighthouse en Preview y regresión integral de etapa 8. La revisión visual local no sustituye esta aceptación.

## Comprobaciones locales

- `pnpm typecheck`: correcto. `pnpm test`: 76/76 (4 tests nuevos de rutas/metadata, demos estáticas y preferencia de onboarding). `pnpm build`: correcto utilizando exclusivamente la configuración de Neon aislada, sin cobros ni comunicaciones.
- `pnpm exec node tests/marketing-browser.mjs [directorio-capturas]`: comprobación automatizada sobre el build local. Recorre 15 URLs marketing, las cuatro demos, canonical/sitemap/robots, datos estructurados y tarjeta social; comprueba 404, filtros, vista lista, simulación de contacto, registro por rubro y redirección del panel sin sesión. Verifica ausencia de desbordamiento horizontal en 375/768/1024 y revisa capturas de escritorio/móvil/modo oscuro. La suite no crea cuentas ni activa ninguna demo de negocio.
- Hallazgos de revisión corregidos: `src/proxy.ts` (registro público perdía el parámetro antes de llegar al formulario), `src/app/design.css` (foco y objetivos táctiles, solapamiento del aviso en el ejemplo gastronómico, centrado de botones en móvil), `src/components/marketing/SolutionCards.tsx` (enlaces repetidos con nombre accesible por rubro). Las imágenes de las demos públicas son opcionales y las muestras actuales muestran el comportamiento sin foto; la galería con proveedores reales permanece pendiente (etapas 2–4).
- No se han ejecutado las suites DB/Auth completas, activación real de demo, comprobación externa de Search Console, Lighthouse ni revisión jurídica. Estos resultados no sustituyen la aceptación en Preview.

## Límites

No hay migraciones nuevas en etapa 7 ni cambios productivos. No se conceden nuevos permisos ni se ejecutan pagos o envíos. Los pendientes de las etapas 0–6 se conservan en `expansion-catalogos.md`.
