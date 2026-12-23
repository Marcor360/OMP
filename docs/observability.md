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

## Métricas de uso

`recordHourlyUsage` corre cada hora en punto (hora de México) y guarda en `usageDaily/{AAAA-MM-DD}` cuántas personas usaron OMP en la hora anterior, por congregación:

```ts
{ date: '2026-12-22'; timeZone: 'America/Mexico_City'; hours: { '19': { [congregationId]: number } } }
```

- Cuenta a quien renovó su sesión en esa hora (`lastRefreshTime` de Firebase Auth). El cliente no envía nada y no se guarda qué persona fue.
- Una hora sin uso se guarda como `{}`; una hora ausente no se midió. No hay historial anterior al despliegue.
- El token dura una hora: quien vuelve antes de que venza cuenta solo en la hora en que se renovó.
- Auth solo conserva la última renovación: quien renueva otra vez entre la hora en punto y la lectura no cuenta en la hora anterior. Son totales aproximados. Una hora ya medida no se recalcula.
- Costo por hora: una lectura del documento del día, una de `users` por persona activa y una escritura.
- Los clientes no tienen acceso a la colección: la lee el panel administrativo con Admin SDK.
