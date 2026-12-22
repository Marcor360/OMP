---
name: plan-before-code
description: Planificación obligatoria antes de cualquier cambio que toque más de 1 archivo, agregue una feature nueva, modifique Firestore Rules/índices/Cloud Functions o cambie un contrato de datos en OMP. Úsala antes de editar; muestra un plan breve (archivos, flujo de datos, riesgos, verificación) y espera confirmación en cambios grandes.
---

# Plan before code (OMP)

## Cuándo
- Cambio en 2+ archivos, feature nueva, nueva ruta, cambio de tipos compartidos, Rules, índices, Functions, migraciones, dependencias.
- Un fix de 1 archivo y pocas líneas no necesita plan formal.

## Pasos
1. Lee `AGENTS.md` (checklist "Before Implementing A Feature") y el código existente del dominio. Busca con `git grep` qué ya existe para **no duplicar** módulos, hooks, servicios ni componentes.
2. Responde la checklist de AGENTS.md: congregación dueña, roles que ven/crean/editan/borran, ¿Function?, ¿Rules?, ¿índice?, ¿notificación?, ¿invalidar caché?, ¿i18n?, ¿costo de lecturas?, ¿Android/iOS/Web?, ¿límites de plan?
3. Escribe el plan:

```
## Plan: <título>
**Objetivo:** 1–2 líneas.
**Archivos**
- Crear: ruta — propósito
- Editar: ruta — qué cambia
**Flujo de datos:** UI → hook → servicio → Firestore path / callable → Rules/Function
**Firestore:** paths, lecturas estimadas, getDocs vs onSnapshot, índices
**Seguridad:** roles, validación en backend
**i18n:** claves nuevas (es/en)
**Riesgos:** qué puede romperse y en qué pantallas
**Verificación:** npm run typecheck, npm run lint, npm test -- <archivos>, test:rules si aplica, pruebas manuales por rol/plataforma
**Fuera de alcance:** lo que NO se tocará
```

4. **Espera confirmación** si: toca Rules/Functions/índices/billing, más de ~5 archivos, agrega dependencias, cambia tipos compartidos o borra código. En cambios pequeños, muestra el plan y continúa.
5. Si una respuesta de la checklist es desconocida, pregunta en lugar de suponer.

No escribas código mientras planificas (el comando `/plan` es solo lectura).
