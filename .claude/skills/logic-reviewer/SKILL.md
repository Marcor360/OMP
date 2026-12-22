---
name: logic-reviewer
description: Auditoría estricta de lógica de negocio y flujo de datos en OMP. Úsala SIEMPRE después de crear o editar código (hooks, servicios, pantallas, Cloud Functions) y cuando el usuario pida "revisar", "auditar" o "¿está bien esto?". Busca casos borde, race conditions, efectos con dependencias rotas, permisos por rol/congregación y regresiones en otras pantallas. Reporta en Críticos / Advertencias / Mejoras.
---

# Logic reviewer (OMP)

Revisa el código cambiado (o el indicado) leyendo los archivos completos, no solo el diff. Sigue cada flujo: ruta `app/` → pantalla → hook → servicio → Firestore/callable → Rules/Function.

## Checklist

**Datos y casos borde**
- `null`/`undefined`: perfil aún cargando (`useUser`/`useAuth`), `congregationId` vacío, documentos borrados, campos opcionales de Firestore ausentes en docs legacy.
- Arrays vacíos, un solo elemento, listas sin paginar que crecen.
- Números: negativos, `NaN`, horas de predicación con decimales, límites de plan (100/170/270 usuarios activos) — off-by-one en "asientos disponibles".
- Fechas: usa los helpers de `src/utils/dates` (`date-key`). Verifica zona horaria local vs UTC, semanas que cruzan mes/año, `monthId` de informes, DST, comparación de strings de fecha.
- Strings: `trim()`, mayúsculas, acentos en búsquedas (`src/utils/search`).

**Concurrencia**
- Doble tap en botones de guardar/eliminar/publicar: ¿hay estado `saving`/`disabled` o guard?
- Peticiones duplicadas simultáneas: ¿usa single-flight (`session-cache`, patrón de `useAssignments`)?
- Respuestas fuera de orden: ¿un request viejo pisa el estado de uno nuevo? ¿se ignora tras unmount o cambio de congregación?
- `setState` después de unmount; listeners `onSnapshot` sin `unsubscribe`.
- Transacciones/batches en Functions: lectura-luego-escritura sin transacción.

**Effects y hooks**
- Dependencias faltantes o inestables (objetos/funciones nuevas cada render) → loops o datos viejos. React Compiler está activo: no confíes en memoización manual para corregir lógica.
- Effects que deberían ser handlers de evento.
- Cleanup de timers, suscripciones, listeners de `AppState`/`Notifications`.

**Permisos y aislamiento**
- Toda query filtra por `congregationId`. Nada global.
- Rol técnico (`admin`/`supervisor`/`user`) ≠ privilegio (`isElder`, etc.). Encargado vs auxiliar de departamento.
- La UI oculta, pero la Rule/Function **también** valida. Usuario no puede cambiar su `role`, `isActive`, `congregationId`.

**Caché y regresiones**
- Tras crear/editar/publicar/borrar: ¿se invalida la caché (`cache-control-service`, `session-cache`)?
- Busca con `git grep` otros consumidores del tipo/servicio/función tocada y evalúa si se rompen (filtros por fecha, categoría, subtipo, persona, estado).
- Cambio de contrato de callable → ¿cliente y `functions/` actualizados juntos?

## Formato de salida

```
### Críticos (bloquean merge)
- [archivo:línea] Problema. Escenario concreto: entrada/estado → resultado incorrecto. Fix sugerido.

### Advertencias
- ...

### Mejoras
- ...
```

Sin hallazgos en una categoría → escribe "Ninguno". Solo reporta lo que puedas sustentar con el código; marca como "a verificar" lo que dependa de datos en producción. Para seguridad profunda de Rules/billing usa también `.github/skills/omp-firebase-security`.
