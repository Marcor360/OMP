# 11. Cómo hacer cambios

> **En pocas palabras:** sigue una acción real por todo el código y después copia la receta que se parezca a tu cambio.

## Sigue una acción de principio a fin

Qué pasa cuando alguien toca **Publicar** en una reunión:

| # | Archivo | Qué hace |
| --- | --- | --- |
| 1 | `app/(protected)/meetings/manage.tsx` | La ruta. Solo abre la pantalla. |
| 2 | `src/screens/meetings/MeetingsManagementScreen.tsx` | `togglePublication` decide el estado siguiente y envía la versión que tenía en pantalla |
| 3 | `src/services/meetings/meeting-publish-service.ts` | Llama a la función del servidor |
| 4 | `functions/src/meetings-publication.ts` | Comprueba sesión, cargo, congregación, pago, versión y programa. Después guarda. |
| 5 | `functions/src/meetings-notifications.ts` | `notifyMeetingPublicationAndChanges` reacciona al cambio y crea los avisos |
| 6 | `functions/src/modules/notifications/sendExpoPushOnNotificationCreated.ts` | Envía el push de cada aviso |

Casi todas las acciones tienen esta forma: **ruta, pantalla, servicio, función, disparador**. Si algo falla, recorre esos archivos en ese orden.

El orden de las comprobaciones del paso 4 es el que debe tener toda función que escriba:

```mermaid
flowchart LR
  A[Sesión] --> B[Perfil activo] --> C[Permiso] --> D[Misma congregación] --> E[Pago al corriente] --> F[Versión vigente] --> G[Datos válidos] --> H([Guardar])
```

## Recetas

### Agregar un campo a un documento

1. Agrégalo al tipo en `src/types/`.
2. Léelo en su *mapper* con un valor para cuando no exista. Los documentos viejos no lo tienen.
3. Si lo escribe la app, permítelo en la validación de `rules_src/`. Si lo escribe el servidor, valídalo en la función.
4. Ejecuta `npm run build:rules`.
5. Prueba tres casos: con el campo, sin él y con un valor inválido.
6. Actualiza el [capítulo 3](03-base-de-datos.md).

### Agregar una pantalla

1. Crea el archivo de la ruta en `app/(protected)/`. Solo debe devolver la pantalla.
2. Crea la pantalla en `src/modules/{dominio}/screens/`.
3. Regístrala en `app/(protected)/_layout.tsx`.
4. Comprueba el permiso al abrirla. Ocultar el botón no basta: alguien puede escribir la dirección.
5. Incluye los estados de carga, vacío, error y sin permiso.
6. Pon todos los textos en `src/i18n/locales/es.ts` y `en.ts`.
7. Agrégala al [capítulo 4](04-mapa-de-pantallas.md) y escribe su tutorial.

### Agregar una función del servidor

1. Escríbela en `functions/src/`, con las comprobaciones en el orden de arriba.
2. Expórtala en `functions/src/index.ts`.
3. Llámala desde un servicio de `src/services/` o del módulo, nunca desde la pantalla.
4. Agrega una prueba con el emulador: permitido, denegado y otra congregación.
5. Actualiza el [capítulo 6](06-funciones-del-servidor.md).
6. En el pull request, indica que Functions va **antes** que la app.

### Agregar un mensaje de error

1. Agrega una entrada a `src/utils/errors/error-catalog.ts` con causa y solución, en español y en inglés.
2. Usa un código nuevo al final de su área. No reutilices ni renumeres.
3. Ejecuta `npm run docs:errors`.

### Agregar un aviso

1. Elige un tema de `functions/src/shared/notification-preferences.ts`. Crea uno solo si ninguno sirve; el nuevo también va en la app y en `rules_src/08-users-validation.rules`.
2. Crea el documento en `notifications`. El push sale solo.
3. Pon en `data.url` la pantalla que debe abrir.
4. Usa un identificador estable, para que un reintento no avise dos veces.
5. Si es programado, revisa la zona horaria: `America/Mexico_City`.

### Agregar un permiso

Está en [Roles y permisos](05-roles-y-permisos.md#dónde-está-cada-comprobación). Se cambia en tres lugares a la vez.

## Un cambio completo como modelo

La lista de temas de discursos (pull request 108) es pequeña y toca todas las capas. Léela en este orden:

| Archivo | Qué enseña |
| --- | --- |
| `functions/src/shared/talk-topics.ts` | Reglas puras que comparten la app y el servidor |
| `functions/src/talk-topics.ts` | Función con permisos, validación y transacción |
| `rules_src/22-congregations-tasks-schedules.rules` | Leer sí, escribir solo desde el servidor |
| `src/modules/assignments/services/talk-topics.service.ts` | Servicio delgado |
| `src/modules/assignments/hooks/useTalkTopics.ts` | Estado de la pantalla |
| `src/modules/assignments/screens/TalkTopicsScreen.tsx` | Interfaz |
| `firestore-rules/talk-topics.rules.test.ts` | Casos permitidos y denegados |
| `e2e/talk-topics.spec.ts` | El recorrido completo en el navegador |

## Errores fáciles de cometer

| Error | Consecuencia | Cómo evitarlo |
| --- | --- | --- |
| Editar `firestore.rules` a mano | Se pierde al generar y falla la revisión | Edita `rules_src/` |
| Cambiar un permiso solo en la app | El botón aparece y la acción falla, o al revés | Cambia app, servidor y reglas juntos |
| Convertir una fecha con `toISOString()` | Se corre un día por la zona horaria | Usa las utilidades de fecha existentes |
| Escribir un texto en la pantalla | Falla la prueba de traducciones | Usa una clave de `src/i18n/` |
| Consultar sin filtrar por congregación | Las reglas niegan toda la consulta | Filtra por `congregationId` o usa su subcolección |
| Escuchar en tiempo real sin necesidad | Sube el costo por lecturas | Lee una vez y refresca al volver |
| Publicar reglas nuevas antes que la app | La app instalada deja de funcionar | Sigue el [orden de publicación](09-instalacion-y-despliegue.md#publicar) |

Siguiente: [12. Diagnóstico de fallas](12-diagnostico.md)
