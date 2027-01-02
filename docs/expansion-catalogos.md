# MenuPro — ampliación a catálogos digitales

**Acuerdo de producto y roadmap:** 24 de diciembre de 2026.  
**Estado al 31-12-2026:** etapas 1 a 6 implementadas (etapa 6 local); etapas 7 y 8 pendientes. Se comprobó que el despliegue de la etapa 5 está READY en Vercel Preview (commit `03cac5f`) y que Neon aislado registra 32 migraciones, incluidas las de etapas 2 y 5. Las validaciones aplazadas se conservan al final del roadmap.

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

Cada etapa requiere revisión de Diego antes de continuar. Los checks de implementación indican avance técnico documentado, no aceptación completa; los pendientes de validación se registran por separado. En etapa 2 se conservan los checks abiertos hasta verificar la integración real. No aplicar migraciones productivas ni desplegar `main` en esta fase. Las decisiones funcionales de imágenes I1-I3 están aprobadas; verificar APIs, permisos y límites concretos antes de diseñar la integración.

### 0 — Preparación de ambientes

Seguimiento operativo y resultados: [preparacion-preview.md](preparacion-preview.md). Rama remota y variables de Vercel configuradas, despliegue READY; pendientes health autenticado y pruebas de integración.

- [x] 0.1 Verificar rama local/remota `preview`, base con `main` y publicar/vincular cuando corresponda; respetar cambios no relacionados.
- [x] 0.2 Configurar Vercel Preview y Neon aislado; autenticación independiente y credenciales ignoradas. La suite de auth/permisos usa `menupro-migration-validation`.
- [ ] 0.3 Desactivar cobros, comunicaciones y tareas productivas en ambientes de prueba; verificar aislamiento y preparar datos sintéticos. **Revalidación:** aislamiento de Preview confirmado; revisar herencia de credenciales en lanzador local.
- [ ] 0.4 Establecer baseline de pruebas y regresión de QR, cartas, PDF, autenticación, suscripciones, imágenes y admin. **Revalidación:** 76/76 unitarias, TypeScript y build OK; pendientes suites Neon/Playwright y health remoto.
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

**Validación etapa 4 (28-12-2026):** Diego posterga expresamente (1) el escaneo/acceso anónimo desde un dispositivo no reconocido por Vercel, debido a la protección del despliegue, y (2) la verificación de herencia y personalización del contacto. No se consideran pruebas realizadas ni fallos confirmados. Se permite avanzar a etapa 5; el cierre integral queda pendiente.

### 5 — Administración de la plataforma

- [x] 5.1 Listados y detalle de negocios, rubros, catálogos, filtros y métricas segmentadas.
- [x] 5.2 Invitaciones y demos por rubro, plantillas iniciales, prevención de abuso y auditorías.
- [x] 5.3 Diagnóstico de proveedores de imágenes, errores y estado de conexión sin revelar secretos ni asumir propiedad de archivos externos.
- [x] 5.4 Adaptar notificaciones y herramientas operativas/comerciales.
**Salida:** administración puede gestionar clientes de cualquier rubro sin obtener acceso indebido a sus proveedores de imágenes.

**Avance etapa 5 (local, 2026-12-28):** directorio segmentado con filtros y métricas globales de la selección, detalle de catálogos y proveedor, demos asistidas por rubro, prevención de invitaciones duplicadas, control de frecuencia y auditoría. El rubro se conserva durante la revisión y determina la plantilla inicial. Los diagnósticos de imágenes muestran únicamente estado histórico y recuentos de referencias; no permiten consultar credenciales, archivos ni cuota externa. Invitaciones y notificaciones de demo adaptadas al catálogo. Nueva migración aditiva: `migrations/neon/20261228010000_menupro-admin-catalogs.sql`. Validación de esquema y permisos en PostgreSQL local mediante `tests/neon/admin-catalogs.mjs` (incluye demo directa y revisada, aislamiento entre negocios y proyección sin claves). 68 pruebas automatizadas superadas y revisión de navegador con datos simulados en móvil y escritorio. Pendiente aplicar y verificar en Neon aislado antes de preview; no se ha modificado Neon ni desplegado nada. La etapa 4 y la integración real de ImageKit conservan sus pendientes.

**Aceptación etapa 5 — checklist de Preview (pendiente):**

- [ ] V5.0 Infraestructura: antes de publicar, comprobar que Preview apunta a Neon aislado, que cobros y comunicaciones comerciales están deshabilitados y que no hay datos sensibles accesibles anónimamente. Aplicar y verificar las migraciones en la rama de validación, incluida la de etapa 5. Confirmar despliegue y health.
- [ ] V5.1 Admin → Negocios: buscar por nombre, correo e ID; filtrar por rubro, tipo de catálogo, acceso y proveedor (incluidos sin proveedor y error); combinar, limpiar filtros y comprobar estado vacío. Contrastar métricas con los negocios de prueba; comprobar paginación si hay más de 50 registros, sin confundir totales con los de la página.
- [ ] V5.2 Detalle de negocio: verificar establecimientos (incluidos sin dirección física), equipo, suscripción, invitaciones, solicitudes y pagos; revisar tipos, cantidad de ítems y estados de catálogo (borrador, publicado con/sin acceso y archivado). Un negocio con varios rubros debe aparecer correctamente en los filtros correspondientes.
- [ ] V5.3 Admin → Solicitudes: preparar una demo asistida con un rubro distinto de gastronomía; verificar que queda sin iniciar y que se genera un enlace. Usar solo destinatarios de prueba controlados; con correos deshabilitados no esperar un envío real. Aceptar con la cuenta destinataria, confirmar el rubro, aceptar términos y comprobar los 15 días y el catálogo inicial en borrador correspondiente al rubro; probar también gastronomía, productos, servicios, mixto y otro según disponibilidad.
- [ ] V5.4 Control de abuso: repetir la preparación de una invitación pendiente y comprobar rechazo sin duplicados. Generar otra solicitud para una identidad de prueba que ya usó su demo, revisar los antecedentes y filtrar por rubro/estado; aprobar una solicitud y denegar otra, con motivo. Confirmar que la aprobación conserva el rubro y genera la plantilla correspondiente, y que una solicitud resuelta no puede volver a resolverse. La denegación no activa la demo.
- [ ] V5.5 Diagnóstico de imágenes: verificar negocio sin proveedor, proveedor conectado y último estado registrado (correcto/error, si existen datos de prueba), fecha/operación y recuentos de referencias desvinculadas. No interpretar el diagnóstico como disponibilidad en vivo. No deben mostrarse claves, archivos privados, URL base privada ni cuota externa. La prueba con proveedor real sigue separada.
- [ ] V5.6 Permisos: abrir una sesión de propietario/editor sin privilegios de plataforma y una sesión anónima; validar que no pueden consultar endpoints administrativos, ver datos de otros negocios ni aceptar invitaciones destinadas a otro correo. Confirmar que los clientes conservan su panel y sus catálogos habituales. La protección Vercel no sustituye esta prueba.
- [ ] V5.7 Auditoría y regresión comercial: revisar registros de preparación, aceptación, solicitud, inicio y resolución de demo con actor/fecha/negocio y rubro cuando corresponda; no exponer secretos. Verificar textos/enlaces de invitación y notificaciones con un entorno de prueba, y que planes, transferencias, alertas y registros siguen cargando sin iniciar cobros ni enviar correos reales.
- [ ] V5.8 UX: comprobar escritorio y móvil (filtros, detalle, formularios, estados de carga/error/vacío y legibilidad); registrar incidencias y confirmar aceptación con Diego.

Comandos de verificación en el entorno aislado; nunca ejecutar el migrador sin `--validation` para estas pruebas:

```powershell
pnpm db:migrate --validation
pnpm db:status --validation
pnpm test:db
pnpm exec node tests/neon/admin-catalogs.mjs
pnpm typecheck
pnpm test
pnpm test:auth
pnpm run build
```

El build debe ejecutarse con configuración de validación, no con secretos productivos. La prueba SQL específica revierte sus datos de prueba; la suite de autenticación está restringida a la rama de validación. Si falla la conectividad o queda una migración pendiente, no considerar la etapa aceptada ni publicar un Preview incompatible con el esquema.

### 6 — Suscripciones y reglas comerciales

- [x] 6.1 Generalizar planes, límites de establecimientos y controles de vigencia; conservar valores, modalidades, descuentos y renovación.
- [x] 6.2 Adaptar alta, reducción de plan, archivado, suspensión, reactivación y expiración de demos.
- [ ] 6.3 Validar Mercado Pago, documentos fiscales, comunicaciones y que el proveedor de imágenes no introduce cargos MenuPro adicionales.
**Salida:** mismo comportamiento de facturación por negocio, independientemente de su rubro o de su proveedor externo.

**Avance etapa 6 (local, 31-12-2026):** motor comercial reutilizado sin cambiar precios ni switches de lanzamiento. Cupos genéricos y fase de acceso derivados en PostgreSQL; el pago anticipado del primer período no adelanta el cupo de Grupo durante la demo; la gracia y las cortesías no conceden permisos de biblioteca por sí solas. Creación y archivado serializados con el cambio de plan; se protege el establecimiento elegido para Local. El panel muestra cupos efectivos, cambio programado y estados de acceso; acepta el contrato genérico manteniendo aliases anteriores. Se mantiene la separación del proveedor de imágenes y la facturación fiscal existente. Nueva migración `20261231010000_menupro-commercial-catalogs.sql` con regresión comercial en PostgreSQL desechable y 72 pruebas unitarias aprobadas. Se pospone la validación externa (6.3), la migración y comprobación en Neon aislado y aceptación en Preview. Ver [etapa-6-comercial.md](etapa-6-comercial.md).

### 7 — Landing, marketing y SEO

- [x] 7.1 Propuesta transversal de catálogos digitales por QR; mantener identidad MenuPro y landing gastronómica/SEO local existentes.
- [x] 7.2 Demos navegables de gastronomía, productos y servicios (también mixto); landing por solución, precios y contacto.
- [x] 7.3 Metadatos, sitemap, canonical, datos estructurados y SEO local progresivo; revisar textos, privacidad, términos y material promocional.
**Salida:** visitante identifica su solución y puede iniciar una demo adecuada al rubro sin perder las rutas de SEO gastronómico.

**Avance etapa 7 (local, 31-12-2026):** landing transversal, páginas por solución, cuatro demos estáticas con el renderizador público y acciones de contacto simuladas, registro con preferencia de rubro, precios y textos adaptados, rutas gastronómicas preservadas, SEO local ampliado y metadatos/OG/sitemap/JSON-LD. TypeScript, 76 pruebas unitarias, build y navegador local correctos; revisión visual de escritorio, móvil y modo oscuro. Sin migración ni despliegue. Checklist de aceptación V7.1–V7.7 y material promocional en [etapa-7-marketing-seo.md](etapa-7-marketing-seo.md). Pendiente validación funcional en Preview y revisión editorial/jurídica definitiva.

### 8 — Validación integral y entrega

- [ ] 8.1 `pnpm typecheck`, `pnpm test`, `pnpm test:db`, `pnpm test:auth`, `pnpm run build` en ambiente previsto, sin cobros ni emails reales.
- [ ] 8.2 E2E por rubro y catálogo mixto, duplicación, herencia, límite de imágenes concurrente, carga directa y aislamiento por negocio, acceso en demo y bloqueo tras expiración, cambio de proveedor con conservación de referencias, fuentes externas y QR/URL/PDF previos.
- [ ] 8.3 Auditoría UX/UI, accesibilidad, móvil/escritorio, modo oscuro y medición Lighthouse; revisar entregas de imágenes sin transformaciones Vercel cuando corresponda.
- [ ] 8.4 Validación funcional de Diego en Preview; documentar incidencias y corregir bloqueantes.
- [ ] 8.5 Plan de respaldo, migración productiva y rollback; PR `preview` → `main` exclusivamente con aprobación.
**Salida:** aceptación explícita y despliegue controlado; no desplegar antes de concluir las pruebas.

### Pendientes acumulados - 31-12-2026

| Etapa | Pendiente | Estado |
| --- | --- | --- |
| 0 | Confirmar `/api/health` desde Preview, aislamiento efectivo de tareas/cobros/comunicaciones y ejecutar baseline de integración y regresión. | Sin cierre documentado |
| 1 | Ninguno propio registrado: 30 migraciones verificadas en Neon aislado, etapa aceptada. | Cerrada |
| 2 | Ejecutar suites reales de DB/Auth y contratos/aislamiento/rollback. Migración `20261224040000_menupro-verified-image-registration.sql` registrada como aplicada en Neon aislado; falta verificar checksums con el migrador. | Implementada; integración pendiente |
| 2–4 | Validación real con ImageKit (postergada por Diego en etapa 3) y Cloudinary: conectar, explorar, cargar/verificar, consultar uso si está soportado, reemplazar/desconectar y conservar referencias, permisos y vigencia; comprobar HTTPS manual y errores/fallback. | Postergada ImageKit; resto pendiente |
| 3 | Completar regresión integral en navegador, especialmente demos en revisión y plantillas iniciales (cubiertas por implementación de etapa 5, aún por validar); revisar traducciones y manual. | Etapa aceptada con pendientes |
| 4 | Acceso anónimo a carta/catálogo desde QR individual y general en dispositivo no reconocido por Vercel; conservar QR anteriores. | Postergado por Diego |
| 4 | Herencia y personalización de contacto establecimiento → catálogo → ítem, incluidos desactivación y precedencia de teléfono/enlace. | Postergado por Diego |
| 4 | Validar accesibilidad, rendimiento, móvil/escritorio, proveedor no disponible, estados ocultos/no publicados, suscripción suspendida y PDF con datos reales de Preview. | Sin cierre documentado |
| 5 | Suite específica de admin en Neon aislado y aceptación funcional V5.0–V5.8. Migración registrada como aplicada y despliegue Preview READY. | Implementada y desplegada; aceptación pendiente |
| 6 | Aplicar/verificar la nueva migración en Neon aislado, suites DB/Auth y comercial; verificar pagos, documentos y avisos con proveedores en ambientes de prueba (sin cobros ni emails reales); validar los cupos y reducción en navegador. | Implementada en local; validación externa pendiente |
| 7 | Validación funcional en Preview (V7.1–V7.7), revisión editorial/jurídica y comprobación SEO en producción después de autorización de etapa 8. | Implementada en local; aceptación pendiente |
| 8 | Validación integral/entrega. | Etapa futura |

El 31-12-2026 se consultó Neon/Vercel: 32 migraciones registradas en la rama aislada y etapa 5 READY. No se ejecutaron nuevas migraciones remotas ni se desplegó la etapa 6. Los registros de aplicación no equivalen a aceptación de las pruebas funcionales.

## 5. Criterios transversales

- `pnpm` exclusivamente; leer documentación versionada de Next.js en `node_modules/next/dist/docs/` antes de cambiar comportamiento del framework. Cumplir `AGENTS.md`.
- Usar `.agents/skills/frontend-design` (plan visual y revisión de diseño) y `.agents/skills/web-design-guidelines` (auditoría, consultando sus guías vigentes) en etapas 3, 4, 5, 7 y 8. Preservar marca, tipografía, sistema visual y consistencia; revisar capturas reales de cada flujo.
- Migraciones compatibles y aditivas cuando sea posible; no modificar migraciones históricas ni objetos de otros proyectos. Proteger integridad y compatibilidad antes de retirar endpoints/tablas anteriores.
- Validación por etapa, registro de pendientes y decisiones no aprobadas. No asumir que una capacidad de un proveedor es común a todos.
- Fuera de alcance: comercio electrónico y pagos de productos/servicios, stock por cantidades, agenda de reservas propia, POS, fidelización, variantes avanzadas, almacenamiento centralizado y contratación automática de planes de imágenes por MenuPro.
