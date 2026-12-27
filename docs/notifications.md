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
| Reuniones | `platformNotifications` | Asignación, cambio, retiro y recordatorios | Todos |
| Acomodadores, micrófonos y lectores | `hospitalityNotifications` | Lista publicada y cambios | Ancianos y siervos ministeriales con esos puestos |
| Salidas a discursar | `outgoingTalksNotifications` | Salida registrada | Ancianos y siervos ministeriales autorizados a discursar |
| Limpieza | `cleaningNotifications` | Limpieza asignada a su grupo | Quien participa en limpieza |
| Territorios | `territoriesNotifications` | Faltan los del próximo mes | Encargados y auxiliares de predicación o territorios |
| Informe de predicación | `preachingReportsNotifications` | Falta enviar el informe: último día del mes a las 20:00 (ese mes) o cuando lo pide el encargado; máximo uno al día | Todos |
| Pagos | `billingNotifications` | Vencimiento, gracia, restricción y pago fallido | Quien puede ver los pagos |
| Eventos | `eventsNotifications` | Evento o anuncio nuevo o modificado, y recordatorio del evento | Todos |

Un aviso nuevo debe usar uno de estos temas o agregar el suyo ahí, en `notification-topics.ts` (app) y en
`rules_src/08-users-validation.rules`.

## Horario de los recordatorios

Hora de Ciudad de México.

| Qué se recuerda | Antes | El mismo día |
| --- | --- | --- |
| Reunión de entre semana | Tres días, 20:00 | 13:00 |
| Reunión de fin de semana | Tres días, 20:00 | No |
| Asambleas y demás eventos | Dos días antes de empezar, 20:00 | No |

- El de reuniones llega a quien tiene una parte en una reunión publicada; el de eventos, a quienes reciben el aviso
  del evento. Los anuncios no se recuerdan.
- Una reunión de entre semana que cae en sábado o domingo tampoco se recuerda el mismo día.

## Pruebas

- Pedir permiso con explicacion previa.
- Probar en development build o release.
- Mantener canales Android.
- Confirmar deep links.
- Confirmar contador de no leidas.
- Confirmar marcado como leida.
