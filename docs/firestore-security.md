# Seguridad Firestore

Firestore Rules son la barrera real para los datos leídos o escritos por clientes. La UI solo mejora la experiencia; no reemplaza la autorización.

## Principios

- Exigir autenticación para datos protegidos.
- Usar `/users/{uid}` como fuente de rol, estado y congregación.
- Validar la misma congregación en lecturas y escrituras.
- Mantener `/system/{docId}` sin escritura cliente y `dashboardSummary` como solo lectura cliente.
- Ejecutar operaciones administrativas sensibles mediante Cloud Functions.

## Índices `collectionGroup`

Las consultas `collectionGroup()` requieren índice con alcance `COLLECTION_GROUP`; los índices automáticos con alcance `COLLECTION` no bastan. Todo `fieldOverride` conserva además ASC/DESC de `COLLECTION` para no romper consultas normales.

Inventario auditado:

| Proceso | Grupo y campos |
|---|---|
| Limpieza de datos | `reuniones.endDate`, `assignments.dueDate`, `asignaciones.dueDate`, `meetings.meetingDate/endDate/startDate`, `tareas.dueDate`, `tasks.dueDate`, `archivos.endDate`, `files.endDate` |
| Limpieza de notificaciones | `notifications.createdAt` |
| Recordatorios de reuniones | `meetings.meetingDate` |
| Limpieza de facturación | `billingHistory.createdAt` |

Las eliminaciones relacionadas con eventos, reuniones y asignaciones consultan ahora la subcolección de la congregación conocida. No hacen búsquedas globales por identificadores que pueden repetirse entre congregaciones. `metadata.meetingDate` es `Timestamp`; `metadata.meetingDateLabel` es solo presentación. El campo legado localizado `metadata.date` no se usa para consultas.

`scheduledDataCleanup` tiene un mapa explícito colección→campos, pagina en lotes y continúa si un campo falla. Su resumen registra por campo documentos, archivos, notificaciones, errores, índices faltantes y duración.

## Guard de CI

`npm run check:indexes` compara el inventario auditado con `firestore.indexes.json`. Los argumentos dinámicos fallan salvo que su archivo y referencia estén en la allowlist explícita. El guard forma parte de `npm run validate` y tiene una autoprueba para el contrato de usos dinámicos.

## Despliegue seguro

1. Ejecutar `npm run check:indexes`, pruebas, lint y builds.
2. Desplegar solo índices: `firebase deploy --only firestore:indexes --project ormeprassig-public`.
3. Esperar a que todos estén en estado `READY` en Firestore.
4. Después desplegar Functions.
5. Verificar en Cloud Logging cada proceso programado: campos procesados, paginación, errores, índices faltantes y aislamiento por congregación.

No se deben desplegar Functions que dependan de índices mientras alguno siga construyéndose.

## Usuarios y roles legacy

Las escrituras administrativas de `/users/{uid}` se realizan mediante Cloud Functions. El cliente solo conserva actualizaciones del perfil propio, tokens push y campos operativos expresamente limitados. Los indicadores `protectedFromDeletion`, `isSystemUser`, `isPrimaryAdmin`, `isRootAdmin` y `systemProtected` son autoridad backend; nombres, correos y campos `createdBy*` nunca identifican usuarios protegidos.

`validSelfPhoneUpdate` permite que una persona activa cambie o quite su propio teléfono de contacto, y nada más en esa escritura: solo `phone`, `updatedAt` (hora del servidor) y `updatedBy` (ella misma), y borra `updatedByName` y `updatedByEmail` para no atribuir el cambio a otra persona. El formato es el de `src/utils/users/phone.ts`; si cambia uno, cambia el otro. El teléfono no se usa para iniciar sesión, y quién puede verlo no cambia.

### Lectura de personas

| Quién | Qué recibe | Vía |
|---|---|---|
| Admin, coordinador/secretario, `usuarios.view` o `usuarios.manage` | Perfil completo | Rules y Functions |
| Quien gestiona reuniones, asignaciones, limpieza, acomodadores/micrófonos o predicación | Directorio mínimo: nombre, estado, privilegios, participación y grupo de limpieza | `listUsersForCurrentCongregation` |
| Los demás, incluido un `supervisor` sin módulo | Solo su propio perfil | Rules |

El rol `supervisor` por sí solo no da acceso a perfiles ajenos. Los campos del directorio están en una lista cerrada, `PEOPLE_DIRECTORY_FIELDS` (`functions/src/shared/people-directory.ts`): correo, teléfono, permisos y cargos no salen.

Orden de despliegue de este cambio: Functions, después la app y al final Rules. Las versiones instaladas anteriores leen `/users` directamente al armar grupos de predicación; si Rules va primero, ese selector falla para los supervisores hasta que actualicen. `deploy:all` publica Rules primero, así que no debe usarse aquí.

### Lectura de borradores

Una reunión, su programa y las listas de acomodadores o limpieza solo son visibles para la congregación cuando se publican.

| Dato | Congregación | Además |
|---|---|---|
| `meetings` y sus `assignments` | `publicationStatus == 'published'` | Quien planifica: `canReadMeetingDrafts()` en Rules y en `permissions.ts` |
| `hospitalitySchedules` y `cleaningSchedules` con sus `items` | `status == 'published'` | Quien edita ese módulo |
| Asignación propia o del grupo de limpieza propio | Siempre | Su dueño ya recibió el aviso al crearse |

Una reunión sin `publicationStatus` cuenta como borrador. En una consulta, Rules exige que el filtro vaya en la consulta: la de un miembro lleva `publicationStatus == 'published'`, y la de asignaciones propias `congregationId` con `assignedToUid` o `cleaningGroupId`.

`dashboardSummary` lo lee toda la congregación: solo lleva conteos y reuniones publicadas, sin nombres. Un cambio en reuniones o asignaciones lo marca con `stale`; la tarea de cada hora recalcula solo los marcados y a las 6:00 (Ciudad de México) todos.

Orden de despliegue de este cambio: índices (esperar `READY`), Functions, Rules intermedias, web y app, y al final las Rules de este repositorio.

- La app nueva consulta las asignaciones propias como grupo y las Rules anteriores lo niegan: Asignaciones e Inicio fallarían. Las Rules intermedias son las anteriores más `isOwnAssignment()` y el bloque `/{path=**}/assignments/{assignmentId}`.
- Las versiones instaladas anteriores consultan sin filtro. Con las Rules finales, los miembros verán un error en Reuniones y Asignaciones hasta que actualicen.
- Hasta publicar las Rules finales, los borradores siguen legibles fuera de la pantalla.

`administrador` y `usuario` siguen aceptándose únicamente al leer documentos legacy en Rules y normalizadores. Las Functions de creación escriben exclusivamente `admin`, `supervisor` o `user`. Antes de retirar la compatibilidad se debe migrar cada documento existente, confirmar que no quedan roles legacy y ejecutar las pruebas de Rules para usuario propio, misma/otra congregación, usuarios inactivos y todos los roles.

### Cuentas protegidas y contraseñas

- Un administrador de congregación no puede editar, desactivar ni cambiar la contraseña de una cuenta con indicador de protección ni de una con `superAdmins/{uid}.isActive == true`. Lo valida `assertCanManageAccount` en Functions.
- Solo `role: 'admin'` cambia contraseñas. El permiso delegado `usuarios.edit` no alcanza.

La estructura completa de `serviceAssignments`, sus combinaciones, duplicados y unicidad congregacional se valida en `createUserByAdmin` y `updateUserByAdmin`. Rules bloquea su modificación directa: esta validación es deliberadamente backend porque Firestore Rules no puede comprobar de forma segura unicidad entre documentos ni listas complejas arbitrarias.

## Congregación en pausa, bloqueada o en mantenimiento

Rules (`07-congregation-access.rules`) y Functions (`functions/src/shared/congregation-access.ts`) aplican el mismo bloqueo; `congregation-access-block.rules.test.ts` compara ambos y falla si divergen.

- `assertCongregationAccess`: lecturas y ausencias propias. Admin SDK omite Rules, así que toda callable nueva que devuelva datos de una congregación debe llamarla.
- `assertAdministrativeBillingAccess`: escrituras administrativas. Incluye el bloqueo y el cobro.
- Siguen disponibles durante el bloqueo: pagos (para poder regularizarse), revocar notificaciones de un equipo y entrar o quitar la huella.

En Rules, un campo opcional se lee con `get(campo, valor)` o `diff()`. `data.campo` ausente es un error que consume el presupuesto de 1000 expresiones y puede negar accesos válidos.
