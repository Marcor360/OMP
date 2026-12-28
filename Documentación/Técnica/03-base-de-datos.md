# 3. Base de datos

> **En pocas palabras:** Casi todo vive dentro de `congregations/{id}`. Fuera quedan las cuentas (`users`), los eventos y los datos del propietario. Si buscas un dato, empieza por el [mapa](#mapa-de-colecciones); si quieres ver uno lleno, ve a los [ejemplos](13-ejemplos-y-vocabulario.md).

OMP usa Cloud Firestore, una base de datos de documentos. Un documento es una ficha con campos. Una colección agrupa documentos. Un documento puede contener subcolecciones.

Contenido:

1. [Mapa de colecciones](#mapa-de-colecciones)
2. [Relaciones](#relaciones)
3. [Colecciones raíz](#colecciones-raíz)
4. [Congregación](#congregación)
5. [Reuniones y asignaciones](#reuniones-y-asignaciones)
6. [Limpieza y listas mensuales](#limpieza-y-listas-mensuales)
7. [Predicación y territorios](#predicación-y-territorios)
8. [Organigrama y grupos de servicio](#organigrama-y-grupos-de-servicio)
9. [Avisos](#avisos)
10. [Pagos](#pagos)
11. [Bitácoras](#bitácoras)
12. [Quién lee y quién escribe](#quién-lee-y-quién-escribe)
13. [Cuánto se conserva cada dato](#cuánto-se-conserva-cada-dato)
14. [Índices](#índices)
15. [Colecciones antiguas o sin uso](#colecciones-antiguas-o-sin-uso)

En las tablas, **\*** marca un campo obligatorio.

## Mapa de colecciones

```mermaid
flowchart LR
  DB[(Firestore)]

  DB --> users
  users --> pushTokens
  users --> learning["learning/tours"]
  users --> viewedAnnouncements
  users --> passkeys

  DB --> C["congregations"]
  C --> private["private<br/>plan, billing,<br/>activeUserCapacity, userImport"]
  C --> meetings
  meetings --> ma["assignments"]
  meetings --> mr["assignmentRequests"]
  meetings --> mc["changeLogs"]
  C --> assignments
  C --> outgoingTalks
  C --> talkTopics["talkTopics/catalog"]
  C --> unavailability
  C --> hospitalitySchedules --> hi["items"]
  C --> hospitalityPlanningLocks
  C --> cleaningGroups
  C --> cleaningSchedules --> ci["items"]
  C --> territories
  C --> preachingGroups
  C --> monthlyTerritoryAssignments
  C --> preachingReports["preachingReports/mes"] --> submissions
  C --> serviceGroups
  C --> eventShiftDays
  C --> departments
  C --> departmentAssignments
  C --> notifications
  notifications --> pushReceipts
  notifications --> pushDispatches
  C --> billingHistory
  C --> changeLogs

  DB --> events
  DB --> dashboardSummary
  DB --> system
  DB --> systemAnnouncements
  DB --> superAdmins
  DB --> INT["Uso interno del servidor<br/>stripeWebhookEvents, webauthnChallenges,<br/>pushInstallations, pushInstallationRevocations,<br/>adminAuditLogs, deletedCongregations"]
```

## Relaciones

Firestore no obliga a que las relaciones existan: las mantienen la app, las reglas y el servidor. Muchos documentos guardan además una copia del nombre (`…Name`, `…NameSnapshot`) para no leer el perfil cada vez.

```mermaid
erDiagram
  CONGREGATION ||--o{ USER : "congregationId"
  CONGREGATION ||--o{ MEETING : contiene
  CONGREGATION ||--o{ EVENT : "congregationId"
  CONGREGATION ||--|| PLAN : "private/plan"
  CONGREGATION ||--o| BILLING : "private/billing"
  MEETING ||--o{ MEETING_ASSIGNMENT : contiene
  USER ||--o{ MEETING_ASSIGNMENT : "assignedToUid"
  USER ||--o{ ASSIGNMENT : "assignedToUid"
  USER ||--o{ OUTGOING_TALK : "speakerUserId"
  USER ||--o| UNAVAILABILITY : "mismo uid"
  USER ||--o{ REPORT : "userId"
  USER ||--o{ PUSH_TOKEN : contiene
  USER ||--o{ NOTIFICATION : "userId, userIds"
  HOSPITALITY_SCHEDULE ||--o{ HOSPITALITY_ITEM : contiene
  MEETING ||--o{ HOSPITALITY_ITEM : "meetingId"
  USER ||--o{ HOSPITALITY_ITEM : "userId"
  CLEANING_GROUP }o--o{ USER : "memberIds"
  CLEANING_SCHEDULE ||--o{ CLEANING_ITEM : contiene
  CLEANING_GROUP ||--o{ CLEANING_ITEM : "cleaningGroupId"
  PREACHING_GROUP }o--o{ USER : "memberIds"
  MONTHLY_TERRITORIES }o--o{ PREACHING_GROUP : "assignments.groupId"
  MONTHLY_TERRITORIES }o--o{ TERRITORY : "assignments.territoryIds"
  SERVICE_GROUP }o--o{ USER : "memberIds"
  EVENT }o--o| SERVICE_GROUP : "audience.groupId"
  DEPARTMENT ||--o{ DEPARTMENT_ASSIGNMENT : "departmentId"
  USER ||--o{ DEPARTMENT_ASSIGNMENT : "userId"
```

## Colecciones raíz

### `users/{uid}`

Una cuenta. El id es el mismo de Firebase Authentication.

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `uid`*, `email`*, `displayName`* | texto | Identidad. El correo se genera al crear la cuenta. |
| `congregationId`* | texto | Congregación a la que pertenece |
| `role`* | `admin`, `supervisor`, `user` | Rol técnico |
| `isActive`* | booleano | Si puede entrar. Cuenta para el límite del plan. |
| `status` | `active`, `inactive`, `suspended` | Estado visible |
| `phone`, `gender`, `secondLastName`, `avatarUrl`, `department` | texto | Datos personales |
| `servicePosition`, `serviceDepartment` | texto | Cargo principal (formato anterior) |
| `serviceAssignments` | lista `{position, department, label}` | Cargos |
| `permissions` | mapa | Permisos marcados a mano |
| `derivedPermissions` | mapa | Permisos que resultan de los cargos. Los calcula el servidor. |
| `privileges` | `{isElder, isMinisterialServant, isRegularPioneer, isAuxiliaryPioneer}` | Nombramientos. No dan permisos por sí solos. |
| `isElder`, `isMinisterialServant` | booleano | Copia de compatibilidad |
| `responsibilities` | `{isPreachingManager}` | Responsabilidades |
| `participation` | `{roles, monthlyLimit, once, exhausted, chairmanOnly}` | En qué puestos se le puede proponer |
| `meetingParts` | lista | Partes de la reunión autorizadas |
| `monthlyLimits` | `{outgoingTalks, meetingParts}` | Máximos por mes |
| `cleaningEligible`, `cleaningGroupId`, `cleaningGroupName` | varios | Grupo de limpieza |
| `notificationsEnabled` y ocho temas (`platform…`, `cleaning…`, `hospitality…`, `outgoingTalks…`, `events…`, `territories…`, `preachingReports…`, `billing…` + `Notifications`) | booleano | Preferencias. Sin valor significa activado. |
| `protectedFromDeletion`, `isSystemUser`, `isPrimaryAdmin`, `isRootAdmin`, `systemProtected` | booleano | Cuentas que no se pueden borrar |
| `createdBy…`, `updatedBy…`, `createdAt`, `updatedAt` | texto, fecha | Auditoría |

`participation.roles`: `chairman`, `microphone`, `attendant`, `audioVideo`, `watchtowerReader`, `midweekBibleStudyReader`, `speaker`, `cleaning`.

`meetingParts`: `treasures`, `bibleReading`, `ministry`, `living`, `congregationStudy`, `publicTalk`, `watchtowerConductor`.

Subcolecciones:

| Ruta | Contenido |
| --- | --- |
| `pushTokens/{id}` | Un teléfono: `token`, `userId`, `congregationId`, `platform`, `deviceName`, `isActive`, `serverManaged`, `locale`, `updatedAt` |
| `learning/tours` | Avance del recorrido: `schemaVersion`, `invitation`, `known`, `tours`, `updatedAt` |
| `viewedAnnouncements/{id}` | Anuncio ya visto: `announcementId`, `viewedAt` |
| `passkeys/{id}` | Llaves de acceso. Hoy ninguna pantalla las usa. |

### `events/{eventId}`

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `congregationId`*, `type`*, `color`* | texto | Tipo: uno de los once de `src/types/event.ts` |
| `title`, `location`, `superintendentName`, `superintendentWifeName` | texto | Detalles según el tipo |
| `message` | texto | Solo en `anuncio`: su texto, de hasta 1000 caracteres. Un anuncio no lleva lugar, categorías ni turnos. |
| `startDate`*, `endDate`* | fecha | Duración. En un anuncio, el final es hasta cuándo se ve. |
| `deleteAt`* | fecha | Un día después del final. Marca cuándo se borra. |
| `categories` | lista | `asamblea`, `limpieza`, `mantenimiento`, `acomodadores`, `comida`, `precursores`, `ancianos`, `otro` |
| `audience` | `{kind, groupId, name}` | A quién va dirigido: `congregation`, `service`, `cleaning` o `family` |
| `schedules` | lista | Turnos: `name`, `date`, `startTime`, `endTime`, `minutesPerShift`, `teamSize`, `teams[{memberIds, capacity}]`, `people[{uid, name}]` |
| `revision` | número | Evita que dos personas se pisen los cambios |

Límites: 6 listas de turnos, 48 turnos, 6 personas por equipo y 96 personas.

### Resto de colecciones raíz

| Ruta | Contenido |
| --- | --- |
| `dashboardSummary/{congregationId}` | Resumen de Inicio: `metrics`, `upcomingMeetings`, `generatedAt`, `updatedAt`. Solo incluye reuniones publicadas. |
| `system/maintenance` | Mantenimiento general: `maintenanceMode`, `reason`, `maintenanceStartedAt`, `maintenanceEndsAt`. Dura cinco horas como máximo. |
| `system/cacheControl` | `cacheVersion` y resumen de la última limpieza. Al subir la versión, las apps vacían su caché. |
| `systemAnnouncements/{id}` | Anuncios del propietario: `title`, `message`, `type`, `active`, `target`, `scope`, `congregationIds`, `showOnce`, `priority`, `startsAt`, `endsAt` |
| `superAdmins/{uid}` | Marca de superadministrador |
| `adminAuditLogs/{id}` | Acciones del panel: `actor`, `action`, `target`, `metadata`, `createdAt` |
| `deletedCongregations/{id}` | Constancia de una congregación borrada desde el panel |
| `stripeWebhookEvents/{eventId}` | Evita procesar dos veces el mismo aviso de Stripe |
| `pushInstallations/{hash}` | A qué cuenta pertenece cada teléfono: `uid`, `keyHash` |
| `pushInstallationRevocations/{hash}` | Teléfonos desvinculados: `revokedAt` |
| `webauthnChallenges/{id}` | Retos temporales de las llaves de acceso |

## Congregación

### `congregations/{congregationId}`

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `name`* | texto | Nombre |
| `code`, `country`, `state`, `city`, `language`, `timezone` | texto | Datos generales |
| `isActive`* | booleano | Si sus miembros pueden entrar |
| `lifecycleStatus` | `active`, `paused`, `blocked`, `archived` | Lo gestiona el panel, siempre a la par de `isActive` |
| `pausedUntil` | fecha | Fin de una pausa |
| `billing` | mapa | Estado del cobro. Ver [Pagos](#pagos). |
| `billingExemption` | `{exempt, reason, grantedBy, grantedAt, expiresAt}` | Exención de pago |

Subcolección `private/{documento}`, solo para administradores:

| Documento | Contenido |
| --- | --- |
| `plan` | Plan contratado y límite de usuarios activos |
| `billing` | Identificadores de Stripe. También lo lee quien puede ver pagos. |
| `activeUserCapacity` | Bloqueo que impide rebasar el límite al activar dos cuentas a la vez |
| `userImport` | Bloqueo que impide dos cargas masivas a la vez |

## Reuniones y asignaciones

```mermaid
classDiagram
  class Meeting {
    title
    type
    meetingCategory
    publicationStatus
    startDate, endDate, meetingDate
    chairman, chairmanUserId
    assignedUserIds[]
    cleaningAssignmentMode
    cleaningGroupIds[]
  }
  class Section {
    sectionKey
    title
    order
    sectionType
    isEnabled
  }
  class ProgramAssignment {
    assignmentKey
    title
    assignmentScope
    startTime, endTime, durationMinutes
    requiresAssistant
    controlledBy
  }
  class Assignee {
    assigneeType
    assigneeUserId
    assigneeNameSnapshot
    externalCongregationName
  }
  Meeting "1" *-- "n" Section : sections
  Section "1" *-- "n" ProgramAssignment : assignments
  ProgramAssignment "1" *-- "n" Assignee : assignees
```

El programa completo se guarda dentro del documento de la reunión. No es una subcolección.

### `meetings/{meetingId}`

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `title`*, `type`* | texto | Tipo: `midweek`, `weekend` y otros |
| `meetingCategory` | `general`, `midweek`, `weekend` | Categoría |
| `publicationStatus` | `draft`, `awaiting_assignments`, `published` | Etapa. Los miembros solo ven `published`. |
| `status` | `pending`, `scheduled`, `in_progress`, `completed`, `cancelled` | Estado de la reunión |
| `startDate`*, `endDate`*, `meetingDate`*, `publishedAt` | fecha | Fechas |
| `weekLabel`, `bibleReading`, `description`, `notes` | texto | Encabezado |
| `openingSong`, `openingPrayer`, `middleSong`, `closingSong`, `closingPrayer` | texto | Canciones y oraciones de entre semana. La oración guarda solo el nombre: no avisa ni cuenta en los máximos. |
| `chairman`, `chairmanUserId` | texto | Presidente |
| `location`, `meetingUrl`, `zoomMeetingId`, `zoomPasscode` | texto | Lugar o enlace |
| `sections` | lista | Programa |
| `midweekSections` | lista | Programa de entre semana, en su formato propio |
| `assignedUserIds`, `attendees`, `attendeeNames` | lista | Personas |
| `cleaningAssignmentMode` | `none`, `selected`, `all` | Limpieza de esa reunión |
| `cleaningGroupIds`, `cleaningGroupNames` | lista | Grupos de limpieza |
| `cleaningSyncPending` | booleano | Falta terminar de repartir la limpieza |
| `searchableText`, `organizerUid`, `organizerName`, `createdBy`, `updatedBy`, `createdAt`, `updatedAt` | varios | Búsqueda y auditoría |

Subcolecciones: `assignments` (una por persona o grupo), `assignmentRequests` (evita duplicar un guardado que se reintenta) y `changeLogs` (qué secciones cambiaron y quién lo hizo).

### `assignments/{assignmentId}`

Existe dentro de una reunión y también suelta en la congregación. Comparten forma:

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `congregationId`*, `category`*, `type`*, `title`* | texto | Categoría: `platform`, `cleaning` u `hospitality` |
| `assignedToUid`, `assignedToName` | texto | Persona |
| `cleaningGroupId`, `cleaningGroupName` | texto | Grupo, si la tarea es de un grupo |
| `assistantUserId`, `assistantName` | texto | Ayudante |
| `status` | `pending`, `in_progress`, `completed`, `cancelled`, `overdue` | Avance |
| `priority` | `low`, `medium`, `high`, `critical` | Prioridad |
| `dueDate`, `date`, `startTime`, `endTime`, `durationMinutes` | varios | Cuándo |
| `meetingId`, `section`, `description`, `notes` | texto | Contexto |
| `assignedByUid`, `assignedByName`, `createdBy`, `updatedBy`, `createdAt`, `updatedAt` | varios | Auditoría |

### `outgoingTalks/{id}`

Un hermano que discursa en otra congregación.

`speakerUserId`*, `speakerName`*, `destinationCongregationName`*, `talkDate`* (`AAAA-MM-DD`), `talkTime`* (`HH:MM`), `weekStartDate`*, `weekEndDate`*, `status`* (`scheduled`, `cancelled`, `completed`), `notes` (1000 caracteres), `createdBy`*, `updatedBy`, `createdAt`*, `updatedAt`*.

### `talkTopics/catalog`

Un solo documento con la lista de temas de discursos: `topics[{id, number, title}]`. Hasta 400 temas. El número va de 1 a 999 y es opcional; el título admite 200 caracteres. No se repiten números ni títulos. Las reuniones guardan una copia del texto, así que editar la lista no las cambia.

### `unavailability/{uid}`

Un documento por persona: `congregationId`, `userId`, `periods[{startDate, endDate}]` (hasta 20), `lastEndDate`, `updatedBy`, `updatedAt`. Los periodos terminados se descartan en el siguiente cambio.

## Limpieza y listas mensuales

### `cleaningGroups/{groupId}`

`name`* (80), `description` (300), `congregationId`*, `groupType`* (`standard` o `family`), `memberIds`* (hasta 200), `memberCount`*, `isActive`*, `createdBy`*, `createdAt`*, `updatedAt`*.

### `cleaningSchedules/{id}` y `hospitalitySchedules/{id}`

El primero es el programa de limpieza. El segundo es la lista de acomodadores, micrófonos, presidente, lectores y audio. Comparten encabezado:

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `title`* | texto | Título |
| `startDate`*, `endDate`* | `AAAA-MM-DD` | Periodo |
| `monthIds`* | lista | Uno o dos meses `AAAA-MM` |
| `totalMeetings`* | número | De 1 a 30 |
| `status`* | `draft`, `published`, `archived` | Etapa |
| `publishedAt` | fecha | Publicación |
| `optionalRoles` | mapa | Solo hospitalidad: tercer micrófono y acomodador extra |
| `draftRevision` | número | Solo hospitalidad: evita pisar cambios del borrador |

Cada fila está en `items/{itemId}`:

| Campo | Limpieza | Hospitalidad |
| --- | --- | --- |
| `scheduleId`*, `meetingId`, `meetingDate`*, `meetingType`*, `status`* | Sí | Sí |
| `cleaningGroupId`*, `cleaningGroupName`* | Sí | No |
| `roleKey`*, `roleLabel`*, `userId`*, `userNameSnapshot`* | No | Sí |
| `automatic` | No | Sí, si lo propuso el planificador |

`roleKey`: `chairman`, `microphoneOne`, `microphoneTwo`, `microphoneThree`, `attendantDoor`, `attendantAuditorium`, `attendantExtra`, `watchtowerReader`, `midweekBibleStudyReader`, `audioVideo`.

`hospitalityPlanningLocks` guarda bloqueos internos para que dos listas no asignen a la vez la misma reunión.

## Predicación y territorios

```mermaid
erDiagram
  TERRITORY {
    string id "territory_N"
    int number
    string description
    string status "active, inactive"
  }
  PREACHING_GROUP {
    string id
    int number
    string name
    string captainUserId
    string assistantUserId
    list memberIds
    bool isActive
  }
  MONTHLY_TERRITORIES {
    string monthId "AAAA-MM"
    list assignments
  }
  TARGET {
    string scope "congregation, group"
    string groupId
    list territoryIds
    list territoryNumbers
    string notes
  }
  MONTHLY_TERRITORIES ||--|{ TARGET : "assignments"
  TARGET }o--o| PREACHING_GROUP : "groupId"
  TARGET }o--o{ TERRITORY : "territoryIds"
```

Un territorio se asigna a **un grupo** o a **toda la congregación** durante un mes. No existe la asignación a una sola persona: cada quien ve los territorios de su grupo.

| Ruta | Límites |
| --- | --- |
| `territories/{territory_N}` | Descripción de 100 caracteres. Se desactiva, no se borra. |
| `preachingGroups/{id}` | Nombre de 40 caracteres y 200 integrantes. Capitán y auxiliar deben ser integrantes. |
| `monthlyTerritoryAssignments/{AAAA-MM}` | Hasta 10 destinos por mes: la congregación y nueve grupos, o diez grupos. Notas de 200 caracteres. La pantalla edita el mes actual y el siguiente, y cada guardado cambia un solo destino dentro de una transacción. |

### `preachingReports/{AAAA-MM}/submissions/{uid}`

Un informe por persona y mes. Solo lo escribe su dueño.

`userId`*, `userName`*, `congregationId`*, `congregationName`, `monthId`*, `monthName`*, `participated`*, `bibleStudies`*, `returnVisits`*, `comments` (500), `isPioneer`*, `pioneerType`, `hours` (solo precursores), `submittedAt`*, `updatedAt`*, `submittedBy`*.

## Organigrama y grupos de servicio

| Ruta | Campos |
| --- | --- |
| `departments/{id}` | `name`* (80), `description`, `icon`, `color`, `order`*, `isActive`*, `allowMultipleManagers`*, `allowMultipleAssistants`* |
| `departmentAssignments/{id}` | `departmentId`*, `departmentName`*, `userId`*, `displayName`*, `position`*, `title`*, `parentAssignmentId`, `level`*, `order`*, `isActive`* |
| `serviceGroups/{id}` | `name`, `normalizedName`, `superintendentId`, `assistantId`, `memberIds`, `isActive`, `revision` |
| `eventShiftDays/{AAAA-MM-DD}` | `reservations[{eventId, uid, start, end}]`. Impide que alguien tenga dos turnos a la misma hora. |

El organigrama se genera desde los cargos de cada usuario. `serviceGroups` se usa en los eventos y no tiene relación con `preachingGroups`.

## Avisos

### `notifications/{id}`

| Campo | Descripción |
| --- | --- |
| `userId`, `userIds` | Destinatarios |
| `title`*, `body`* | Texto |
| `type`*, `category` | Tipo (`assignment`, `event`, `billing`) y categoría |
| `isRead`*, `readAt` | Lectura |
| `data.url` | Pantalla que abre |
| `assignmentId`, `eventId`, `metadata` | Origen |
| `createdAt`, `sentBy` | Auditoría |

Subcolecciones internas: `pushDispatches` (envíos por reintentar) y `pushReceipts` (confirmaciones de entrega por revisar).

## Pagos

`congregations/{id}.billing`, visible para los miembros:

`enabled`, `provider`, `status`, `planKey`, `activeUsersLimit`, `billingDay`, `billingCycle`, `currentPeriodStart`, `currentPeriodEnd`, `nextPaymentDate`, `graceDays`, `graceStartedAt`, `graceUntil`, `adminRestricted`, `cancelAtPeriodEnd`, `updatedAt`.

`private/billing`, reservado:

`stripePriceId`, `stripeCustomerId`, `stripeSubscriptionId`, `lastPaymentStatus`, `lastInvoiceId`, `lastInvoiceUrl`, `lastStripeEventId`, `updatedAt`.

`billingHistory/{stripeEventId}`: `provider`, `type`, `status`, `amount`, `currency`, `planKey`, `stripeInvoiceId`, `stripeSubscriptionId`, `stripeCustomerId`, `hostedInvoiceUrl`, `createdAt`, `processedAt`.

Los datos de tarjeta nunca llegan a OMP: los captura Stripe en su propia página.

## Bitácoras

| Ruta | Qué registra |
| --- | --- |
| `congregations/{id}/changeLogs` | Usuarios borrados, cargas masivas, reuniones y asignaciones borradas, exenciones |
| `meetings/{id}/changeLogs` | Secciones cambiadas en cada edición |
| `adminAuditLogs` | Acciones hechas desde el panel |

## Quién lee y quién escribe

"Servidor" significa que la app nunca escribe ahí: lo hace una Cloud Function.

| Datos | Lee | Escribe |
| --- | --- | --- |
| `users` | La propia persona; quien puede ver usuarios | Servidor. Cada quien cambia su teléfono y sus preferencias de avisos. |
| `congregations` | Sus miembros | Servidor |
| `private` | Administradores | Servidor |
| `meetings` | Miembros, si está publicada; quien planifica, siempre | Servidor |
| `meetings/assignments` | Igual que la reunión; cada quien, las suyas | Servidor |
| `assignments` | Miembros | Quien administra asignaciones |
| `outgoingTalks` | Quien las administra; el discursante, las suyas | Servidor |
| `talkTopics` | Miembros | Servidor |
| `unavailability` | La propia persona; quien planifica | Servidor |
| `hospitalitySchedules` | Miembros, si está publicada; editores, siempre | Servidor |
| `cleaningGroups` | Miembros | Encargado de limpieza |
| `cleaningSchedules` | Miembros, si está publicado; encargado, siempre | Encargado. La publicación pasa por el servidor. |
| `territories`, `preachingGroups`, `monthlyTerritoryAssignments` | Miembros | Quien tenga el permiso de territorios |
| `preachingReports` | La propia persona; encargado de predicación, administrador y acceso global | La propia persona |
| `events`, `serviceGroups` | Miembros | Servidor |
| `departments`, `departmentAssignments` | Miembros | Quien administra el organigrama |
| `notifications` | El destinatario | Servidor. El destinatario la marca como leída. |
| `billingHistory` | Quien puede ver pagos | Servidor |
| `changeLogs` | Administrador, supervisor y acceso global | Servidor |
| `dashboardSummary` | Miembros | Servidor |

## Cuánto se conserva cada dato

| Datos | Plazo | Cuándo se borra |
| --- | --- | --- |
| Territorios del mes | Al terminar el mes | Cada día, 02:00 |
| Eventos | Un día después de terminar | Cada día, 00:00 |
| Listas de acomodadores publicadas o archivadas | Tres meses completos después de terminar | Día 1 de cada mes, 01:00 |
| Reuniones y asignaciones | Seis meses después de su fecha | Día 1 de cada mes, 01:00 |
| Notificaciones | Seis meses | Día 1 de cada mes, 01:00 |
| Usuarios desactivados | Seis meses después de desactivarse. Las cuentas protegidas no se borran. | Día 1 de cada mes, 01:00 |
| Historial de pagos | 365 días | Cada día, 03:30 |
| Avisos de Stripe procesados | 30 días | Automático (TTL de Firestore) |
| Informes de predicación, programas de limpieza, bitácoras | Sin borrado automático | |

Horas de la Ciudad de México. Lo borrado no se recupera desde la app. El historial que consulta el planificador también termina con la lista: es una decisión del producto.

## Índices

Se definen en `firestore.indexes.json` y se publican antes que las funciones y la app.

| Colección | Consultas que habilita |
| --- | --- |
| `meetings` | Por estado, categoría, organizador, asistente o persona asignada, ordenadas por fecha |
| `assignments` | Por persona, grupo o estado, ordenadas por fecha. También a través de todas las reuniones. |
| `items` | Filas de una lista o de una reunión |
| `hospitalitySchedules`, `cleaningSchedules` | Por estado y fecha |
| `outgoingTalks` | Por semana, estado y discursante |
| `users` | Activos por congregación y por nombre |
| `notifications` | Las de una persona, de la más reciente a la más antigua |
| `pushReceipts`, `pushDispatches` | Envíos pendientes |
| `departments`, `departmentAssignments` | Orden del organigrama |
| `adminAuditLogs` | Actividad del panel por congregación |

`npm run check:indexes` falla si una consulta de grupo no tiene su índice.

## Colecciones antiguas o sin uso

No construyas nada nuevo sobre ellas.

| Ruta | Estado |
| --- | --- |
| `congregations/{id}/persons` | Tiene reglas, pero ninguna pantalla la usa. Las personas viven en `users`. |
| `congregations/{id}/territorySchedule` | Reemplazada por `monthlyTerritoryAssignments` |
| `congregations/{id}/cleaning_groups` | Nombre anterior de `cleaningGroups` |
| `cleaningGroups`, `cleaning_groups` y `notifications` en la raíz | Cerradas. Las notificaciones viejas se migran cada día a su congregación. |

Siguiente: [4. Mapa de pantallas](04-mapa-de-pantallas.md)
