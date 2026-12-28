# MenuPro — ampliación a catálogos digitales

**Acuerdo de producto y roadmap:** 24 de diciembre de 2026.  
**Estado:** alcance funcional cerrado; implementación pendiente en `preview`.  
Complementa [las reglas de negocio vigentes](reglas-de-negocio.md) y [la biblioteca externa de imágenes](imagenes-externas.md). No acredita cambios ya desplegados. Las reglas comerciales anteriores se mantienen salvo la generalización explícita de establecimientos y catálogos.

## 1. Alcance aprobado

- MenuPro conserva su marca y especialización gastronómica, y amplía su propuesta a catálogos de productos y servicios mediante QR.
- Una cuenta de negocio conserva sus integrantes, suscripción y facturación. Puede gestionar establecimientos físicos, marcas o negocios sin atención presencial conforme a su plan. En interfaz se usa «Mi negocio».
- Un establecimiento puede tener simultáneamente cartas gastronómicas, catálogos de productos, de servicios y mixtos. El rubro no limita los tipos de catálogo que puede crear.
- Un catálogo mixto permite combinar ítems de distintos tipos. El tipo de cada ítem define sus atributos y presentación.
- El alcance de ventas es publicación, visualización, contacto por WhatsApp y enlaces externos de compra, cotización o reserva. Sin carrito, checkout, pagos de terceros, inventario por cantidades ni agenda interna en esta fase.
- Disponibilidad: disponible, no disponible (agotado para productos/platos), oculto. El estado no disponible conserva el ítem visible; oculto lo excluye de la vista pública.
- Modalidades de precio: fijo, desde, gratuito y consultar. Descuentos solo sobre precios numéricos; gratuito y consultar no exigen monto. No interpretar un precio ausente como cero.
- Contacto configurable con herencia establecimiento → catálogo → ítem; posibilidad de personalizar en cada nivel. La interfaz distinguirá heredar, personalizar y desactivar; se validarán URLs y destinos.
- Cada ítem admite hasta cinco imágenes, ordenables, con una portada. Las imágenes son opcionales.
- Se permite duplicar catálogos con secciones e ítems. Propuesta técnica: duplicados como borradores con IDs y slugs nuevos, sin cambiar el original ni copiar físicamente imágenes del mismo negocio.
- QR individual por catálogo y QR general del establecimiento con selector de catálogos publicados; cubrir estados vacíos, suspendidos y no publicados. Conservar URLs, identificadores y QR existentes.
- Los administradores autorizados de cada negocio pueden conectar y gestionar su propio proveedor de imágenes. Se permite una fuente activa por cuenta comercial, intercambiable, y la carga directa desde MenuPro hacia ese proveedor cuando admita cargas. La conexión y gestión estarán disponibles durante la demo activa de 15 días y durante los períodos pagados habilitados. La contratación, almacenamiento, transferencia y ampliaciones de capacidad pertenecen a ese negocio y su proveedor, no a MenuPro.

## 2. Planes y reglas comerciales

| Plan | Mensual bruto (CLP) | Anual bruto (CLP) | Establecimientos activos | Catálogos |
| --- | ---: | ---: | ---: | --- |
| Demo | Gratis, 15 días | — | 1 | Ilimitados |
| Local | 9.990 | 99.900 | 1 | Ilimitados |
| Grupo | 24.990 | 249.900 | 3 | Ilimitados por establecimiento |

Los tipos de catálogo no tienen recargo por rubro. Se mantiene la facturación, vigencia, descuentos de bienvenida, cancelaciones, gracia, archivado, retención y prevención de abuso descritos en las reglas vigentes. Se adaptarán los límites y el lenguaje de restaurantes a establecimientos. Para más de tres establecimientos se mantiene la cotización asistida. El plan del proveedor de imágenes es independiente de la suscripción de MenuPro; MenuPro no contrata ni cambia planes externos automáticamente.

## 3. Arquitectura objetivo

Una sola aplicación Next.js (landing, panel y BFF), Neon Auth y PostgreSQL con aislamiento por negocio. Jerarquía: cuenta de negocio → establecimiento → catálogo → sección → ítem. Se reutilizan miembros, planes, facturación, QR, personalización, publicación, PDF, ordenamiento y activos existentes.

Modelo objetivo conceptual (los nombres físicos se confirmarán durante el diseño de migración; no se renombrarán tablas a ciegas):

| Actual | Objetivo |
| --- | --- |
| `menupro_businesses` | Cuenta comercial, se conserva |
| `menupro_restaurants` | `menupro_establishments` |
| `menupro_menus` | `menupro_catalogs` |
| `menupro_menu_sections` | `menupro_catalog_sections` |
| `menupro_menu_items` | `menupro_catalog_items` |
| `menupro_image_sources`, `menupro_image_assets` | Se reutilizan y amplían |
| Imagen única de ítem | Relación ordenada ítem-activo (máximo 5, portada) |

Campos compartidos: nombre, descripción, modalidad y monto de precio cuando corresponda, descuento, disponibilidad, visibilidad, etiquetas, orden y contacto. Atributos de gastronomía (nutrición, preparación, preferencias alimentarias); de producto (unidad, marca y SKU opcional); de servicio (duración, modalidad y reserva externa). Variantes e inventario avanzado quedan fuera del MVP. Definir restricciones y atributos concretos en etapa 1.

### Imágenes administradas por el negocio (BYO provider)

La base actual ya conecta una fuente por cuenta comercial: ImageKit con clave restringida de lectura, o una dirección HTTPS pública con selección manual. Hay una biblioteca, activos, validación de origen y cifrado de claves. La conexión es opcional; actualmente requiere un período pagado válido y la selección de imágenes está sujeta a ese permiso. No se suben ni eliminan archivos externos desde MenuPro actualmente.

Objetivo: conservar originales en la cuenta del cliente; guardar en Neon metadatos, referencias y configuración de entrega, no copias de las fotografías. Reutilizar activos al duplicar. Conservar URLs anteriores al cambiar/desconectar una fuente y no borrar archivos externos automáticamente. Si el cliente amplía su plan en el proveedor, MenuPro sigue usando la misma conexión y se beneficia de la capacidad que el proveedor habilite sin modificar la suscripción MenuPro. Si cambia endpoint o clave, se ofrecerá reconexión.

Diseñar adaptadores de proveedor con capacidades explícitas: validación, exploración, carga directa, entrega optimizada y uso/cuota si existe API habilitada. ImageKit será el primer adaptador; se propone Cloudinary como segundo y mantener HTTPS/CDN propio como alternativa sin API de carga ni transformaciones garantizadas. No simular cuotas ni capacidades que el proveedor no expone. Un loader especializado genera URLs responsivas de tamaño/calidad/formato de cada proveedor; el CDN entrega directamente al navegador. No usar el optimizador de Vercel para esas imágenes compatibles; fallback seguro a URL original pública para proveedores sin transformaciones. La optimización de entrega reduce transferencia, no necesariamente los bytes de almacenamiento de los originales.

La configuración pertenece a la cuenta comercial y es reutilizable en sus establecimientos. Propietario/encargado configura; editor selecciona imágenes autorizadas y, como propuesta técnica de permisos, podrá cargar en el negocio con derecho de edición vigente; administrador de plataforma solo ve estado y diagnóstico sin claves. Verificar pertenencia, límites transaccionales, permisos mínimos de lectura y carga que permita el proveedor, confidencialidad de secretos, rotación, validación de HTTPS, prevención SSRF, límites de requests y ausencia de claves en URLs públicas/logs/respuestas. Los catálogos se pueden crear sin imágenes. Mostrar errores de conexión y límites de proveedor cuando sean detectables, enlace al panel externo y placeholder si un archivo no está disponible. No prometer continuidad cuando el proveedor deja de servir archivos.

**Decisiones de imágenes aprobadas (I1–I3):**

1. **Carga directa:** el usuario selecciona el archivo desde MenuPro y se envía a su cuenta externa. Se conserva la opción de seleccionar imágenes existentes. Para proveedores compatibles se prefiere autorización de carga temporal emitida por el BFF para que el navegador transfiera el archivo directamente, sin almacenar binarios en Neon/Vercel. El BFF verifica sesión, rol, vigencia, negocio y fuente activa antes de autorizar y valida la respuesta del proveedor antes de registrar el activo. Validar tipo real, tamaño, límites, destino y origen; gestionar reintentos y errores sin duplicar referencias. Si no existe API de carga en el proveedor, indicar esa limitación y permitir enlazar archivos públicos existentes; no prometer carga universal.
2. **Demo:** habilitar conexión, exploración, carga y selección durante la demo activa de 15 días y los períodos pagados habilitados; aplicar controles de acceso también al BFF y RLS. Al expirar la demo, impedir nuevas conexiones/cargas/asignaciones hasta obtener acceso vigente; no eliminar archivos externos ni perder referencias registradas. Mantener las demás reglas de vigencia previas donde no se hayan cambiado explícitamente (cortesías y gracia no amplían por sí solas el derecho de biblioteca; desconexión autorizada sigue disponible).
3. **Proveedor único e intercambiable:** una única fuente activa por cuenta comercial, compartida por sus establecimientos. Probar la nueva conexión antes de sustituir la actual, eliminar las credenciales almacenadas de la fuente anterior (el cliente puede revocarlas en su proveedor) y conservar referencias y URLs de activos ya usados. No copiar ni borrar automáticamente imágenes en servicios externos. Si se revoca una clave, cambiarla sin tener que alterar los catálogos. Los loaders de activos previamente registrados deben poder resolver su proveedor original incluso después del cambio, sin necesitar su clave privada para la entrega pública.

La optimización de entrega es independiente de una posible compresión previa a la carga, cuyos límites y calidad se definirán en la implementación para no desperdiciar almacenamiento. No hay cambios de facturación ni compras de capacidad en nombre del cliente. La arquitectura permite ampliar proveedores sin tocar el resto de catálogos.

Referencias de proveedores: [ImageKit: claves y permisos](https://imagekit.io/docs/api-keys), [ImageKit: parámetros de uso y facturación](https://imagekit.io/docs/how-pricing-works), [Cloudinary: optimización de imágenes](https://cloudinary.com/documentation/image_optimization).

## 4. Roadmap definitivo de implementación

Cada etapa requiere revisión de Diego antes de continuar. Marcar tareas solo después de validar. No aplicar migraciones productivas ni desplegar `main` en esta fase. Las decisiones funcionales de imágenes I1–I3 están aprobadas; verificar APIs, permisos y límites concretos antes de diseñar la integración.

### 0 — Preparación de ambientes

Seguimiento operativo y resultados: [preparacion-preview.md](preparacion-preview.md). Rama remota y variables de Vercel configuradas, despliegue READY; pendientes health autenticado y pruebas de integración.

- [x] 0.1 Verificar rama local/remota `preview`, base con `main` y publicar/vincular cuando corresponda; respetar cambios no relacionados.
- [x] 0.2 Configurar Vercel Preview y Neon aislado; autenticación independiente y credenciales ignoradas. La suite de auth/permisos usa `menupro-migration-validation`.
- [ ] 0.3 Desactivar cobros, comunicaciones y tareas productivas en ambientes de prueba; verificar aislamiento y preparar datos sintéticos.
- [ ] 0.4 Establecer baseline de pruebas y regresión de QR, cartas, PDF, autenticación, suscripciones, imágenes y admin.
**Salida:** ambiente y pruebas de referencia operativos sin tocar producción.

### 1 — Base de datos y migración compatible

Seguimiento: [etapa-1-catalogos.md](etapa-1-catalogos.md). Diego aceptó la etapa 1 y autorizó avanzar; se verificaron las 30 migraciones aplicadas en Neon aislado antes de comenzar la etapa 2.

- [x] 1.1 Inventariar esquema real, dependencias y funciones de negocio; decidir transición de nombres físicos y compatibilidad.
- [x] 1.2 Modelar establecimientos, catálogos y tipos de ítem; atributos específicos, restricciones de modalidades de precio y estados.
- [x] 1.3 Modelar herencia de contacto, QR general, publicación y duplicación atómica.
- [x] 1.4 Ampliar fuentes/activos de imágenes y asociación ordenada de hasta cinco imágenes por ítem; migrar imagen única existente. Preservar identidad del proveedor de cada activo histórico, mantener una fuente activa por cuenta y habilitar autorización de imágenes durante la demo activa.
- [x] 1.5 Adaptar límites de suscripción, archivado y prevención de abuso por establecimiento; preservar funciones comerciales.
- [x] 1.6 RLS, grants, índices y funciones prefijados `menupro_`; validar asociaciones y acceso público limitado a contenido publicado y habilitado.
- [x] 1.7 Migraciones nuevas en `migrations/neon/` con `pnpm db:migrate`, primero en rama aislada; preservar IDs, slugs, catálogos y QR anteriores.
**Salida:** esquema y migración verificables, sin pérdida de datos ni filtración entre negocios.

### 2 — BFF y compatibilidad

Seguimiento: [etapa-2-bff-catalogos.md](etapa-2-bff-catalogos.md). Contratos y adaptadores implementados localmente; 59 pruebas unitarias y TypeScript OK. Pendiente aplicar la migración de registro verificado en Neon aislado, correr suites de integración y validar carga real con proveedores.

- [ ] 2.1 Servicios/endpoints genéricos y contratos de establecimiento, catálogo, sección e ítem; compatibilidad temporal con rutas anteriores.
- [ ] 2.2 Esquemas Zod por tipo de ítem, modalidades de precio y contacto; CRUD, reordenar, duplicar, publicar y archivar.
- [ ] 2.3 Consultas públicas de catálogo y selector general; preservación de rutas antiguas y autorización de vigencia.
- [ ] 2.4 Adaptadores de imágenes, configuración, prueba de conexión, cambio de fuente, referencias y loaders; validar proveedores y permisos. Implementar carga directa autorizada, registro verificado, consulta uso/cuota cuando la API lo permita y fallback de enlace manual.
- [ ] 2.5 Control transaccional de límites e integridad de imágenes; mantener deduplicación y evitar copiar archivos externos durante duplicación.
- [ ] 2.6 Pruebas de contratos, seguridad, aislamiento y errores externos.
**Salida:** operaciones nuevas y existentes funcionan con Neon Auth, `SET LOCAL ROLE` y usuario derivado de sesión, nunca del request.

### 3 — Panel del negocio (UX/UI)

- [x] 3.1 Onboarding por rubro, establecimientos sin dirección física, tablero y terminología adaptativa («Mi negocio», cartas o catálogos).
- [x] 3.2 Selector de establecimientos, creación y edición de catálogos mixtos; plantillas por rubro y duplicación.
- [x] 3.3 Editor de secciones e ítems por tipo; contacto heredado/personalizado, precios, disponibilidad y estados.
- [x] 3.4 Biblioteca y conexión/cambio de proveedor por negocio, carga directa, progreso y errores, selección y orden de hasta cinco imágenes, portada, diagnóstico y enlaces para gestionar cuenta/capacidad externa; habilitar durante demo activa.
- [x] 3.5 Previsualización, QR individual y general, PDF y tour de onboarding; textos, traducciones, accesibilidad, cargas y errores.
**Salida:** un propietario crea, edita, duplica y publica los tres tipos de contenido (y catálogos mixtos) con o sin imágenes sin perder funciones anteriores.

**Avance etapa 3 (preview, 2026-12-26):** panel de catálogos, tipos de ítem y precio, contacto por nivel, plantillas de secciones, duplicación, biblioteca externa y carga directa, galería (máximo 5), QR y PDF implementados. El QR general corresponde al establecimiento activo y usa el directorio público del BFF. La presentación pública genérica es inicial; el diseño específico de la etapa 4 se mantiene pendiente. La demo guarda el rubro tras activar el acceso por RLS; las solicitudes en revisión y la carta inicial de ejemplo conservan el flujo anterior. Falta validar el flujo completo en navegador, con cuentas reales de proveedores, y revisar traducciones y manual.

**Validación etapa 3:** aceptada por el propietario el 27-12-2026. La prueba real con ImageKit se pospone expresamente; no se considera ejecutada. Se mantienen los pendientes técnicos de demo en revisión y manual/traducciones documentados arriba.

### 4 — Experiencia pública

- [x] 4.1 Renderizado común adaptable: carta gastronómica existente, productos en lista/cuadrícula, servicios y catálogos mixtos.
- [x] 4.2 Imágenes responsivas y galería, portada, fallback sin foto, optimización directa mediante proveedor.
- [x] 4.3 Búsqueda/filtros pertinentes; precios, estados y CTAs de WhatsApp/enlaces externos con herencia.
- [x] 4.4 Selector público general, QR y enlaces estables, metadatos compartibles y PDF según rubro.
- [ ] 4.5 Verificar accesibilidad, navegación móvil, rendimiento y comportamiento ante proveedor caído, contenido oculto y suscripción suspendida.
**Salida:** escaneo anónimo de QR existente o nuevo muestra solo oferta publicada y habilitada, sin depender de credenciales privadas ni requerir cuenta.

**Avance etapa 4:** experiencia pública común para cartas, productos (cuadrícula/lista), servicios y mixtos; filtros y búsqueda, imágenes responsivas con fallback y galería, contactos efectivos, directorio QR y metadatos compartibles; PDF adaptado por rubro conserva autorización. Sin migraciones ni cambios en rutas QR. 67 pruebas automatizadas superadas; comprobación local de navegador móvil y escritorio con datos simulados (búsqueda, filtros, galería, imágenes fallidas, precios y ocultos). Pruebas reales de ImageKit pendientes; validar flujo anónimo, accesibilidad, rendimiento y vigencia de la suscripción en preview antes de cerrar la etapa.

### 5 — Administración de la plataforma

- [ ] 5.1 Listados y detalle de negocios, rubros, catálogos, filtros y métricas segmentadas.
- [ ] 5.2 Invitaciones y demos por rubro, plantillas iniciales, prevención de abuso y auditorías.
- [ ] 5.3 Diagnóstico de proveedores de imágenes, errores y estado de conexión sin revelar secretos ni asumir propiedad de archivos externos.
- [ ] 5.4 Adaptar notificaciones y herramientas operativas/comerciales.
**Salida:** administración puede gestionar clientes de cualquier rubro sin obtener acceso indebido a sus proveedores de imágenes.

### 6 — Suscripciones y reglas comerciales

- [ ] 6.1 Generalizar planes, límites de establecimientos y controles de vigencia; conservar valores, modalidades, descuentos y renovación.
- [ ] 6.2 Adaptar alta, reducción de plan, archivado, suspensión, reactivación y expiración de demos.
- [ ] 6.3 Validar Mercado Pago, documentos fiscales, comunicaciones y que el proveedor de imágenes no introduce cargos MenuPro adicionales.
**Salida:** mismo comportamiento de facturación por negocio, independientemente de su rubro o de su proveedor externo.

### 7 — Landing, marketing y SEO

- [ ] 7.1 Propuesta transversal de catálogos digitales por QR; mantener identidad MenuPro y landing gastronómica/SEO local existentes.
- [ ] 7.2 Demos navegables de gastronomía, productos y servicios; landing por solución, precios y contacto.
- [ ] 7.3 Metadatos, sitemap, canonical, datos estructurados y SEO local progresivo; revisar textos, privacidad, términos y material promocional.
**Salida:** visitante identifica su solución y puede iniciar una demo adecuada al rubro sin perder las rutas de SEO gastronómico.

### 8 — Validación integral y entrega

- [ ] 8.1 `pnpm typecheck`, `pnpm test`, `pnpm test:db`, `pnpm test:auth`, `pnpm run build` en ambiente previsto, sin cobros ni emails reales.
- [ ] 8.2 E2E por rubro y catálogo mixto, duplicación, herencia, límite de imágenes concurrente, carga directa y aislamiento por negocio, acceso en demo y bloqueo tras expiración, cambio de proveedor con conservación de referencias, fuentes externas y QR/URL/PDF previos.
- [ ] 8.3 Auditoría UX/UI, accesibilidad, móvil/escritorio, modo oscuro y medición Lighthouse; revisar entregas de imágenes sin transformaciones Vercel cuando corresponda.
- [ ] 8.4 Validación funcional de Diego en Preview; documentar incidencias y corregir bloqueantes.
- [ ] 8.5 Plan de respaldo, migración productiva y rollback; PR `preview` → `main` exclusivamente con aprobación.
**Salida:** aceptación explícita y despliegue controlado; no desplegar antes de concluir las pruebas.

## 5. Criterios transversales

- `pnpm` exclusivamente; leer documentación versionada de Next.js en `node_modules/next/dist/docs/` antes de cambiar comportamiento del framework. Cumplir `AGENTS.md`.
- Usar `.agents/skills/frontend-design` (plan visual y revisión de diseño) y `.agents/skills/web-design-guidelines` (auditoría, consultando sus guías vigentes) en etapas 3, 4, 5, 7 y 8. Preservar marca, tipografía, sistema visual y consistencia; revisar capturas reales de cada flujo.
- Migraciones compatibles y aditivas cuando sea posible; no modificar migraciones históricas ni objetos de otros proyectos. Proteger integridad y compatibilidad antes de retirar endpoints/tablas anteriores.
- Validación por etapa, registro de pendientes y decisiones no aprobadas. No asumir que una capacidad de un proveedor es común a todos.
- Fuera de alcance: comercio electrónico y pagos de productos/servicios, stock por cantidades, agenda de reservas propia, POS, fidelización, variantes avanzadas, almacenamiento centralizado y contratación automática de planes de imágenes por MenuPro.
