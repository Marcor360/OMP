---
description: Genera un plan técnico con plan-before-code sin modificar ningún archivo
argument-hint: "<feature o cambio a planificar>"
---

Planifica (solo lectura, **no edites ni crees archivos**):

$ARGUMENTS

1. Lee `AGENTS.md` y explora el dominio afectado (`app/`, `src/modules/`, `src/services/`, `functions/src/`, `rules_src/`). Usa `git grep` para encontrar lo que ya existe y evitar duplicados.
2. Aplica la skill `plan-before-code`: responde la checklist de AGENTS.md y entrega el plan con su formato (objetivo, archivos a crear/editar, flujo de datos, Firestore paths y costo de lecturas, seguridad por rol, i18n, riesgos, verificación, fuera de alcance).
3. Indica qué skills se usarán en la implementación (`ui-mobile-design`, `state-and-api-contracts`, `testing-and-qa`, etc.).
4. Lista las preguntas abiertas que bloquean la implementación.

Termina preguntando si apruebo el plan. No implementes hasta recibir aprobación.
