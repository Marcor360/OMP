# 6. Funciones del servidor

> **En pocas palabras:** Son el único camino para los cambios delicados. Unas las llama la app, otras reaccionan cuando cambia un documento y otras corren a una hora fija.

Se ejecutan en `us-central1` y se exportan desde `functions/src/index.ts`. Hay cuatro formas de activarlas:

| Tipo | Se activa cuando |
| --- | --- |
| **Llamada** | La app la invoca con la sesión del usuario |
| **Disparador** | Cambia un documento |
| **Programada** | Llega su hora (Ciudad de México) |
| **HTTP** | La llama un servicio externo |

Las que modifican datos comprueban, en este orden: sesión, perfil activo, congregación, permiso, restricción de pago y datos recibidos.

## Usuarios

| Función | Tipo | Qué hace |
| --- | --- | --- |
| `createUserByAdmin` | Llamada | Crea la cuenta y el perfil. Respeta el límite del plan. |
| `updateUserByAdmin` | Llamada | Cambia datos, rol, cargos y permisos. También reactiva una cuenta. |
| `updateUserPasswordByAdmin` | Llamada | Pone una contraseña nueva. Solo administradores. |
| `disableUserByAdmin` | Llamada | Desactiva la cuenta e impide que entre |
| `deleteUserByAdmin` | Llamada | Borra la cuenta y el perfil |
| `listUsersForCurrentCongregation`, `listUsersPageForCurrentCongregation` | Llamada | Lista personas con los datos que cada quien puede ver |
| `getUserImportTemplateByAdmin`, `previewUserImportByAdmin`, `applyUserImportByAdmin` | Llamada | Carga masiva: plantilla, revisión y aplicación |
| `reconcileDerivedPermissionsOnUserWrite` | Disparador `users` | Calcula los permisos del cargo |
| `reconcileDerivedPermissionsScheduled` | Diaria, 03:17 | Corrige permisos desfasados |
| `deleteAuthUserOnProfileDelete` | Disparador `users` | Borra la cuenta al borrar el perfil |
| `deleteUserProfileOnAuthDelete` | Authentication (Gen1) | Borra el perfil al borrar la cuenta |
| `beginPasskeyRegistration`, `finishPasskeyRegistration`, `beginPasskeyLogin`, `finishPasskeyLogin`, `listPasskeys`, `deletePasskey` | Llamada | Sin uso: ninguna pantalla las llama |

## Reuniones y asignaciones

| Función | Tipo | Qué hace |
| --- | --- | --- |
| `createMeetingByManager`, `updateMeetingByManager`, `deleteMeetingByManager` | Llamada | Crea, cambia y borra reuniones |
| `setMeetingPublicationStatus` | Llamada | Pasa de borrador a asignaciones y a publicada |
| `createMeetingAssignmentByManager`, `updateMeetingAssignmentByManager`, `deleteMeetingAssignmentByManager` | Llamada | Asignaciones dentro de una reunión |
| `getMeetingAssignmentSaveStatus` | Llamada | Confirma si un guardado interrumpido se completó |
| `getMeetingWorkReview`, `getPlanningHealthByManager` | Llamada | Detectan huecos y conflictos |
| `syncMeetingCleaningAssignmentsByManager`, `retryMeetingCleaningSync` | Llamada | Reparten la limpieza de una reunión |
| `cleanupMeetingSubcollectionsOnDelete` | Disparador `meetings` | Borra lo que contenía la reunión |
| `notifyMeetingPublicationAndChanges` | Disparador `meetings` | Avisa al publicar o cambiar |
| `sendMeetingReminderThreeDaysBefore` | Diaria, 20:00 | Recuerda las reuniones de dentro de tres días |
| `sendMeetingReminderSameDay` | Diaria, 13:00 | Recuerda la reunión de entre semana de hoy |
| `saveUnavailablePeriod`, `deleteUnavailablePeriod` | Llamada | Fechas no disponibles |
| `createOutgoingTalkByManager`, `updateOutgoingTalkByManager`, `cancelOutgoingTalkByManager`, `completeOutgoingTalkByManager` | Llamada | Salidas a discursar |
| `saveTalkTopicsByManager`, `deleteTalkTopicByManager` | Llamada | Lista de temas de discursos |

## Listas y limpieza

| Función | Tipo | Qué hace |
| --- | --- | --- |
| `getHospitalityPlanningAvailability` | Llamada | Entrega al planificador disponibilidad e historial |
| `ensurePlanningMeetingsByManager` | Llamada | Crea las reuniones que falten para las fechas elegidas |
| `saveHospitalityScheduleDraftByManager` | Llamada | Guarda el borrador |
| `publishHospitalityScheduleByManager` | Llamada | Valida conflictos y publica |
| `assignHospitalityAssignmentByManager`, `substituteHospitalityAssignmentByManager` | Llamada | Cubre un puesto o sustituye a alguien |
| `archiveHospitalityScheduleByManager` | Llamada | Archiva la lista |
| `notifyHospitalitySchedulePublished` | Disparador `hospitalitySchedules` | Avisa a cada persona una sola vez |
| `publishCleaningScheduleByManager` | Llamada | Publica el programa de limpieza |
| `createCleaningGroupByManager`, `updateCleaningGroupByManager`, `deactivateCleaningGroupByManager`, `deleteCleaningGroupByManager` | Llamada | Grupos de limpieza |
| `addCleaningGroupMembersByManager`, `removeCleaningGroupMemberByManager` | Llamada | Integrantes |
| `listCleaningGroupsForCurrentUser`, `listCleaningGroupMembersPageForCurrentUser`, `listCleaningAssignableUsersPageByManager` | Llamada | Consultas |

## Eventos, territorios, informes y organigrama

| Función | Tipo | Qué hace |
| --- | --- | --- |
| `createEventByManager`, `updateEventByManager`, `deleteEventByManager` | Llamada | Eventos y turnos, sin traslapes |
| `listEventPlanningPeople`, `saveServiceGroupByAdmin` | Llamada | Personas y grupos de servicio |
| `notifyEventChanges` | Disparador `events` | Avisa de cambios |
| `sendEventReminderTwoDaysBefore` | Diaria, 20:00 | Recuerda los eventos que empiezan en dos días. Los anuncios no. |
| `remindMissingPreachingReports` | Llamada | El encargado de predicación recuerda el informe a quienes faltan. Máximo un aviso por persona, mes y día. |
| `sendPreachingReportReminders` | Último día del mes, 20:00 | Recuerda el informe de ese mes. Omite a las congregaciones sin informes en ese mes ni en el anterior. |
| `scheduledEventsCleanup` | Diaria, 00:00 | Borra eventos terminados |
| `remindNextMonthTerritoryAssignments` | Diaria, 08:30 | En los últimos cinco días del mes, avisa si faltan los territorios del siguiente |
| `scheduledMonthlyTerritoryAssignmentsCleanup` | Diaria, 02:00 | Borra repartos de meses anteriores |
| `reconcileOrgChartOnUserWrite` | Disparador `users` | Actualiza el organigrama |
| `regenerateOrgChart`, `listOrgChartUsersForCurrentCongregation` | Llamada | Regenera y consulta |

## Avisos

| Función | Tipo | Qué hace |
| --- | --- | --- |
| `notifyAssignmentUsers`, `notifyCongregationAssignmentUsers`, `notifyMeetingAssignmentUsers` | Disparador `assignments` | Crean el aviso de una asignación |
| `sendExpoPushOnNotificationCreated` | Disparador `notifications` | Envía el push |
| `processPendingExpoPushDispatches` | Cada minuto | Reintenta los envíos fallidos |
| `processPendingExpoPushReceipts` | Cada cinco minutos | Revisa la entrega y desactiva teléfonos que ya no existen |
| `bindPushInstallation`, `revokePushInstallation` | Llamada | Vincula y desvincula un teléfono |
| `scheduledNotificationsCleanup` | Día 1, 01:00 | Borra avisos de más de seis meses |
| `scheduledLegacyRootNotificationsMigration` | Diaria | Migra avisos del formato anterior |

## Inicio

| Función | Tipo | Qué hace |
| --- | --- | --- |
| `markDashboardStaleOnMeetingWrite`, `…OnMeetingAssignmentWrite`, `…OnAssignmentWrite` | Disparador | Marcan el resumen como desactualizado |
| `refreshDashboardSummaryForCurrentCongregation` | Llamada | Recalcula el resumen |
| `scheduledDashboardSummaryRefresh` | Cada hora, de 06:00 a 22:00 | Recalcula los desactualizados |

## Pagos

| Función | Tipo | Qué hace |
| --- | --- | --- |
| `createStripeCheckoutSession` | Llamada | Abre el pago en Stripe |
| `createStripePortalSession` | Llamada | Abre el portal para cambiar tarjeta, plan o cancelar |
| `getStripeBillingUsage` | Llamada | Usuarios activos frente al límite |
| `stripeWebhook` | HTTP | Recibe los eventos de Stripe y verifica su firma |
| `sendBillingPaymentReminders` | Diaria, 08:00 | Avisa antes del cobro, durante la gracia y al restringir |
| `scheduledBillingHistoryCleanup` | Diaria, 03:30 | Borra pagos de más de 365 días |
| `setBillingExemptionByRootAdmin` | Llamada | Concede o quita una exención |

## Mantenimiento

`scheduledDataCleanup` se ejecuta el día 1 de cada mes a las 01:00. Borra reuniones, asignaciones, listas y cuentas vencidas según los [plazos del capítulo 3](03-base-de-datos.md#cuánto-se-conserva-cada-dato), y pide a las apps que renueven su caché.

## Agregar una función

1. Escribe la lógica en el archivo de su dominio. Reutiliza los validadores existentes.
2. Expórtala en `functions/src/index.ts`.
3. Agrega pruebas en `functions/src/__tests__/`.
4. Llámala desde un servicio de `src/services/`, nunca desde una pantalla.
5. Agrégala a esta página.

Siguiente: [7. Flujos principales](07-flujos.md)
