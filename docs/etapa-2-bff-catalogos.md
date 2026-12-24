# Etapa 2 — BFF de catálogos e imágenes

**Estado:** implementación local en `preview`; 30 migraciones de etapa 1 verificadas en Neon Preview. Etapa 2 añade una migración de registro verificado. Las pruebas unitarias y TypeScript pasan; falta aplicar la migración adicional en Neon aislado, ejecutar las suites reales y confirmar cuentas de proveedores. No se modificó producción.

## Contratos

Se mantienen las URLs y respuestas históricas, ampliadas con campos nuevos. Los nombres físicos de PostgreSQL no cambian. Los contratos nuevos reutilizan el mismo BFF y autorización, no una API paralela.

| Método | Ruta | Operación |
| --- | --- | --- |
| GET, POST | /api/establishments | Listar / crear establecimientos |
| GET, PATCH | /api/establishments/:id | Leer / editar negocio |
| PATCH | /api/establishments/:id/archive | {archive: boolean}, conserva límites del plan |
| GET | /api/catalogs/establishment/:id | Catálogos con secciones e ítems |
| POST | /api/catalogs | Crear con establishmentId (o restaurant_id) |
| GET, PATCH, DELETE | /api/catalogs/:id | Leer, editar, eliminar |
| PATCH | /api/catalogs/:id/publish | {publish: boolean} |
| PATCH | /api/catalogs/:id/archive | {archive: boolean}; usa active, conserva is_published |
| POST | /api/catalogs/:id/duplicate | {name, slug?}, siempre borrador, slug nuevo |
| GET, POST | /api/catalogs/:id/sections | Secciones |
| PATCH | /api/catalogs/:id/sections/reorder | {ids: uuid[]} |
| PATCH, DELETE | /api/sections/:id | Editar / eliminar sección |
| GET, POST | /api/sections/:id/items | Leer / crear ítems |
| PATCH | /api/sections/:id/items/reorder | {ids: uuid[]} |
| GET, PATCH, DELETE | /api/items/:id | Leer / editar / eliminar ítem |
| PUT | /api/items/:id/images | {assetIds: uuid[]}, máximo 5 en el orden solicitado |
| GET anónimo | /api/catalogs/public/:businessSlug/:catalogSlug | Contenido publicado y habilitado |
| GET anónimo | /api/establishments/public/:slug | Directorio para el QR general |

Los alias anteriores /api/restaurants y /api/menus siguen funcionando. No se altera el QR o URL pública anterior. La nueva ruta visual del selector general corresponde a etapa 4. La edición de slugs de establecimientos se rechaza para preservar QR impresos. Las operaciones de creación de establecimientos + atributos y de ítems + galería se ejecutan en una sola transacción con SET LOCAL ROLE y usuario obtenido de Neon Auth. La galería rechazada revierte también los cambios del ítem. Todo acceso está sujeto al RLS existente.

Ejemplo de catálogo (POST /api/catalogs):

```json
{"establishmentId":"<uuid>","name":"Productos y asesorías","catalogType":"mixed","contact":{"mode":"inherit"}}
```

Ejemplo de ítem de servicio (POST /api/sections/:id/items):

```json
{"name":"Asesoría","itemType":"service","priceMode":"quote","durationMinutes":45,"serviceModality":"remote","status":"available","contact":{"mode":"custom","url":"https://example.com/reservar"},"imageAssetIds":[]}
```

- `business_type`, `industry`, `no_physical_location` y `contact` se incorporan al establecimiento y a sesión del panel.
- `catalogType`, `itemType`, `priceMode`, `status`, `contact`, `effectiveContact`, `images`, `durationMinutes`, `serviceModality` y atributos de producto se incorporan a DTOs. Los valores antiguos se mantienen. Los precios sin monto permanecen NULL; al cambiar a gratuito/consultar se limpia monto y descuento si no se enviaron explícitamente. Para cambiar un tipo de ítem, se deben limpiar los atributos incompatibles.
- Modos de contacto: inherit, disabled y custom (teléfono E.164 o URL HTTPS). La proyección pública aplica la herencia de etapa 1; la lectura privada del catálogo completo calcula la misma precedencia.
- `imageAssetIds` permite incluir la galería al crear o editar el ítem; no combinarlo con la portada heredada `image` / `imageAssetId`. Las galerías se ordenan y la primera es portada. El registro de activos es deduplicado por negocio + URL.
- Los nuevos rubros aún no deben publicarse comercialmente desde el editor antiguo: sus interfaces, etiquetas de precio y galerías se diseñan en etapas 3 y 4. El BFF no convierte un precio NULL en cero.

## Proveedores

| Capacidad | ImageKit | Cloudinary | HTTPS público |
| --- | --- | --- | --- |
| Conexión | endpoint + clave privada; clave pública para carga | cloud name + API key + API secret | URL base |
| Explorar | paginación offset | paginación cursor, prefijo de public ID | no |
| Carga directa | V2 JWT con campos firmados y validación de MIME/tamaño en proveedor | firma SHA-256, formatos permitidos, public ID único sin sobreescritura | no |
| Confirmar | consulta autenticada de fileId | consulta autenticada de public_id | enlace manual |
| Uso | almacenamiento y transferencia según uso de cuenta | métricas/limites devueltos por API | no |
| Entrega | transformación de URL | transformación de URL | URL original |

- Una única conexión activa por cuenta, intercambiable. Antes de sustituir se comprueban las credenciales mediante API; para origen HTTPS público solo se valida sintaxis, no se realiza fetch del dominio arbitrario. El cambio de proveedor conserva URLs e identidad histórica de activos.
- Claves privadas cifradas mediante AES-256-GCM y ligadas al negocio. No se retornan ni se registran en logs. Las conexiones ImageKit antiguas con clave privada sin clave pública continúan funcionando para explorar; pueden actualizarse con clave pública para carga. Debe existir MENUPRO_IMAGE_ENCRYPTION_KEY en Preview.
- Los adaptadores usan dominios fijos, no siguen redirecciones y tienen timeout. El loader puro `src/lib/provider-image-loader.mjs` obtiene una URL optimizada a partir de la referencia histórica; se conectará al renderizado en etapas 3 y 4, sin pasar por el optimizador de Vercel.
- Cloudinary tiene una diferencia: un preset no permite imponer el tamaño máximo de aplicación por archivo antes del almacenamiento. MenuPro comprueba 5 MB antes de autorizar y tras consultar metadata, pero un cliente manipulado puede subir un archivo mayor a la cuenta externa antes del rechazo. Por este motivo, carga directa Cloudinary se limita inicialmente a propietarios/encargados. ImageKit autoriza a editores con acceso vigente usando checks firmados. El límite local inicial de 5 MiB y formatos JPEG, PNG, WebP, AVIF es una decisión técnica, revisable. No se borran archivos rechazados de la cuenta externa. Se puede reforzar la política de cuenta externa en etapas siguientes.
- ImageKit v2 usa JWT de 180 segundos; Cloudinary tiene la ventana propia del proveedor (hasta una hora), con ticket MenuPro de 30 minutos para confirmar. Reintentar la autorización genera otro nombre; reintentar la confirmación de la misma carga es idempotente. No hay archivos binarios en MenuPro.

### API de imágenes

| Método | Ruta | Operación |
| --- | --- | --- |
| GET | /api/images | Estado y capacidades, sin claves; enlace al panel externo |
| PUT, DELETE | /api/images/source | Probar y guardar, o desconectar |
| GET | /api/images/catalog?offset=0 / ?cursor=... | Explorar proveedor |
| GET | /api/images/assets?offset=0 | Activos registrados, incluyendo referencias históricas |
| POST | /api/images/assets | {url,name,externalId?}; manual o selección existente |
| GET | /api/images/usage | Métricas reales, solo propietarios/encargados; sin cuota inventada |
| POST | /api/images/upload/authorize | {name,mime,size}; devuelve uploadUrl, fields, ticket |
| POST | /api/images/upload/complete | {ticket,externalId}; consulta servidor externo y registra referencia |

Flujo de carga: el panel valida/selecciona archivo → BFF emite autorización y ticket vinculados a actor, negocio, conexión y destino → navegador crea FormData con los fields exactos y file y POST directo al proveedor → navegador envía solo ticket y fileId/public_id al BFF → BFF verifica imagen real (tamaño, tipo, ruta, visibilidad, origen) por API → registro transaccional y referencia reutilizable. La migración `20261224040000_menupro-verified-image-registration.sql` valida que la conexión no cambió durante la consulta al proveedor, usando hash de la configuración cifrada, y persiste el ID externo. El RPC existente continúa para compatibilidad. Enlaces manuales no reciben verificación de archivo real; solo origen HTTPS y ruta, sin requests a hosts arbitrarios.

Referencias consultadas: https://imagekit.io/docs/api-reference/upload-file/upload-file-v2 ; https://imagekit.io/docs/api-keys ; https://cloudinary.com/documentation/image_upload_api_reference ; https://cloudinary.com/documentation/upload_presets ; https://cloudinary.com/documentation/admin_api .

## Validación

- Confirmadas 30/30 migraciones de etapa 1 en Neon aislado.
- PostgreSQL 18 desechable: 31/31 migraciones, smoke SQL real de catálogos, aislamiento, galería y rechazo de registro tras cambio de conexión.
- TypeScript OK, 59/59 unitarias OK (8 nuevas); se ejecutaron mediante `pnpm exec` desde un directorio temporal con manifiesto pnpm independiente para eludir el error del lanzador del workspace, sin modificar dependencias ni lockfile.
- Ampliadas pruebas de Neon y Playwright real con catálogo mixto, precios NULL, ruta general, duplicación, registro público y rollback de creación al rechazar galería; pendientes de ejecutar tras aplicar la migración.
- Se intentó `pnpm db:migrate --validation` usando el mismo migrador del repositorio desde el lanzador temporal. Falló por DNS ENOTFOUND del endpoint aislado antes de conectar. No se aplicó vía otro mecanismo ni a producción.
- Los tests de proveedores usan respuestas simuladas; falta prueba de extremo a extremo con credenciales reales de cuentas de prueba. No se realizaron uploads reales ni pagos.

Desde `preview`, ejecutar:

```powershell
pnpm db:migrate --validation
pnpm db:status --validation
pnpm test:db
pnpm typecheck
pnpm test
pnpm test:auth
```

Esperar 31 migraciones aplicadas. Solo luego cerrar etapa 2. La etapa 3 incorporará las skills UX/UI y las nuevas interfaces; no se alteraron landing, panel ni diseño público en esta etapa.
