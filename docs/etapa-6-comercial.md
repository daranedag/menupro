# Etapa 6 — Suscripciones y reglas comerciales

**31-12-2026 · Implementación local en `preview`.** Sin cambios en producción, pagos reales, correos reales ni nuevos despliegues.

## Alcance

Se conserva el motor de facturación existente: Demo (15 días, 1 establecimiento), Local ($9.990 mensual / $99.900 anual, 1 establecimiento) y Grupo ($24.990 mensual / $249.900 anual, hasta 3 establecimientos). Catálogos e ítems ilimitados para cualquier rubro. Local mensual sigue habilitado por defecto, Grupo y modalidad anual conservan los switches administrativos; los precios y condiciones comerciales no cambian.

- La migración aditiva `20261231010000_menupro-commercial-catalogs.sql` conserva los nombres físicos históricos y expone `max_establishments`, `active_establishments` y `access_phase` junto con la proyección anterior.
- Los cupos se calculan en PostgreSQL, con el mismo bloqueo de suscripción al crear, archivar/restaurar y programar una reducción. Los establecimientos sin ubicación física cuentan igual que los físicos. Se preservan IDs, slugs y QR.
- Un primer período pagado futuro no adelanta los beneficios pagados durante la demo. El estado refleja demo, pagado, gracia, cortesía o sin acceso; la gracia no se concede a una demo.
- La biblioteca de imágenes se habilita en la demo activa o en un período pagado con confirmación de pago vigente. Rechazar una renovación no corta el permiso durante un período que aún está pagado. Gracia y cortesía sin otro acceso habilitado no autorizan nuevas imágenes. El proveedor externo conserva sus costos y capacidad; no hay cargo MenuPro añadido.
- Una reducción Grupo → Local conserva un establecimiento elegido por el propietario. No se permite archivar esa selección mientras esté programada. Las demás publicaciones se archivan al confirmar el siguiente período. Las contrataciones contradictorias con una reducción pendiente se rechazan y requieren resolverla con soporte; no se cambia unilateralmente la suscripción.
- El panel muestra uso de cupos, acceso efectivo, reducción programada y pago futuro. La mejora proporcional usa la modalidad del período vigente. El cálculo de renovación reducida lee el precio Local vigente de la tabla de planes, no constantes del BFF.
- `POST /api/billing/downgrade` y `POST /api/business/establishment/archive` aceptan `establishmentId`. Se mantiene compatibilidad con el campo `restaurantId` y ruta anterior de archivado.
- Se generalizan los textos comerciales, avisos de demo y administración. La emisión de boletas sigue siendo manual, con el mismo circuito fiscal y permisos de documentos.

## Regresión ejecutada

- 72 pruebas unitarias (incluidas cuatro nuevas), TypeScript sin errores y build Next.js 16.4.3 correcto (34 páginas estáticas generadas). El lanzador habitual de pnpm falló por su base local; se ejecutaron los mismos comandos mediante `pnpm exec` desde un directorio temporal con manifiesto independiente y el Node instalado, sin cambiar dependencias. El build cargó primero la configuración de validación, con cobros y comunicaciones deshabilitados.
- PostgreSQL 18 desechable: aplicar las 33 migraciones en una transacción revertida y ejecutar `tests/neon/commercial-catalogs.mjs --local`. Pass: cupo demo, cotizaciones mensual/anual, pago futuro, rechazo, descuento, boleta privada, cupos Grupo, reducción, catálogo conservado, reactivación, gracia, cancelación, cortesía, permisos de imágenes e aislamiento entre negocios.
- Suite previa de administración `tests/neon/admin-catalogs.mjs --local`: PASS con el esquema actualizado.
- Los pagos se simularon por los RPC internos con un secreto de prueba y las fechas se prepararon únicamente en la transacción desechable. No se llamó a Mercado Pago, Resend ni proveedores de imágenes.

## Validación restante en Preview

- [ ] Verificar la configuración aislada y aplicar `pnpm db:migrate --validation`; comprobar los 33 checksums con `pnpm db:status --validation`.
- [ ] Ejecutar `pnpm test:db`, `pnpm test:auth` y `pnpm exec node tests/neon/commercial-catalogs.mjs` sobre el entorno aislado.
- [ ] Navegador: comprobar Local y Grupo para gastronomía, productos, servicios, mixtos y sin local físico; cupos, selección, archivado/restauración, expiración y reactivación, visibilidad QR y PDF.
- [ ] Verificar flujo Mercado Pago con cuentas de prueba y configuración específica, incluyendo bienvenida, renovación, mejora proporcional, reducción, cancelación, rechazo y reembolso. No habilitar producción.
- [ ] Verificar boleta PDF privada y comunicaciones en entorno controlado; no enviar a clientes reales.
- [ ] Verificar imágenes en cuenta externa de prueba (pendiente desde las etapas 2–4); comprobar que no hay cargos adicionales de MenuPro.
- [ ] Aceptación del propietario en Preview. Mantener el checklist de etapas anteriores.
