# Observabilidad operativa

OMP usa Cloud Functions logger estructurado. Las métricas operativas no deben
incluir correo, nombre, UID, token de notificación, contenido de una reunión ni
otro dato personal.

## Métricas de notificaciones

Los workers de Expo Push registran eventos `operational_metric` con:

- `metric`: `notifications.push_dispatch_worker` o
  `notifications.push_receipts_worker`.
- `processed`: trabajos procesados.
- `recovered`: leases vencidos recuperados (solo dispatch).
- `durationMs`: duración del worker.

En Cloud Logging se pueden crear métricas basadas en el filtro
`jsonPayload.metric="notifications.push_dispatch_worker"` y alertas para
duración anormal, procesados acumulados en cola o errores de Functions.

## Métricas de tareas y cobros

También registran `operational_metric` con `processed`, `failed` y `durationMs`:

| `metric` | Cuenta |
| --- | --- |
| `billing.stripe_webhook` | Un evento de Stripe por registro |
| `billing.payment_reminders` | Congregaciones avisadas |
| `notifications.meeting_reminders` | Reuniones revisadas |
| `notifications.event_reminders` | Avisos escritos |
| `notifications.territory_reminders` | Avisos escritos |
| `notifications.preaching_report_reminders` | Avisos escritos |
| `dashboard.summary_refresh` | Resúmenes actualizados |
| `maintenance.territories_cleanup` | Asignaciones vencidas borradas |

Un fallo en una congregación se registra como `ERROR` y no detiene a las demás.
Para alertar basta el filtro
`jsonPayload.message="operational_metric" AND jsonPayload.failed>0`.

## Lecturas Firestore

El cliente registra origen de caché y ciclo de listeners solo en desarrollo con
`EXPO_PUBLIC_FIRESTORE_DEBUG`. Para producción, revisar las métricas nativas de
Firestore por proyecto y las cuotas de lecturas; no se envían telemetrías de
consultas desde el dispositivo porque podrían revelar hábitos de uso.

## Errores de cliente

Los códigos visibles, sus causas y soluciones están en [errores.md](errores.md).

El límite de errores de la aplicación muestra un código estable al usuario y
escribe el detalle únicamente en desarrollo. Antes de enviar errores de cliente
a un proveedor externo se debe aprobar el proveedor, el aviso de privacidad, la
retención y una lista de campos permitidos. Nunca enviar perfiles, rutas con
identificadores, tokens ni textos de notificaciones.
