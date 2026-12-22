---
name: security-and-hygiene
description: Higiene de seguridad y código en OMP. Úsala al revisar o terminar cualquier cambio, al tocar auth, Firestore Rules, Cloud Functions, billing/Stripe, push tokens, variables de entorno, logs o configuración. Detecta secretos hardcodeados, validación faltante de entradas y respuestas externas, console.log con datos sensibles, imports sin usar y código muerto.
---

# Security & hygiene (OMP)

Para revisión profunda de Rules/billing/push usa también `.github/skills/omp-firebase-security`.

## Secretos
- En el cliente solo variables `EXPO_PUBLIC_*` (config pública de Firebase y site key de reCAPTCHA). **Todo lo `EXPO_PUBLIC_` termina en el bundle**: nunca pongas ahí claves de Stripe, service accounts, tokens de Expo push, ni claves de APIs de LLM.
- Secretos de servidor: Firebase secrets / params de Functions (`defineSecret`), nunca en código ni en `functions/.env` versionado.
- No commitear: `.env`, `google-services.json`, keystores, `*.p8/*.p12/*.key`, logs (`firestore-debug.log`), `dist/`, `test-results/`. Revisa `git status` y `git diff --cached` antes de commit.
- Si encuentras un secreto real en el código o historial: no lo copies en la respuesta; avisa y recomienda rotarlo.

## Validación
- Toda entrada de usuario y todo payload de callable se valida en Function/Rule (tipo, longitud, enum, pertenencia a la congregación).
- Respuestas externas (Stripe webhooks con firma verificada, Expo push receipts, Firestore docs) se validan antes de usarse.
- Deep links / params de ruta / notificaciones: no confíes en ids que vengan en ellos sin comprobar permiso.
- Usuario no puede modificar `role`, `isActive`, `congregationId`, campos de billing ni `dashboardSummary`/`system`.

## Logs
- Usa `createLogger` (debug/info solo en `__DEV__`). Nunca loguear tokens, emails completos, teléfonos, datos de informes de predicación ni payloads de billing; en Functions, loguea ids, no datos personales.
- Elimina `console.log` temporales.

## Limpieza
- Imports y variables sin usar (`npm run lint`), código muerto, archivos huérfanos (comprueba con `git grep` que nada los use antes de borrar).
- No dejar `TODO`/`FIXME` nuevos sin avisarlo.
- Dependencias: no agregar sin aprobación; no usar `npm audit fix --force` (ver "Accepted Risk" en AGENTS.md).
- Permisos Android: solo los permitidos en AGENTS.md.

## Salida
Lista de hallazgos con severidad (Crítico/Advertencia/Mejora), archivo:línea y fix. Indica explícitamente "sin secretos detectados en el diff" cuando aplique.
