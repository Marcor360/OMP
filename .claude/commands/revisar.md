---
description: Auditoría completa de los últimos cambios (git diff) con logic-reviewer, rn-ts-best-practices y security-and-hygiene + typecheck
argument-hint: "[ruta o rango git opcional, p. ej. HEAD~3 o src/modules/cleaning]"
---

Audita los cambios recientes de OMP. Alcance: $ARGUMENTS (si está vacío, usa los cambios sin commitear + staged; si no hay, el último commit).

1. Obtén el diff: `git status --short`, `git diff`, `git diff --cached` (o `git diff $ARGUMENTS` / `git show` según el alcance). Lee completos los archivos tocados.
2. Aplica las skills `logic-reviewer`, `rn-ts-best-practices` y `security-and-hygiene` sobre esos cambios (y `state-and-api-contracts` si tocan servicios, caché, callables o Rules).
3. Ejecuta y muestra la salida real:
   - `npx tsc --noEmit`
   - `npm run lint`
   - `npm test -- <tests relacionados con los archivos tocados>` si existen
   - si cambió `functions/`: `npm --prefix functions run build`
4. **No modifiques archivos**: solo reporta.

Formato de salida:
- **Críticos** / **Advertencias** / **Mejoras** (archivo:línea, escenario, fix sugerido)
- **Verificación**: resultado de cada comando (pasa/falla + errores relevantes)
- **Veredicto**: listo para commit / requiere cambios
