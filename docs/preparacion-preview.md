# Etapa 0 — Preparación de Preview

Estado al 24 de diciembre de 2026: **en curso**, pendiente de publicación de la rama remota y pruebas con acceso de red. No se modificó la aplicación ni la rama productiva de Neon.

## 0.1 GitHub

- Rama local `preview` y `main` parten de `a8e995653d573b5fd98631a56eebb05e99120c5a`, comprobado también contra `main` remoto de `daranedag/menupro`.
- La rama remota `preview` no existe. La conexión Git local no resolvió GitHub y el conector devolvió 403 al crear la referencia; el navegador no tiene sesión iniciada.
- Acción pendiente desde una terminal con acceso y permisos al repositorio: `git push -u origin preview`. No hacer push de `main`, force-push ni incluir archivos ajenos a la ampliación. Los documentos del roadmap siguen sin commit local.

## 0.2 Neon y Vercel

- La rama anterior de validación había expirado. Se creó `menupro-migration-validation` (`br-small-breeze-b6okl4ba`) en el proyecto MenuPro, a partir de `production`, como rama hija no predeterminada. El origen contenía 1 cuenta de negocio, 0 establecimientos y 2 identidades de aplicación; es una copia aislada, no una rama vacía. Usar solo datos sintéticos en pruebas y no efectuar operaciones sobre cuentas copiadas.
- Compute de 0,25 CU fijo; scale-to-zero según configuración predeterminada del plan. No se solicitó modificación del plan.
- Neon Auth Better Auth de la rama independiente, localhost permitido y verificación de correo requerida. Se desactivó el envío automático de verificación al registro e inicio de sesión solo en esta rama, para la suite sintética; no se desactivó la verificación ni se cambiaron políticas de producción. El proveedor de correo de Auth sigue siendo compartido: no ejecutar recuperación, envío manual de OTP o pruebas con destinatarios reales. La suite usa direcciones `.invalid` y verifica directamente sus identidades sintéticas.
- `.env.neon-validation.local` fue actualizado y se comprobó que está ignorado por Git. Tiene URLs de la nueva rama, secretos exclusivos, cobros deshabilitados y comunicaciones comerciales deshabilitadas. La clave de trabajo se registró por hash únicamente en la rama hija (configuración, sin migraciones nuevas). `.env.local` productivo no se modificó.
- Se verificaron 27 migraciones aplicadas con los mismos checksums del repositorio y los roles `menupro_anon` / `menupro_authenticated` sin `BYPASSRLS` ni superusuario en la rama aislada.
- Vercel: proyecto `menupro`, producción `READY`, protección de Preview activa; todas las variables existentes apuntan únicamente a producción según su ámbito. El intento de crear variables exclusivamente para Git branch `preview` fue rechazado con 400 porque GitHub no tiene esa rama. No se crearon variables ni se tocaron secretos de producción.
- Pendiente: después de publicar `preview`, configurar las variables exclusivamente para esa rama. Usar conexiones agrupada/directa y Auth aisladas, secretos dedicados, `MENUPRO_EMAIL_ENABLED=false`, `MENUPRO_BILLING_MODE=disabled`, sin credenciales Mercado Pago/Resend ni token del monitor productivo. Configurar `APP_URL` con alias de Preview verificado, añadirlo como dominio de confianza solo en Auth de validación y desplegar. Comprobar `/api/health`, ausencia de cobros y correo, protección de despliegue y flujos sintéticos.

## 0.3 Aislamiento de tareas

Los workflows `menupro-lifecycle.yml` y `menupro-operations.yml` condicionan sus jobs a `refs/heads/main`. Revisado: no ejecutar las tareas productivas en `preview`. No reutilizar la clave de mantenimiento de producción ni configurar webhooks reales en Preview. No cambiar `.env.local` de producción.

## 0.4 Línea de base

| Comprobación | Resultado |
| --- | --- |
| `pnpm typecheck` | OK |
| `pnpm test` | OK, 51/51 |
| Build Next.js 16.4.3 (Webpack), con las variables de validación cargadas en el entorno del proceso | OK: 34 páginas estáticas generadas y finalización correcta |
| Comparación de migraciones de Neon (aislada) | OK, 27/27 checksums |
| Roles de runtime en Neon aislado | OK, sin BYPASSRLS ni superusuario |
| `pnpm test:db` | Bloqueado por DNS del endpoint Neon (ENOTFOUND); no llegó a ejecutar las consultas de la suite |
| `pnpm test:auth` | Pendiente, requiere conectividad con Neon y aplicación local; no se ejecutó debido al bloqueo anterior |
| Vercel Preview / health real | Pendiente de rama remota y sus variables |

No se considera completada la etapa 0 mientras no estén configurados el despliegue de Preview y las suites de integración. Ejecutar `pnpm test:db` y `pnpm test:auth` cuando haya conectividad. No sustituir la rama de validación por producción para evitar el bloqueo.
