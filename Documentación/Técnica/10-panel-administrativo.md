# 10. Panel administrativo

> **En pocas palabras:** Es otra aplicación, solo para el propietario de OMP. Usa la misma base de datos, así que un cambio de esquema en la app puede romperla.

Vive en otro repositorio, `repo-admin-omp`, dentro de `admin-web/`. Lo usa solo el propietario de OMP para administrar todas las congregaciones.

```mermaid
flowchart LR
  N["Navegador<br/>React y Vite"] -->|cuenta de Google| A[Firebase Authentication]
  N -->|/api con la sesión| E["Express<br/>Cloud Run"]
  E --> O{"requireOwner"}
  O -->|autorizado| DB[(Firestore)]
  O -->|autorizado| AU[Authentication]
  O -->|autorizado| S[Stripe]
  APP[App OMP] -->|única ruta pública| AC["/api/congregations/id/access-check"]
```

## Acceso

Se exigen todas las condiciones en cada petición:

1. Iniciar sesión con Google.
2. Correo verificado.
3. Correo incluido en `OWNER_EMAILS`.
4. Marca `superAdmin` en la cuenta.

Si `OWNER_EMAILS` está vacío, el servidor rechaza todo.

## Pantallas

| Pantalla | Para qué sirve |
| --- | --- |
| Inicio | Resumen general y uso |
| Congregaciones | Lista, alta y búsqueda |
| Detalle de congregación | Datos, usuarios, plan, pagos, actividad, exportación y estado |
| Usuarios | Personas de todas las congregaciones |
| Pagos | Estado del cobro y exenciones |
| Anuncios | Avisos que aparecen en la app |
| Actividad | Bitácora de lo hecho en el panel |

## API

| Grupo | Uso |
| --- | --- |
| `/api/me` | Sesión actual |
| `/api/dashboard`, `/api/metrics` | Indicadores y uso |
| `/api/congregations` | Congregaciones, estado, plan, liderazgo, exportación y borrado |
| `/api/congregations/{id}/users`, `/api/users` | Usuarios |
| `/api/announcements` | Anuncios |
| `/api/activity` | Bitácora |
| `/api/system/maintenance` | Mantenimiento general |

## Estados de una congregación

```mermaid
stateDiagram-v2
  [*] --> active
  active --> paused
  active --> blocked
  active --> archived
  paused --> active
  paused --> blocked
  paused --> archived
  blocked --> active
  blocked --> paused
  blocked --> archived
  archived --> active
```

`isActive` y `lifecycleStatus` se escriben siempre juntos. La app bloquea la entrada en cualquier estado distinto de `active`.

## Lo que comparte con la app

El panel escribe en las mismas colecciones con privilegios de servidor: **las reglas de Firestore no lo limitan**. Por eso repite las validaciones de límite de usuarios, exención y estado.

Un cambio en `users`, `congregations`, `billing`, `systemAnnouncements` o `system/maintenance` debe revisarse en los dos repositorios.

Borrar una congregación elimina sus cuentas y todos sus datos. Antes ofrece un recuento de lo que se perderá y deja una constancia en `deletedCongregations`, que no es una copia de seguridad.

## Publicación

Cada fusión en `main` que cambie `admin-web/` valida y publica el panel en Cloud Run. Las instrucciones y variables están en el `README.md` de `admin-web/`.

Siguiente: [11. Cómo hacer cambios](11-como-hacer-cambios.md)
