---
description: QA de una pantalla o flujo de OMP — bugs de lógica, estados faltantes, casos borde y rendimiento RN
argument-hint: "[ruta de pantalla/módulo, p. ej. app/(protected)/cleaning o src/modules/cleaning]"
---

Haz QA de: $ARGUMENTS (si está vacío, la pantalla/archivo abierto o lo último que se editó en esta sesión; si no queda claro, pregunta).

1. Sigue el flujo completo: ruta en `app/` → pantalla → hooks → servicios → Firestore paths/callables → Rules/Function.
2. Aplica `logic-reviewer` (casos borde, doble tap, race conditions, effects, permisos por rol y congregación).
3. Aplica `ui-mobile-design`: verifica los 4 estados (carga, vacío, error, éxito) + "sin permiso", confirmaciones destructivas, safe areas, teclado, accesibilidad, i18n es/en, tema claro/oscuro, layout web.
4. Aplica `rn-performance-audit`: listas, re-renders, listeners sin cleanup, lecturas de Firestore innecesarias, caché e invalidación.
5. Revisa si hay tests del flujo (`__tests__`) y qué casos faltan (`testing-and-qa`).
6. **No modifiques archivos.**

Salida:
- Tabla de estados (carga/vacío/error/éxito/sin permiso): ✅ / ❌ con archivo:línea
- **Críticos** / **Advertencias** / **Mejoras**
- Casos de prueba manuales sugeridos por rol (admin, supervisor, user) y plataforma (Android, iOS, Web)
