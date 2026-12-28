# 12. Diagnóstico de fallas

> **En pocas palabras:** pide el código de error y la hora, decide en qué capa está la falla y busca ahí. No empieces por el código.

## Primero, ubica la capa

```mermaid
flowchart TB
  A([Alguien reporta una falla]) --> B{"¿Muestra un<br/>código?"}
  B -- sí --> C[Búscalo en el catálogo de errores]
  B -- no --> D{"¿Le pasa a todos?"}
  C --> E{"¿Qué letras?"}
  E -- "PER" --> P[Permisos o pago]
  E -- "SIS-004 a 006" --> F[Functions: registros o despliegue]
  E -- "SIS-013" --> I[Falta un índice]
  E -- "otras" --> U[Sigue la solución del catálogo]
  D -- sí --> G["Mantenimiento, despliegue<br/>o servicio caído"]
  D -- no --> H["Su cuenta, su dispositivo<br/>o su versión de la app"]
```

El catálogo completo es [errores.md](../../docs/errores.md). Se genera desde el código, con la causa y la solución de cada uno.

## Síntomas comunes

| Síntoma | Causa más probable | Dónde mirar |
| --- | --- | --- |
| «No tengo permiso» y antes podía | Cambió su cargo, o la congregación está restringida por pago | `users/{uid}`: `role`, `permissions`, `derivedPermissions`. `congregations/{id}.billing.adminRestricted`. |
| Cambié el cargo y no se refleja | El disparador no terminó o falló | Registros de `reconcileDerivedPermissionsOnUserWrite`. Se corrige solo a las 03:17. |
| Una reunión desapareció para los miembros | La editaron y volvió a `awaiting_assignments` | `publicationStatus` y `changeLogs` de la reunión |
| Inicio muestra números viejos | El resumen todavía no se recalcula | `dashboardSummary/{congregationId}.updatedAt` |
| No llegan los avisos a un teléfono | Tema apagado, permiso negado o teléfono sin vincular | Preferencias en `users/{uid}`, `pushTokens` y `pushReceipts` |
| No llegan a nadie | Falló el envío a Expo | `pushDispatches` y registros de los procesos de push |
| Pagaron y sigue pendiente | No llegó o falló el aviso de Stripe | Panel de Stripe → Webhooks, y registros de `stripeWebhook` |
| La web abre en «configuración incompleta» | Se compiló sin las variables de Firebase | Vuelve a compilar con `.env` y revisa con `npm run preview:web` |
| `SIS-005` o `SIS-006` al usar algo nuevo | La app es más nueva que las Functions | Publica Functions |
| La app del teléfono falla y la web no | Versión instalada anterior a las reglas | Compara la versión en **Configuración** |

## Dónde están los registros

| Qué | Dónde |
| --- | --- |
| Errores de una función | Consola de Google Cloud → Logging, filtrando por el nombre de la función |
| Tareas programadas | Los mismos registros: busca `operational_metric` con `failed` mayor que 0 |
| Pagos | Panel de Stripe → Desarrolladores → Webhooks |
| Compilaciones de Android e iOS | Panel de EAS |
| Comprobaciones de un cambio | Pestaña **Checks** del pull request |

Los registros no deben contener nombres, correos ni contenido de reuniones. Detalle: [observability.md](../../docs/observability.md).

## Reproducir sin tocar datos reales

1. Levanta los emuladores: `npx firebase emulators:start --only auth,firestore,functions --project demo-omp`.
2. Crea una cuenta con el mismo rol y cargo. `e2e/support/profiles.ts` tiene un perfil de cada tipo.
3. Repite los pasos.
4. Escribe primero la prueba que falla y después la corrección.

Nunca uses una congregación real para probar, ni abras las reglas «un momento».

## Qué pedir en un reporte

Código de error, hora, plataforma y versión, qué hacía la persona y qué esperaba ver. Los usuarios tienen esta misma lista en [Solución de problemas](<../Tutoriales/Ayuda/problemas-frecuentes.md>).

Siguiente: [13. Ejemplos y vocabulario](13-ejemplos-y-vocabulario.md)
