# Notificaciones

OMP usa tres piezas:

- Expo Notifications en el cliente.
- Firebase Admin Messaging / Cloud Functions para envio y limpieza.
- Firestore para notificaciones internas.

## Datos

- Tokens por usuario: `/users/{uid}/pushTokens/{tokenDocId}`.
- Notificaciones por congregacion: `/congregations/{congregationId}/notifications/{notificationId}`.

## Reglas

- El token pertenece al usuario autenticado.
- No guardar tokens globales sin usuario y congregacion.
- No enviar notificaciones masivas sin segmentar por congregacion.
- Nunca notificar usuarios de otra congregacion.
- Desactivar tokens cuando Expo devuelva `DeviceNotRegistered`.
- Los envíos pueden autenticarse con `EXPO_ACCESS_TOKEN`; ver [push-security-rollout.md](push-security-rollout.md).

## Temas y preferencias

Cada aviso pertenece a un tema que la persona puede apagar en Configuración. La lista vive en
`functions/src/shared/notification-preferences.ts` y la comparten la app y las Functions. Sin valor guardado, el
tema está activo, y `notificationsEnabled: false` los apaga todos.

| Tema | Campo en `/users/{uid}` | Avisos | Quién lo ve |
| --- | --- | --- | --- |
| Reuniones | `platformNotifications` | Asignación, cambio, retiro y recordatorio tres días antes | Todos |
| Acomodadores, micrófonos y lectores | `hospitalityNotifications` | Lista publicada y cambios | Ancianos y siervos ministeriales con esos puestos |
| Salidas a discursar | `outgoingTalksNotifications` | Salida registrada | Ancianos y siervos ministeriales autorizados a discursar |
| Limpieza | `cleaningNotifications` | Limpieza asignada a su grupo | Quien participa en limpieza |
| Territorios | `territoriesNotifications` | Faltan los del próximo mes | Encargados y auxiliares de predicación o territorios |
| Pagos | `billingNotifications` | Vencimiento, gracia, restricción y pago fallido | Quien puede ver los pagos |
| Eventos | `eventsNotifications` | Evento nuevo o modificado | Todos |
| Anuncios | `announcementsNotifications` | Anuncio enviado a la congregación | Todos |

Un aviso nuevo debe usar uno de estos temas o agregar el suyo ahí, en `notification-topics.ts` (app) y en
`rules_src/08-users-validation.rules`.

## Anuncios

Se guardan en `/congregations/{congregationId}/announcements/{announcementId}` y los lee toda la congregación en
`/announcements`, aunque tenga apagado el tema. Solo escriben `sendAnnouncementByManager` y
`deleteAnnouncementByManager` (`functions/src/announcements.ts`), con el permiso `avisos` de los eventos: administrador,
`manage`, o `create` y `edit`.

- El anuncio y un aviso por persona se crean en una transacción; `requestId` evita repetir el envío.
- No se avisa a quien envía, a personas inactivas ni a quien apagó el tema.
- Límites: 100 caracteres de título, 1,000 de mensaje y 10 anuncios por congregación cada 24 horas. Los envíos
  se cuentan en `private/announcementSends` (solo lo escribe el servidor), así que borrar anuncios no libera el límite.
- Borrar un anuncio borra también sus avisos.
- Despliegue: Functions, reglas y después app y web.

## Pruebas

- Pedir permiso con explicacion previa.
- Probar en development build o release.
- Mantener canales Android.
- Confirmar deep links.
- Confirmar contador de no leidas.
- Confirmar marcado como leida.
