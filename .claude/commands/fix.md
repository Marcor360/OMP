---
description: Corrige un error aplicando estrictamente el protocolo systematic-debugging
argument-hint: "<error, stack trace o descripción del bug>"
---

Error a corregir:

$ARGUMENTS

Aplica **estrictamente** la skill `systematic-debugging`:

1. **Leer**: analiza el error/stack trace completo; identifica primer frame propio, código de Firebase, entorno (plataforma, dev client/release, rol). Si falta información para reproducir, pídela antes de editar.
2. **Reproducir/aislar**: lee el flujo de código involucrado y cambios recientes (`git log -p -n 5 -- <archivo>`). Escribe la causa raíz en una frase: "X ocurre porque Y cuando Z".
3. **Cambio mínimo**: corrige la causa raíz en el menor número de archivos. Sin `any`, sin `try/catch` vacíos, sin ocultar el síntoma. Si requiere más de un archivo o cambia un contrato, muestra el plan (`plan-before-code`) y espera confirmación. Añade un test que falle sin el fix cuando sea razonable.
4. **Verificar** y mostrar la salida real: `npx tsc --noEmit`, `npm run lint`, tests relacionados (y `npm --prefix functions run build` / `npm run test:rules` si aplica).

Reporte final: causa raíz · archivos:líneas cambiados · evidencia de verificación · riesgos/pantallas afectadas, con el formato de AGENTS.md.
