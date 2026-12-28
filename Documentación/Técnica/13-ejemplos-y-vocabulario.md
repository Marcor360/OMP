# 13. Ejemplos y vocabulario

> **En pocas palabras:** cómo se llama en el código lo que ves en la app, y cómo se ve un documento ya lleno.

## De la pantalla al código

| En la app | En el código |
| --- | --- |
| Usuario, Supervisor, Administrador | `role`: `user`, `supervisor`, `admin` |
| Cargo (encargado, auxiliar) | `serviceAssignments` |
| Nombramiento | `privileges` |
| Participación autorizada | `participation.roles` |
| Partes de la reunión | `meetingParts` |
| Reunión de entre semana, de fin de semana | `midweek`, `weekend` |
| Borrador, En asignaciones, Publicada | `draft`, `awaiting_assignments`, `published` |
| Plan (Micrófonos, acomodadores y lectores) | `hospitalitySchedules` |
| Hospitalidad (nombre anterior de esas listas) | `hospitality…` |
| Programa de limpieza | `cleaningSchedules` |
| Salidas a discursar | `outgoingTalks` |
| Temas de discursos | `talkTopics` |
| Fechas no disponibles | `unavailability` |
| Grupo de predicación | `preachingGroups` |
| Grupo de servicio | `serviceGroups` |
| Asignación mensual | `monthlyTerritoryAssignments` |
| Informe | `preachingReports/{mes}/submissions` |
| Recorrido del sistema | `users/{uid}/learning/tours` |
| Anuncio (de la congregación) | `events` con `type: "anuncio"` |
| Anuncio (del propietario) | `systemAnnouncements` |

Las confusiones más comunes: *hospitalidad* en el código son los acomodadores; `Plan` puede ser la lista o el plan de pago; hay tres clases de grupos; y hay dos clases de anuncios.

## Ejemplos de documentos

Todos son inventados y muestran solo los campos principales. El detalle está en el [capítulo 3](03-base-de-datos.md).

### Una persona

`users/uid_andres`. Encargado de limpieza que no es administrador:

```json
{
  "displayName": "Andrés Vega",
  "email": "andres.vega@ejemplo.test",
  "congregationId": "cong_ejemplo",
  "role": "user",
  "isActive": true,
  "serviceAssignments": [
    { "position": "encargado", "department": "limpieza", "label": "Encargado de Limpieza" }
  ],
  "derivedPermissions": {
    "limpieza": { "view": true, "create": true, "edit": true, "delete": true, "manage": true }
  },
  "privileges": { "isElder": true, "isMinisterialServant": false },
  "participation": { "roles": ["microphone", "attendant", "cleaning"], "monthlyLimit": 2 },
  "meetingParts": ["bibleReading"],
  "cleaningGroupId": "grupo_norte"
}
```

Lo que enseña: el acceso a limpieza viene del **cargo**, no de ser anciano. `derivedPermissions` lo escribe el servidor.

### Una reunión

`congregations/cong_ejemplo/meetings/planning-2027-01-06-midweek`:

```json
{
  "title": "Reunión Vida y Ministerio Cristianos",
  "type": "midweek",
  "meetingCategory": "midweek",
  "publicationStatus": "awaiting_assignments",
  "meetingDate": "2027-01-06 (Timestamp)",
  "sections": [
    {
      "sectionKey": "treasuresOfTheBible",
      "order": 0,
      "isEnabled": true,
      "assignments": [
        {
          "assignmentKey": "treasuresOfTheBible-1",
          "title": "Discurso de Tesoros de la Biblia",
          "assignmentScope": "internal",
          "assignees": [
            { "assigneeUserId": "uid_samuel", "assigneeNameSnapshot": "Samuel Ortiz" }
          ]
        }
      ]
    }
  ],
  "assignedUserIds": ["uid_samuel"],
  "cleaningAssignmentMode": "selected",
  "cleaningGroupIds": ["grupo_norte"]
}
```

Lo que enseña: el programa va **dentro** del documento. `assignedUserIds` repite a las personas para poder consultarlas. `assigneeNameSnapshot` guarda el nombre del momento.

### Un puesto de la lista

`congregations/cong_ejemplo/hospitalitySchedules/lista_enero/items/fila_1`:

```json
{
  "scheduleId": "lista_enero",
  "meetingId": "planning-2027-01-06-midweek",
  "meetingDate": "2027-01-06",
  "meetingType": "midweek",
  "roleKey": "microphoneOne",
  "roleLabel": "Micrófono 1",
  "userId": "uid_tomas",
  "userNameSnapshot": "Tomás Peña",
  "status": "scheduled",
  "automatic": true
}
```

Lo que enseña: `automatic` separa lo que propuso OMP de lo que eligió una persona. **Rehacer solo lo automático** depende de eso.

### Los territorios de un mes

`congregations/cong_ejemplo/monthlyTerritoryAssignments/2027-01`:

```json
{
  "monthId": "2027-01",
  "assignments": [
    { "scope": "congregation", "territoryIds": ["territory_4"], "territoryNumbers": [4] },
    { "scope": "group", "groupId": "grupo_1", "territoryIds": ["territory_2"], "territoryNumbers": [2] }
  ]
}
```

Lo que enseña: un documento por mes, con un destino por grupo. No hay asignación a una sola persona.

### Un aviso

`congregations/cong_ejemplo/notifications/aviso_1`:

```json
{
  "userId": "uid_andres",
  "title": "Tienes una nueva asignación",
  "body": "Acomodador de puerta en la reunión del miércoles, 30 de diciembre de 2026.",
  "type": "assignment",
  "category": "platform",
  "isRead": false,
  "data": { "url": "/(protected)/meetings/planning-2026-12-30-midweek" }
}
```

Lo que enseña: crear este documento basta. El servidor envía el push y la app lo muestra en la campana.
