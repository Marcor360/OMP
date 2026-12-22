---
name: rn-ts-best-practices
description: Reglas estrictas de TypeScript, JavaScript y React Native/Expo para OMP (Expo 57, RN 0.86, React 19.2 con React Compiler, Expo Router, NativeWind, Firebase 13). Úsala al escribir o editar cualquier archivo .ts/.tsx — componentes, hooks, servicios, utils o Cloud Functions. Prohíbe any y as unknown as; define patrones de hooks, separación lógica/UI y manejo seguro de promesas.
---

# RN + TS best practices (OMP)

## TypeScript (`strict: true`)
- **Prohibido** `any`, `as unknown as X`, `@ts-ignore`, `@ts-expect-error` sin comentario, y `!` (non-null) para silenciar posibles `undefined`. Si es inevitable, avísalo en el reporte final.
- Datos externos (Firestore `doc.data()`, respuestas de callables, AsyncStorage, params de ruta) entran como `unknown` o `DocumentData` y se **normalizan** con una función mapper tipada (patrón existente en `src/services/*` y `src/modules/*/services`). No castees `doc.data() as Meeting`.
- Prefiere uniones discriminadas (`{ status: 'loading' } | { status: 'error'; error: AppError } | { status: 'ready'; data: T }`) a varios booleanos.
- Usa `satisfies` para objetos de configuración, `as const` para literales, genéricos con restricciones (`<T extends { id: string }>`).
- `catch (error: unknown)` y normaliza con `src/utils/errors/errors.ts` / `src/lib/firebase/errors.ts`.
- Tipos compartidos en `src/types/` o `src/modules/<dominio>/types`; no los redeclares.
- Imports con alias `@/src/...`. Sin imports sin usar.

## React / React Native
- Componentes de función, props tipadas con `type Props = {...}`. Un componente por archivo cuando es reutilizable.
- **React Compiler activo**: no añadas `useMemo`/`useCallback`/`memo` por reflejo; respeta las reglas de `react-hooks` (lint) — sin mutar props/estado, sin leer refs durante render, componentes no definidos dentro de otros componentes (`react-hooks/static-components` es error).
- Separación: rutas `app/` delgadas → pantalla (`src/screens` o `src/modules/*/screens`) → hook (`use-*.ts`) con estado y efectos → servicio (Firestore/callables). Los componentes no importan `firebase/firestore` directamente.
- Hooks personalizados: devuelven objeto tipado estable (`{ data, loading, error, refresh }`), limpian todo en el cleanup, ignoran resultados tras unmount/cambio de dependencias.
- Estilos con NativeWind `className` y colores de `useAppColors()`/`src/styles`; no hardcodees hex.
- Textos con `useI18n`/`t()` de `src/i18n`; nunca strings visibles hardcodeados.
- Navegación con `expo-router` (`router.push`, `<Link>`, `useLocalSearchParams` tipado con `typedRoutes`).
- Logs con `createLogger(scope)` de `src/utils/logger`, no `console.log`.

## Promesas
- `async/await` con `try/catch/finally`; el `finally` resetea `loading`/`saving`.
- Nada de promesas flotantes: `void promise` solo si el error está manejado adentro.
- Operaciones paralelas independientes con `Promise.all`; si una puede fallar sin invalidar el resto, `Promise.allSettled`.
- Mostrar errores al usuario con `ErrorState`/`ActionErrorBanner`/toast, con mensaje traducido.

## Cloud Functions (`functions/`)
- Valida `request.auth`, perfil activo, `congregationId` y rol en servidor. Valida el payload campo por campo (tipo, longitud, enums) antes de usarlo.
- Errores con `HttpsError` y códigos correctos; no expongas stack ni datos internos.
