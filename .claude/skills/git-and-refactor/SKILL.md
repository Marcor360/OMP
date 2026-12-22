---
name: git-and-refactor
description: Refactorización segura y flujo Git en OMP (Conventional Commits validados por commitlint + Husky). Úsala al refactorizar, mover o renombrar código, limpiar duplicados, preparar commits, ramas o descripciones de PR. Garantiza cero cambios de comportamiento externo, diffs pequeños y mensajes feat:/fix:/refactor: claros.
---

# Git & refactor (OMP)

## Refactor seguro
- Objetivo: mismo comportamiento externo. Si cambia comportamiento, no es refactor: sepáralo en otro commit `fix:`/`feat:`.
- Antes: asegura tests que cubran el comportamiento (si no hay, agrega primero tests de caracterización).
- Pasos pequeños y verificables; corre `npm run typecheck` + tests relevantes después de cada paso.
- Renombres/movimientos: actualiza todos los imports (`git grep`), mantén alias `@/src/...`, no mezcles con cambios de lógica.
- No reformatees archivos completos ni cambies estilo de código ajeno al alcance.
- Consulta `docs/refactor-plan.md` y `docs/architecture.md` para no contradecir el plan existente.

## Commits (commitlint: `@commitlint/config-conventional`)
```
<tipo>(<alcance>): <resumen en imperativo, minúsculas, sin punto>

<cuerpo opcional: por qué, no qué>
```
Tipos: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `chore`, `build`, `ci`. Alcances usados: `meetings`, `billing`, `users`, `cleaning`, `assignments`, `preaching`, `territories`, `notifications`, `rules`, `functions`, `i18n`, `readme`. El repo admite resúmenes en español o inglés.

- Un commit = un cambio lógico. No incluyas `.env`, builds, logs, capturas temporales.
- Nunca `--no-verify` ni saltar hooks; si el hook falla, corrige la causa.
- Commit/push solo cuando el usuario lo pida. En `main`, crea rama primero (`claude/<tema>`, `feat/<tema>`, `fix/<tema>`).
- Releases: actualizar juntos `package.json`, `app.json` (`version`, `android.versionCode`) — ver AGENTS.md.

## PR
Título en formato de commit. Cuerpo con el formato de reporte de AGENTS.md (Resumen, Seguridad, Datos, Costos, Pruebas, Riesgos).
