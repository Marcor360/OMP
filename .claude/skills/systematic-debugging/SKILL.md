---
name: systematic-debugging
description: Protocolo obligatorio para cualquier bug, error, crash, test fallido, error de TypeScript, build roto o comportamiento inesperado en OMP. Úsala en cuanto aparezca un stack trace o el usuario diga "no funciona", "falla", "error", "crash". Exige leer el error completo, reproducir y aislar la causa raíz, aplicar el cambio mínimo y verificar con tsc, lint y tests mostrando la salida real.
---

# Systematic debugging (OMP)

**Nunca** edites varios archivos "a ver si se arregla". Una hipótesis, una prueba, un cambio.

## 1. Leer
- Lee el error/stack trace **completo**: mensaje, primer frame propio (`app/`, `src/`, `functions/src/`), causa anidada (`cause`), código de Firebase (`permission-denied`, `failed-precondition` = índice faltante, `unauthenticated`, `functions/...`).
- Identifica el entorno: Expo Go / dev client / release, Android / iOS / Web, emulador vs producción, rol del usuario.

## 2. Reproducir y aislar
- Reproduce con el mínimo: test Jest (`npm test -- <archivo>`), test de reglas (`npm run test:rules`), o pasos manuales concretos.
- Lee el código involucrado de punta a punta (ruta → hook → servicio → Rules/Function). Revisa cambios recientes: `git log -p -n 5 -- <archivo>`, `git diff`.
- Formula la causa raíz en una frase: "X ocurre porque Y cuando Z". Si no puedes, sigue investigando (agrega logs temporales con `createLogger`, no `console.log`, y quítalos después).
- `permission-denied`: compara el path y payload reales con `rules_src/` (no edites `firestore.rules` a mano: se genera con `npm run build:rules`).

## 3. Cambio mínimo
- Corrige la causa, no el síntoma (no `try/catch` vacío, no `?.` para ocultar datos que deberían existir, no `any`).
- Toca el menor número de archivos. Si el fix requiere más de uno o cambia un contrato, usa `plan-before-code`.
- Añade un test que falle sin el fix cuando sea razonable.

## 4. Verificar (mostrar salida real)
```bash
npm run typecheck
npm run lint
npm test -- <tests relacionados>
npm --prefix functions run build && npm --prefix functions test   # si tocaste functions/
npm run test:rules                                                 # si tocaste rules_src/
```
Si algo no se puede correr (p. ej. falta Java para emuladores), dilo explícitamente. No declares "arreglado" sin evidencia.

## Reporte
Causa raíz · Fix (archivos:líneas) · Evidencia (salida de comandos) · Riesgos/otras pantallas afectadas.
