---
name: state-and-api-contracts
description: Integridad de datos entre Firestore, Cloud Functions (callables), caché local (AsyncStorage, session/persistent cache) y UI en OMP. Úsala al crear o modificar servicios, repositorios, hooks de datos, tipos/DTOs, callables, Firestore Rules o lógica de caché e invalidación. Cubre validación de entradas/salidas, tipado end-to-end, errores de red, reintentos seguros y sincronización de estado.
---

# State & API contracts (OMP)

## Capas
`UI` → `hook` (estado) → `service`/`repository` (`src/services`, `src/modules/*/services`) → Firestore (`src/lib/firebase/refs.ts`) o callable (`httpsCallable`) → `functions/src` → Rules (`rules_src/`).

## Validación (sin Zod)
- El proyecto **no usa Zod**; usa mappers/normalizadores tipados y `src/utils/validation`. No agregues Zod u otro validador sin aprobación (sería dependencia nueva en cliente y functions).
- Entrada de usuario: valida en el formulario (UX) **y** en la Function/Rule (seguridad).
- Salida de Firestore: normaliza cada doc (`unknown` → tipo), con defaults explícitos para docs legacy y descarte/log de docs inválidos — nunca `as T`.
- Respuestas de callables: tipa request/response en ambos lados (mismo nombre de tipo, documenta si se duplica entre `src/types` y `functions/src`) y valida la forma al recibirla.

## Errores de red y Firebase
- Normaliza con `src/lib/firebase/errors.ts` / `src/utils/errors/errors.ts`; muestra mensaje traducido.
- Distingue: offline/`unavailable` (reintentable), `permission-denied` (no reintentar; posible sesión/rol cambiado), `failed-precondition` (índice o estado), `not-found`, `already-exists`.
- Reintentos solo en operaciones **idempotentes** (lecturas, escrituras con id determinista o `set` con merge). Nunca reintentes automáticamente creaciones no idempotentes ni envíos de notificaciones; las Functions deben deduplicar (ids deterministas, transacciones).
- Backoff con límite; no loops infinitos.

## Caché y sincronización
- Lee `docs/cache-strategy.md`. Usa `firestore-cache-first`, `session-cache` (single-flight + TTL) y `persistent-cache` (AsyncStorage) existentes.
- Claves de caché siempre incluyen `congregationId` (y `uid` si es por usuario). Limpiar al cambiar de congregación/logout (`use-congregation-cache-boundary`).
- Invalida después de create/edit/publish/delete — incluidas listas derivadas (ver fix reciente de meetings: invalidar listas cacheadas tras cualquier callable).
- Estado optimista: solo si hay rollback ante error.
- Datos de AsyncStorage son no confiables: versiona el formato y valida al leer.

## Contratos
- Cambiar un tipo compartido, un campo de Firestore o un callable exige: actualizar cliente + functions + rules + tests juntos, compatibilidad con docs existentes (o migración en `scripts/migrations`), e índices en `firestore.indexes.json` solo si la query lo requiere (`npm run check:indexes`).
- Paths siempre bajo `/congregations/{congregationId}/...` salvo los definidos en AGENTS.md.

## Salida
Para cada cambio: path(s) Firestore, tipo de lectura (getDocs/onSnapshot), invalidación de caché, errores manejados, compatibilidad con datos existentes.
