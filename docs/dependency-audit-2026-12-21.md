# Auditoría de dependencias — 2026-12-21

> Histórico. La referencia vigente es `dependency-audit-2026-12-23.md`.

Comandos: `npm audit --omit=dev` (app) y `npm --prefix functions audit --omit=dev`.

## Corregido
- **functions**: `semver` 7.8.5 → 7.8.6 (GHSA-rfgr-cjwv-66j6, ReDoS) vía `jsonwebtoken`. Solo cambia el lockfile; publicado hace más de 7 días (`min-release-age=7`).

- **app**: `firebase` 13.4.0 → 13.5.0 (`@firebase/firestore` 4.21.0). Resuelve `@grpc/grpc-js` < 1.13.6 (GHSA-m9gg-hp2v-232j, GHSA-f596-whhp-79r4) y los avisos altos de `@firebase/*`. Solo cambian paquetes `@firebase/*` y sus dependencias. Se eligió 13.5.0 y no 13.5.1 porque esta aún no cumple `min-release-age=7`. Validado: tsc, lint, 373 tests, 188 tests de reglas en emulador y `build:web`.

## Pendiente (app), no aplicado a propósito
- `npm audit fix` sin `--force` reorganiza ~170 versiones del árbol interno de `expo` y `@firebase/*`. Es una actualización masiva y debe pasar por el flujo `security-dependency-candidate.yml` y por `npx expo install --check`, no por este cambio.
- `expo-router`, `expo`, `react-native-svg`: los avisos de `query-string`, `decode-uri-component`, `minimatch`, `css-select` solo se arreglan con versiones mayores (SDK distinto). No aplicar fuera de una migración de SDK.

## App Check
Sin cambios. `docs/app-check-rollout.md` sigue siendo la guía. No se activó enforcement ni se tocó configuración remota.
