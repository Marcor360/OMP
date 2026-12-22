---
name: testing-and-qa
description: Cómo escribir y ejecutar pruebas útiles en OMP con Jest (jest-expo), @testing-library/react-native, @firebase/rules-unit-testing, Jest en functions/ y Playwright E2E sobre emuladores demo-omp. Úsala al agregar o modificar lógica crítica (hooks, utils, validaciones, permisos, billing, servicios, Rules, Functions) o cuando el usuario pida tests o QA.
---

# Testing & QA (OMP)

Lee `docs/testing.md`. Ubicación: `src/**/__tests__/*.test.ts(x)` y `app/**/__tests__/*.test.tsx` (ver `jest.config.js`); functions en `functions/src/__tests__`; reglas con `jest.rules.config.js`; E2E en `e2e/`.

## Qué probar (prioridad)
1. Utils puros: permisos (`src/utils/permissions`), fechas, billing, validación — tabla de casos con `it.each`.
2. Reglas Firestore: permitido **y** denegado por rol (admin/supervisor/user), otra congregación, usuario inactivo, auto-escalamiento de `role`/`isActive`/`congregationId`.
3. Cloud Functions: auth faltante, rol insuficiente, payload inválido, idempotencia.
4. Hooks/servicios: carga, error, vacío, invalidación de caché, single-flight, cleanup al desmontar.
5. Componentes: solo comportamiento visible (texto, accesibilidad, interacción), no estructura interna.

## Reglas
- Arrange–Act–Assert, independiente y determinista: fija la fecha con `jest.useFakeTimers().setSystemTime(...)`; sin depender del orden de tests.
- Busca por rol/texto accesible (`getByRole`, `getByText`), no por `testID` salvo necesario; nunca snapshots grandes.
- Mockea solo en el borde (Firebase SDK, `expo-*`, red). Reutiliza mocks de `jest.setup.js` y los tests vecinos.
- Un test por comportamiento; nombre que describa el caso (`'rechaza crear usuario cuando se excede el plan'`).
- Datos sintéticos; nunca datos reales de congregaciones.
- Respeta los umbrales de cobertura de `jest.config.js` (no bajarlos).
- Un test que pasa sin el fix no prueba el fix: verifica que falla antes.

## Comandos
```bash
npm test -- src/utils/permissions          # subset
npm test -- --coverage --runInBand
npm run test:rules                         # Java 21 + emulador
npm --prefix functions test -- --runInBand
npm run test:e2e                           # Playwright + emuladores
npm run quality:check                      # suite completa
```

## Reporte
Tests añadidos/modificados, comando ejecutado y salida real (pasan/fallan), casos que quedaron sin cubrir y por qué. QA de navegador/accesibilidad: `.github/skills/omp-playwright-qa`.
