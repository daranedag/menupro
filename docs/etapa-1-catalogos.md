# Etapa 1 — Modelo de datos de catálogos

**Estado:** etapa aceptada por Diego. Antes de comenzar la etapa 2 se verificaron 30/30 migraciones aplicadas en la rama Neon Preview. Las incidencias y comandos de abajo corresponden al registro histórico de la implementación. No se modificó producción.

## Decisiones de compatibilidad

- Se conservan los nombres físicos `menupro_restaurants`, `menupro_menus`, `menupro_menu_sections` y `menupro_menu_items`. No se regeneran identificadores, slugs ni QR. No es necesario duplicar esas tablas.
- Rubro por establecimiento (`business_type` e `industry`) independiente de los tipos de catálogo. Se conserva `no_physical_location`.
- `catalog_type`: `gastronomy`, `products`, `services`, `mixed`. `item_type`: `dish`, `product`, `service`. Se impide convertir un catálogo si sus ítems no son compatibles. Se mantienen los nombres heredados.
- `price_mode`: `fixed`, `from`, `free`, `quote`. Los dos últimos usan precio NULL y descuento cero. Los precios existentes conservan su monto y modalidad fija.
- Los estados de disponibilidad se derivan de `available` y `visible`: oculto prevalece sobre no disponible. Las restricciones comerciales existentes continúan operando sobre los mismos establecimientos, incluyendo archivado, límites y prevención de abuso.
- Contacto JSONB en establecimiento, catálogo e ítem: `{"mode":"inherit"}`, `{"mode":"disabled"}` o `{"mode":"custom","phone":"+56912345678","url":"https://example.com/reserva","label":"Reservar"}`. Se permite teléfono, enlace o ambos en modo personalizado. La configuración heredada antigua continúa funcionando; la resolución nueva mantiene ajustes de CTA anteriores como fallback del catálogo. La herencia es del conjunto de contacto, no de cada propiedad.
- Atributos específicos: producto (SKU, marca, unidad), servicio (duración en minutos, presencial/remoto/híbrido); gastronomía mantiene nutrición, preparación y preferencias originales.
- `menupro_duplicate_catalog` duplica dentro del mismo establecimiento con slug nuevo y como borrador; reutiliza referencias de imagen en vez de copiar archivos. Si hay imágenes y no existe derecho a asignarlas, rechaza la operación.
- `menupro_public_establishment` entrega el selector de catálogos publicados. Se mantiene el RPC anterior y se amplía su proyección sin retirar campos. La ruta/QR general y la interfaz se implementarán en etapas posteriores.

## Imágenes

- Una fuente activa por cuenta, manteniendo la unicidad existente por negocio. Esquema preparado para ImageKit, Cloudinary y origen HTTPS público; aún no se implementó el adaptador Cloudinary, los loaders ni la autorización de carga directa.
- Los activos guardan proveedor y base de entrega independientes de la conexión vigente. Si no puede identificarse con certeza un proveedor histórico, se mantiene la URL original sin transformaciones. Se preservan referencias al desconectar o cambiar la fuente.
- `menupro_item_images` permite posiciones 0–4; clave primaria compuesta y restricción hacen imposible una sexta posición. La primera imagen es portada; la columna heredada se sincroniza con posición cero. El RPC `menupro_set_item_images` reemplaza la galería en una transacción, usando activos registrados del mismo negocio. No hay permisos directos de escritura para runtime. El editor antiguo sigue gestionando únicamente la imagen de portada; la galería completa se gestionará en el BFF y panel nuevos.
- `menupro_has_image_access` autoriza demo activa y período pagado vigente. El nombre histórico `menupro_has_paid_images` se mantiene como alias de compatibilidad. No se amplía a cortesías ni gracia por sí solas. La conexión/desconexión conserva las reglas de rol existentes.
- No se almacenan binarios de imágenes ni se contratan planes externos desde MenuPro.

## Migraciones

1. `20261224010000_menupro-catalog-model.sql`: columnas, restricciones, triggers y permisos de edición.
2. `20261224020000_menupro-catalog-images.sql`: permiso de demo, identidad de proveedor, galería, migración de portadas y permisos.
3. `20261224030000_menupro-catalog-public.sql`: duplicación, herencia y proyección pública.

El script de migración conserva su comportamiento anterior. El nuevo argumento `--validation` lee exclusivamente `.env.neon-validation.local` y verifica nombre y endpoint de la rama aislada antes de conectar, aunque existan variables productivas heredadas.

## Validación

- Inventario de la rama Neon aislada: 27 migraciones aplicadas, cero fuentes ImageKit sin clave y cero portadas inconsistentes. No había imágenes heredadas en esa rama.
- PostgreSQL 18 local desechable: se ejecutaron las 27 migraciones previas y las 3 nuevas. Pasó `tests/neon/catalog-smoke.sql`: demo, catálogo mixto, precio consultar, incompatibilidad de tipos, límite de cinco imágenes, duplicación no publicada, cambio de fuente, proyección pública y aislamiento. Los datos de prueba se revirtieron.
- Segunda prueba en PostgreSQL 18 local: un ítem sintético con precio y portada creado antes de las migraciones nuevas conservó ID, slug de catálogo, precio fijo, URL original y posición cero de la galería. También se comprobó que expirar la demo bloquea la capacidad de imágenes y muestra el directorio como no disponible, sin borrar la galería.
- Ampliada la suite `tests/neon/permissions.mjs` con regresiones de estas operaciones, enlaces, contacto, ocultación, expiración de la demo y acceso público suspendido.
- El lanzador pnpm falló en el ambiente del agente antes de ejecutar el script (base de datos interna de pnpm y posteriormente `symlinkAllModules: Maximum call stack size exceeded`). No se utilizó otro gestor de paquetes ni se intentó aplicar SQL por fuera del comando de migración a Neon. Las tres migraciones aún no están en Neon Preview.

### Comandos para cerrar etapa 1 (desde la rama preview)

```powershell
git status --short --branch
pnpm db:migrate --validation
pnpm db:status --validation
pnpm test:db
pnpm typecheck
pnpm test
```

Esperar 30 migraciones aplicadas y suite sin errores. Después validar acceso al panel y QR anteriores en Preview. No ejecutar `pnpm db:migrate` sin `--validation` durante esta fase. Solo tras verificar el resultado y obtener aprobación de Diego corresponde seguir a etapa 2.

Las skills UX/UI se aplicarán a las etapas con cambios de interfaz, según el roadmap. En esta etapa no se cambia Next.js, la landing, el panel ni los loaders.
