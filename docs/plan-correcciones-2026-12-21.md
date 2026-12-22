# Plan de correcciones — auditoría 2026-12-21

Auditoría de `main` con las skills de `.claude/skills/` (logic-reviewer, rn-ts-best-practices, rn-performance-audit, ui-mobile-design, security-and-hygiene, state-and-api-contracts) y las herramientas del repo. Primera pasada sobre `ae83e80`; **revalidada sobre `0879448`** (después de los PR #39–#42) con `git pull` + `npm ci`. Sin cambios de código en esta auditoría.

## Resultado de las herramientas (`0879448`, después de `npm ci`)

| Comando | Resultado |
|---|---|
| `npx tsc --noEmit` | ✅ |
| `npm run lint` | ✅ 0 errores, 1 warning React Compiler (`OutgoingTalksScreen.tsx:171`) |
| `npm test -- --runInBand` | ❌ 586/589 — ver tabla siguiente |
| `npm --prefix functions run lint` / `build` / `test` | ✅ (primera pasada; Functions no cambió en lo auditado) |
| `npm run test:rules` | ✅ 192/192 (primera pasada) |
| `npm run check:indexes` | ✅ |
| `npm run test:e2e` | No ejecutado |

| Test que falla | Causa | Dónde se corrige |
|---|---|---|
| `hospitality-schedule-builder.test.ts:136` | Bug real de zona horaria | PR 2 |
| `error-catalog.test.ts:105` (`docs/errores.md` "no está al día") | Solo en Windows: el repo guarda LF y `core.autocrlf=true` lo descarga con CRLF; `generate-error-docs.mjs --check` compara el texto exacto | PR 6 |
| `TerritoriesManageScreen.test.tsx:46` (timeout de 5 s) | Inestable: pasa 5/5 aislado, excede 5 s en la corrida completa con `--runInBand` | PR 6 |

Los errores de `expo-crypto` / `expo-sharing` de la primera pasada eran del `node_modules` local y desaparecen con `npm ci`.

---

## PR 1 — `fix(cache): rehidratar Timestamps de Firestore desde la caché persistente` · **Crítico**

**Problema.** `persistent-cache.ts` guarda con `JSON.stringify` y lee con `JSON.parse(raw) as T`. Un `Timestamp` de Firebase 13 se serializa como `{ type: 'firestore/timestamp/1.0', seconds, nanoseconds }` y al leerlo **ya no tiene `.toDate()`** (verificado con el SDK instalado).

Consumidores con `persist` por defecto (`true`) que guardan Timestamps:

1. **Dashboard** — `src/services/repositories/dashboard-summary-repository.ts:146` (TTL 2 min). El valor persistido se devuelve sin pasar por `normalizeSummary`.
   - `src/components/cards/AssignmentCard.tsx:37` → `assignment.dueDate.toDate()` → **TypeError** (crash de la tarjeta/pantalla).
   - `src/components/cards/MeetingCard.tsx:84` → `formatDate()` (`src/utils/dates/dates.ts:7`) devuelve el objeto plano y `.toLocaleDateString` falla.
2. **Panel de asignaciones** — `src/modules/assignments/services/assignments.service.ts:134` guarda `MeetingLite.startDate`; su `toDate` (línea 64) devuelve `null` para el objeto plano → asignaciones sin fecha o mal filtradas.

**Cómo reproducir (antes de arreglar).** Abrir el dashboard con datos, cerrar la app (o recargar la pestaña en web) y volver a abrir antes de 2 minutos.

**Fix propuesto (un solo punto).**
- En `src/services/repositories/firestore-cache-first.ts`, después de `getPersistentCachedValue` (líneas ~142 y equivalente en `getQueryCacheFirst`), pasar el valor por una función `reviveFirestoreTimestamps(value: unknown)` que recorra objetos/arrays y convierta `{ type: 'firestore/timestamp/1.0', seconds: number, nanoseconds: number }` en `new Timestamp(seconds, nanoseconds)`.
- Ubicarla en `src/services/repositories/` (junto a la caché), tipada sin `any`.
- No hace falta borrar cachés existentes: el reviver arregla también las entradas ya guardadas.

**Tests.**
- Nuevo test: round-trip `JSON.stringify` → revive → `instanceof Timestamp` y `.toDate()` correcto (objeto anidado + array).
- Test en `src/services/repositories/__tests__/firestore-cache-first.test.ts`: valor persistido con Timestamp serializado → el resultado expone `.toDate()`.

**Verificación.** `npm run typecheck`, `npm test -- src/services/repositories src/services/dashboard`, y la reproducción manual en Android y Web.
**Firestore/costos.** Sin cambios de paths ni lecturas adicionales.

---

## PR 2 — `fix(hospitality): interpretar fechas YYYY-MM-DD en hora local` · **Crítico (planificación)**

**Problema.** `toDate` local de `src/modules/assignments/hooks/useHospitalityScheduleBuilder.ts:119` usa `new Date('2026-12-06')`, que JS interpreta como **medianoche UTC**. En México (UTC-6) queda en `2026-12-05 18:00`, y luego `formatDateKey` (local) produce el **día anterior**.

**Impacto.** `meetingDate` de la fila se corre un día, así que:
- no se cruza con `outgoing[meetingDate]` → **se asigna a hospitalidad a hermanos que ese día salen a dar discurso**;
- `getDay()` en la línea 148 calcula mal el día habitual de reunión;
- el conteo mensual puede caer en otro mes (fin de mes).

**Evidencia.** `src/modules/assignments/__tests__/hospitality-schedule-builder.test.ts:136` pasa con `TZ=UTC` y falla con `TZ=America/Mexico_City` (asigna `away` en vez de `once`). En producción, `Meeting.meetingDate` es `Timestamp` (no se afecta); se afecta cualquier ruta que entregue strings (caché, borradores locales, tests).

**Fix.**
- En `toDate` de ese hook: si `typeof value === 'string'` y cumple `isDateKey` → usar `parseDateKey` de `src/utils/dates/date-key.ts`.
- Revisar el mismo patrón (`new Date(string)` con posibles `YYYY-MM-DD`) en:
  - `src/services/dashboard/dashboard-service.ts:102` (`toTimestamp(assignment.date)`)
  - `src/services/planning/operational-planning-service.ts:31`
  - `src/modules/field-service/utils/field-service-dates.ts:54`
  - `src/modules/field-service/services/field-service-storage.ts:110`
  - `src/screens/billing/BillingScreen.tsx:68`

  Solo cambiar los que reciban date-keys (verificar el origen del dato en cada uno).
- Evitar que vuelva a pasar: fijar zona horaria no-UTC en Jest (`process.env.TZ = 'America/Mexico_City'` en `jest.setup.js`, o `TZ=... jest` en el script `test`), para que CI detecte estos bugs.

**Verificación.** `TZ=America/Mexico_City npm test -- src/modules/assignments` y `TZ=UTC npm test -- src/modules/assignments`.

---

## PR 3 — `fix(i18n): mover textos visibles hardcodeados a es/en` · **Advertencia**

Hay unos 21 archivos con textos en español escritos directamente (la app tiene `en`, `ar`, `fr`, `hi` y `zh`). Prioridad por cantidad:

| Archivo | Textos | Usa `useI18n` |
|---|---|---|
| `src/components/meetings/weekend/WeekendSessionsEditor.tsx` | ~14 (placeholders, labels, títulos) | No |
| `src/modules/organization/components/OrganizationChart.tsx` | ~8 (botones + `showToast` en líneas 78, 81, 111) | No |
| `src/screens/meetings/MeetingDetailScreen.tsx` | ~4 ("No disponible", línea 316) | Sí |
| `src/modules/cleaning/screens/CleaningDashboardScreen.tsx` | 3 `accessibilityLabel` | Sí |
| `src/components/meetings/midweek/AssignmentCardEditor.tsx` | 3 | No |
| `src/screens/users/user-form/components/service-assignments-section.tsx` | 3 ("Agregar funcion") | No |
| `src/components/meetings/midweek/MidweekSectionEditor.tsx` | 2 | No |
| `src/modules/assignments/components/AssignmentCard.tsx:164` | "Ver detalle" | No |
| `src/modules/cleaning/components/CleaningGroupForm.tsx:219` | `accessibilityLabel` | Sí |
| `src/services/dashboard/dashboard-service.ts:180` | "Sin asignar", "Sistema" (fallbacks visibles) | — |

Lista completa:

```bash
git grep -lE "(>|=\")[A-ZÁÉÍÓÚ¿¡][a-záéíóúñ]+ [a-záéíóúñ]+" -- 'src/**/*.tsx' 'app/**/*.tsx' ':!**/__tests__/**'
```

Claves nuevas en `es.ts` y `en.ts`; en los demás locales solo si el tipo lo exige (`tsc` lo indica). Se puede dividir en 2 PRs: reuniones y organigrama/limpieza.

---

## PR 4 — `refactor(types): eliminar any y casts inseguros` · **Mejora**

- `as any` en rutas (typedRoutes):
  - `app/_layout.tsx:148, 163, 166`
  - `app/(protected)/dashboard.tsx:5`

  Usar `Href` de `expo-router`. Para `getSafeRedirectPath`, hacer que devuelva `Href`.
- `as unknown as` (6):
  - `src/modules/cleaning/services/cleaning-service.ts:515`
  - `src/services/users/active-users-service.ts:83`
  - `src/lib/firebase/app-check.ts:42`
  - `functions/src/billing/stripe/billing-state.ts:340`
  - `functions/src/billing/stripe/webhook-handlers.ts:68, 333`

  Reemplazar por type guards o normalizadores (en Stripe, tipar con `Stripe.Subscription`/`Stripe.Event`).
- Warning de React Compiler: `src/modules/assignments/screens/OutgoingTalksScreen.tsx:171`. Quitar el `useMemo` manual de `eligibleSpeakers` (el compilador memoiza) o depender de `editingTalk` completo.

---

## PR 5 (opcional) — `perf: listas largas con FlatList` · **Mejora a evaluar**

Pantallas que pintan listas con `ScrollView` + `.map()`:
- `HospitalityMicrophonesReadersScreen`, `OutgoingTalksScreen`, `CleaningScheduleScreen`, `ServiceGroupsScreen`, `AssignmentFormScreen`, `EventDetailScreen`, `EventFormScreen`, `MeetingDetailScreen`.

Migrar a `FlatList` solo las que pueden superar unos 50 elementos (usuarios de la congregación, hasta 270). No agregar FlashList sin aprobación.

---

## PR 6 — `test: estabilizar la suite en Windows y bajo carga` · **Advertencia**

1. **`docs/errores.md` con CRLF.** En `scripts/generate-error-docs.mjs:67`, normalizar antes de comparar: `readFileSync(OUTPUT, 'utf8').replace(/\r\n/g, '\n') !== content`. Opcional: añadir `.gitattributes` con `docs/errores.md text eol=lf` (afecta a todo el equipo; acordarlo antes).
2. **`TerritoriesManageScreen.test.tsx:46` con timeout.** Primero medir con `npx jest <archivo> --verbose` dentro de la corrida completa. Luego, o bien darle a ese `describe` un timeout explícito (`jest.setTimeout(15_000)` o tercer argumento de `it.each`), o bien reducir el costo del primer render (mocks pesados importados por la pantalla). No subir el timeout global.

**Verificación.** `npm test -- --runInBand` dos veces seguidas en Windows sin fallos, y CI (Linux) en verde.

---

## Sin hallazgos

- **Seguridad:**
  - Sin secretos en el código; `.env` solo tiene `EXPO_PUBLIC_*` de Firebase/reCAPTCHA.
  - Las Functions callables revisadas validan `request.auth`.
  - Rules 192/192.
- **Higiene:**
  - Sin `console.log` fuera de `logger.ts`.
  - Sin `@ts-ignore`, sin `catch {}` vacíos y sin `TODO` pendientes.
- **Listeners:**
  - Los 12 `onSnapshot` están en repositorios y devuelven `unsubscribe`.
  - Los timers revisados se limpian o son de un solo uso.
- **Índices:** cubiertos.

## Orden sugerido

Los PR 1 y 2 van primero. PR 3, 4, 5 y 6 son independientes y pueden avanzar en paralelo; solo coinciden si se toca `OutgoingTalksScreen.tsx` (PR 4 y PR 5), así que conviene que uno espere al otro en ese archivo.

1. PR 1 (crash del dashboard).
2. PR 2 (asignaciones con fecha corrida).
3. En paralelo: PR 3 (i18n), PR 4 (tipos), PR 5 (listas, opcional), PR 6 (estabilidad de tests).

Cada PR debe pasar `npm run validate` y llevar el reporte de AGENTS.md (Resumen, Seguridad, Datos, Costos, Pruebas, Riesgos).
