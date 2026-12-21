# Auditoría de dependencias — 2026-12-21

Comandos: `npm audit --omit=dev` (app) y `npm --prefix functions audit --omit=dev`.

## Corregido
- **functions**: `semver` 7.8.5 → 7.8.6 (GHSA-rfgr-cjwv-66j6, ReDoS) vía `jsonwebtoken`. Solo cambia el lockfile; publicado hace más de 7 días (`min-release-age=7`).

## Pendiente (app), no aplicado a propósito
- `npm audit fix` sin `--force` reorganiza ~170 versiones del árbol interno de `expo` y `@firebase/*`. Es una actualización masiva y debe pasar por el flujo `security-dependency-candidate.yml` y por `npx expo install --check`, no por este cambio.
- `@grpc/grpc-js` < 1.13.6 (GHSA-m9gg-hp2v-232j, GHSA-f596-whhp-79r4) llega por `firebase` → `@firebase/firestore`. Solo se usa en Node; web, Android e iOS usan WebChannel. Riesgo real bajo en la app; se resuelve con la siguiente versión compatible de `firebase`.
- `expo-router`, `expo`, `react-native-svg`: los avisos de `query-string`, `decode-uri-component`, `minimatch`, `css-select` solo se arreglan con versiones mayores (SDK distinto). No aplicar fuera de una migración de SDK.

## App Check
Sin cambios. `docs/app-check-rollout.md` sigue siendo la guía. No se activó enforcement ni se tocó configuración remota.
