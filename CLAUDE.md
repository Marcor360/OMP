# CLAUDE.md — OMP

Reglas de dominio, seguridad, Firestore, roles y formato de reporte: **@AGENTS.md** (fuente de verdad; este archivo no la duplica, la complementa con stack, mapa y flujo de trabajo para Claude Code).

OMP no es una app oficial de JW.ORG; nunca la describas como oficial, aprobada o afiliada.

## Stack detectado

| Área | Tecnología real |
|---|---|
| Framework | **Expo SDK 57** (managed + prebuild; `android/` generado y gitignored), React 19.2, React Native 0.86, New Architecture, **React Compiler activo** (`app.json > experiments.reactCompiler`) |
| Lenguaje | TypeScript ~6.0, `strict: true`, alias `@/*` → raíz (`@/src/...`) |
| Navegación | Expo Router 57 con `typedRoutes`; grupos `app/(auth)`, `app/(protected)`, `app/(protected)/(tabs)` |
| Estilos | NativeWind 4 + Tailwind 3; tokens en `src/styles` (`palette`, `theme`, `app-colors`, `useAppColors`), `ThemedText`/`ThemedView` |
| Estado | React Context (`src/context`: auth, user, theme, toast, app-lock) + hooks por dominio. **Sin Redux/Zustand/React Query** |
| Datos | Firebase JS SDK 13 (Auth, Firestore, Functions callables), caché propia: `src/services/repositories/{firestore-cache-first,session-cache,persistent-cache}.ts` |
| Storage local | `@react-native-async-storage/async-storage` |
| Backend | `functions/` (Cloud Functions v2, firebase-admin 14, Stripe, expo-server-sdk), Firestore Rules generadas desde `rules_src/` con `build-rules.js` |
| Notificaciones | `expo-notifications` + Firebase Admin Messaging |
| Animación/gestos | `react-native-reanimated` 4 + `react-native-worklets`, `react-native-gesture-handler` |
| Validación | Funciones propias en `src/utils/validation`, `src/utils/auth-validation.ts`. **No hay Zod** (no agregarlo sin aprobación) |
| Listas | `FlatList`/`SectionList` de RN. **No hay FlashList** (no agregarlo sin aprobación) |
| Tests | Jest + `jest-expo` + `@testing-library/react-native`; reglas con `@firebase/rules-unit-testing`; E2E Playwright sobre emuladores `demo-omp` |
| Calidad | ESLint 9 (`eslint-config-expo`), Husky + commitlint (Conventional Commits) |
| Gestor | **npm** (`package-lock.json`), Node `^24.12` |
| Builds | EAS (`eas.json`: `development`, `preview` (APK), `production`) |
| i18n | `src/i18n` con locales `es`, `en` (obligatorios) y `ar`, `fr`, `hi`, `zh` |

## Mapa de carpetas

- `app/` — rutas Expo Router (solo composición de pantallas y guards).
- `src/screens/` — pantallas principales; `src/modules/<dominio>/` — dominios (assignments, cleaning, events, field-service, organization) con `components/hooks/screens/services/types/utils`.
- `src/features/notifications/` — feature de notificaciones.
- `src/components/` — UI reutilizable (`common/` LoadingState, EmptyState, ErrorState, ActionErrorBanner, StatusBadge; `layout/` ScreenContainer, PageHeader).
- `src/services/` — acceso a datos por dominio, caché (`repositories/`, `cache/`).
- `src/lib/firebase/` — init, `refs.ts`, `errors.ts`. `src/config/firebase/` — configuración.
- `src/hooks/`, `src/context/`, `src/types/`, `src/utils/` (puros: dates, permissions, errors, validation, logger).
- `functions/src/` — Cloud Functions. `rules_src/` → `firestore.rules`. `firestore.indexes.json`.
- `docs/` — documentación técnica (`architecture.md`, `cache-strategy.md`, `permissions-matrix.md`, `testing.md`, `ux-guidelines.md`).
- `e2e/` — Playwright. `scripts/` — utilidades de CI, migraciones, deploy.

## Comandos reales

```bash
npm start                 # expo start (dev)
npm run android | ios | web
npm run typecheck         # tsc --noEmit
npm run lint              # expo lint
npm test                  # jest (app)
npm test -- <ruta>        # un archivo
npm run test:rules        # reglas Firestore en emulador (requiere Java 21)
npm run test:e2e          # Playwright + emuladores demo-omp
npm run check:indexes     # índices de collection group
npm run validate          # índices + lint + typecheck + jest + functions lint/build/test + expo-doctor
npm run quality:check     # scripts/quality-checks.sh (suite completa)
npm --prefix functions run build | lint | test
npm run build:web         # expo export web
eas build --profile development|preview|production --platform android|ios
```

Deploy (`deploy:*`) y `eas build/submit` **solo con aprobación explícita**.

## Reglas globales para Claude Code

1. **Skills**: antes de actuar, consulta la skill de `.claude/skills/` que aplique (ver tabla). Las skills `omp-*` de `.github/skills/` siguen vigentes para revisiones de Firebase, arquitectura, QA y Playwright.
2. **No instalar dependencias duplicadas** ni nuevas sin aprobación: primero busca si ya existe una utilidad/hook/componente equivalente (`git grep`).
3. **No modificar archivos fuera del alcance pedido.** Nada de refactors oportunistas, reformateos masivos ni cambios de versión no solicitados.
4. **Nunca inventar APIs**: verifica firmas en el código o en `node_modules/<pkg>` antes de usarlas (Expo 57 / RN 0.86 / Firebase 13 cambian APIs).
5. **Nunca dejar `any`, `as unknown as`, `@ts-ignore` ni `TODO`** sin avisarlo explícitamente en el reporte final con motivo.
6. **Verificar antes de decir "listo"**: corre `npm run typecheck`, `npm run lint` y los tests relevantes y muestra la salida real. Si algo no se pudo correr, dilo.
7. Textos visibles siempre vía i18n (`es` + `en` mínimo). Datos siempre aislados por `congregationId`.
8. Reporte final con el formato de AGENTS.md (Resumen, Seguridad, Datos, Costos, Pruebas, Riesgos).

| Tarea | Skill |
|---|---|
| Cambio multi-archivo o feature nueva | `plan-before-code` |
| Escribir/editar TS/TSX | `rn-ts-best-practices` |
| Pantallas, componentes, UI | `ui-mobile-design` |
| Listas, renders, animaciones, listeners | `rn-performance-audit` |
| Servicios, caché, Firestore, callables | `state-and-api-contracts` |
| Bug o error | `systematic-debugging` |
| Revisión después de editar | `logic-reviewer`, `security-and-hygiene` |
| Tests | `testing-and-qa` |
| Refactor o commit | `git-and-refactor` |
| Herramientas LLM/agentes externos | `external-agents-integration` |

Comandos rápidos: `/revisar`, `/qa`, `/fix`, `/plan` (en `.claude/commands/`).
