# Etapa 0 — Preparación de Preview

Estado al 24 de diciembre de 2026: **infraestructura Preview configurada y desplegada**, pendiente de comprobar el endpoint de salud autenticado y completar las pruebas de integración desde un entorno con conectividad. No se modificó la aplicación ni la rama productiva de Neon.

## 0.1 GitHub

- Rama local `preview` y `main` parten de `a8e995653d573b5fd98631a56eebb05e99120c5a`, comprobado también contra `main` remoto de `daranedag/menupro`.
- Diego publicó la rama remota `preview`; se verificó que la rama local sigue `origin/preview` y que ambas apuntan a `a010165e7f3db1aee6659c272e0ed33bad509bb6` (`Validaciones etapa 0`). No hacer push de `main`, force-push ni incluir archivos ajenos a la ampliación.

## 0.2 Neon y Vercel

- La rama anterior de validación había expirado. Se creó `menupro-migration-validation` (`br-small-breeze-b6okl4ba`) en el proyecto MenuPro, a partir de `production`, como rama hija no predeterminada. El origen contenía 1 cuenta de negocio, 0 establecimientos y 2 identidades de aplicación; es una copia aislada, no una rama vacía. Usar solo datos sintéticos en pruebas y no efectuar operaciones sobre cuentas copiadas.
- Compute de 0,25 CU fijo; scale-to-zero según configuración predeterminada del plan. No se solicitó modificación del plan.
- Neon Auth Better Auth de la rama independiente, localhost permitido y verificación de correo requerida. Se desactivó el envío automático de verificación al registro e inicio de sesión solo en esta rama, para la suite sintética; no se desactivó la verificación ni se cambiaron políticas de producción. El proveedor de correo de Auth sigue siendo compartido: no ejecutar recuperación, envío manual de OTP o pruebas con destinatarios reales. La suite usa direcciones `.invalid` y verifica directamente sus identidades sintéticas.
- `.env.neon-validation.local` fue actualizado y se comprobó que está ignorado por Git. Tiene URLs de la nueva rama, secretos exclusivos, cobros deshabilitados y comunicaciones comerciales deshabilitadas. La clave de trabajo se registró por hash únicamente en la rama hija (configuración, sin migraciones nuevas). `.env.local` productivo no se modificó.
- Se verificaron 27 migraciones aplicadas con los mismos checksums del repositorio y los roles `menupro_anon` / `menupro_authenticated` sin `BYPASSRLS` ni superusuario en la rama aislada.
- Vercel: proyecto `menupro`. Tras el push, quedaron creadas y verificadas 12 variables con ámbito exclusivamente `preview`, Git branch `preview`. Incluyen las conexiones agrupada/directa y Auth aisladas, secretos dedicados, `MENUPRO_EMAIL_ENABLED=false`, `MENUPRO_BILLING_MODE=disabled`, sin credenciales Mercado Pago/Resend ni token del monitor productivo. Las 17 variables de producción permanecieron en su ámbito original.
- `APP_URL` usa el alias de rama verificado `https://menupro-git-preview-diego-aranedas-projects.vercel.app`. El mismo origen fue añadido y comprobado únicamente en Neon Auth de validación. Mantener la protección de despliegue de Vercel.
- El despliegue inicial falló antes de configurar las variables. El nuevo despliegue del mismo commit de `preview` (ID `dpl_Ag4XY7s8RzagyoQYUbK5rCR2jCBo`) terminó correctamente (`READY`), asociado al alias de rama, sin asignación a producción. La comprobación HTTP automatizada de `/api/health` fue bloqueada porque requiere generar un enlace de acceso compartible temporal; no se generó ni se desactivó la protección. Verificar desde la sesión autorizada de Diego en Vercel, sin divulgar enlaces de acceso temporal.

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
| `pnpm test:db` | Reintentado tras el push; sigue bloqueado por DNS del endpoint Neon (ENOTFOUND); no llegó a ejecutar las consultas de la suite |
| `pnpm test:auth` | Pendiente, requiere conectividad con Neon y aplicación local; no se ejecutó debido al bloqueo anterior |
| Vercel Preview | OK, despliegue READY de `a010165e7f3db1aee6659c272e0ed33bad509bb6` |
| `/api/health` en Preview | Pendiente de comprobar desde una sesión autorizada de Vercel; no se generó enlace compartible |

No se considera completada la etapa 0 mientras no se comprueben el health de Preview y las suites de integración. Ejecutar `pnpm test:db` y `pnpm test:auth` cuando haya conectividad. No sustituir la rama de validación por producción para evitar el bloqueo.

## 0.5 Revisión de seguridad de dependencias (1 de enero de 2027)

Rama de trabajo `security/dependency-audit-20270101`, basada en `preview` (`89647b94`). Sin cambios de esquema, migraciones, Neon ni despliegues.

- Auditoría inicial: 31 avisos (3 críticos, 10 altos, 17 moderados y 1 bajo); 26 en dependencias de producción. Auditoría posterior: 0 tanto completa como de producción, según los avisos disponibles en el registro en esta fecha.
- Versiones resueltas: Next.js 16.5.3, Axios 1.23.0, jsPDF 4.2.1, Zod 4.6.7 e i18next 26.7.2.
- Overrides acotados: `cross-spawn` 7.1.2 bajo Execa, `dompurify` 3.5.3 bajo jsPDF y `@better-fetch/fetch` 1.3.3 bajo Neon Auth (compatibilidad peer). Revisarlos cuando se actualicen sus dependencias padre.
- Retirado `@insforge/cli`, sin uso en la aplicación Neon; se conservan los archivos históricos como referencia no ejecutable con la instalación actual.
- Adaptada la validación Zod de los cuatro endpoints PATCH para preservar campos omitidos y añadidas cinco pruebas de regresión.
- `pnpm@12.30.1 install --frozen-lockfile`, `pnpm test` (81/81), `pnpm typecheck`, `pnpm audit`, `pnpm audit --prod` y comprobación de peers: OK.
- `pnpm build` (Next.js 16.5.3, Webpack): OK, 44/44 páginas estáticas generadas con variables sintéticas sin conexión a la base de datos.
- Continúan pendientes las suites reales de integración `test:db` y `test:auth` contra Neon aislado y la comprobación autenticada de Preview. Los tests unitarios no sustituyen estas verificaciones.
