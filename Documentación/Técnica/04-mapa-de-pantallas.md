# 4. Mapa de pantallas

> **En pocas palabras:** Sirve para ir de lo que ves en la app al archivo que lo dibuja, y para saber quién puede abrirlo.

Cada archivo de `app/` es una ruta. En pantallas de menos de 768 píxeles el menú es lateral. En las más anchas es una barra inferior.

## Mapa general

```mermaid
flowchart LR
  L["/login"] --> INI["Inicio"]
  INI --> REU[Reuniones]
  INI --> ASI[Asignaciones]
  INI --> PRE[Predicación]
  INI --> ORG[Organigrama]
  INI --> USU["Usuarios<br/>(con permiso)"]
  INI --> LIM[Limpieza]
  INI --> PER[Perfil]
  INI --> CON[Configuración]
  INI --> EVE[Eventos]
  INI --> NOT[Notificaciones]

  REU --> R1[Detalle]
  REU --> R2[Gestión] --> R3[Crear o editar]
  ASI --> A1[Detalle, crear, editar]
  ASI --> A2[Acomodadores y micrófonos]
  ASI --> A3[Lista publicada]
  ASI --> A4[Salidas a discursar]
  A4 --> A7[Discursos en las reuniones]
  A4 --> A8[Temas de discursos]
  ASI --> A5[Fechas no disponibles]
  ASI --> A6[Revisión]
  PRE --> P1[Panel del encargado]
  PRE --> P2[Mis territorios] --> P3[Administrar territorios]
  PRE --> P4["Contador de horas<br/>(solo precursores)"]
  USU --> U1[Detalle] --> U2[Editar]
  USU --> U3[Crear]
  USU --> U4["Carga masiva<br/>(solo web)"]
  LIM --> L1[Grupo: detalle, crear, editar]
  LIM --> L2[Programa]
  EVE --> E1[Detalle, crear, editar]
  EVE --> E2[Grupos de servicio]
  INI --> IMP["Imprimir listas<br/>(desde cada área)"]
  CON --> C1[Tema, idioma, acerca de]
  CON --> C2[Pagos]
  CON --> C3[Aprender a usar OMP]
```

## Acceso

| Ruta | Pantalla |
| --- | --- |
| `/language-setup` | Elegir idioma la primera vez |
| `/login` | Iniciar sesión |
| `/unauthorized` | Sin permiso para esa pantalla |
| `+not-found` | La ruta no existe |

## Menú principal

| Ruta | Pantalla | Quién la ve |
| --- | --- | --- |
| `/` | Inicio: resumen, próximas reuniones, eventos y accesos según el permiso | Todos |
| `/meetings` | Reuniones publicadas | Todos |
| `/assignments` | Mis asignaciones y accesos a listas | Todos |
| `/preaching` | Informe mensual | Todos |
| `/org-chart` | Organigrama | Todos |
| `/users` | Personas de la congregación | Quien puede ver usuarios |
| `/cleaning` | Grupos y programa de limpieza | Todos |
| `/profile` | Mis datos | Todos |
| `/settings` | Preferencias y administración | Todos |

## Reuniones

| Ruta | Pantalla | Quién puede usarla |
| --- | --- | --- |
| `/meetings/{id}` | Programa de una reunión | Todos, si está publicada |
| `/meetings/manage` | Gestión | Quien administra reuniones |
| `/meetings/create`, `/meetings/edit/{id}` | Formulario por pasos | Quien administra reuniones |
| `/meetings/midweek/…` | Rutas anteriores que redirigen al formulario | |

## Asignaciones

| Ruta | Pantalla | Quién puede usarla |
| --- | --- | --- |
| `/assignments/{id}` | Detalle | Todos |
| `/assignments/create`, `/assignments/edit/{id}` | Asignación individual | Quien administra asignaciones |
| `/assignments/hospitality-microphones` | Planificador de acomodadores, micrófonos, presidente, lectores y audio | Encargado y auxiliar. El auxiliar solo guarda borradores. |
| `/assignments/readers` | Lista publicada | Todos |
| `/assignments/outgoing-talks` | Salidas a discursar | Encargado de discursos y administrador |
| `/assignments/meeting-talks` | Tema y discursante de las reuniones de fin de semana | Encargado de discursos y administrador |
| `/assignments/talk-topics` | Temas de discursos | Encargado de discursos y administrador |
| `/assignments/unavailability` | Fechas no disponibles | Cada quien, las suyas. Quien planifica, las de todos. |
| `/assignments/review` | Revisión de pendientes y conflictos | Quien administra asignaciones |

## Predicación y territorios

| Ruta | Pantalla | Quién puede usarla |
| --- | --- | --- |
| `/preaching/manager` | Panel de informes | Encargado de predicación que es anciano |
| `/preaching/territories` | Territorios de mi grupo y de la congregación | Todos |
| `/preaching/territories/manage` | Territorios, grupos y asignación mensual | Quien tiene permiso de territorios |
| `/field-service` | Contador de horas | Precursores. Se guarda solo en ese dispositivo. |

`/territories` y `/territories/manage` son rutas anteriores que redirigen a estas.

## Usuarios

| Ruta | Pantalla | Quién puede usarla |
| --- | --- | --- |
| `/users/{id}` | Detalle | Quien puede ver usuarios |
| `/users/create`, `/users/edit/{id}` | Alta y edición | Quien puede crear o editar usuarios |
| `/users/import` | Carga masiva con Excel | Administrador, solo en web |

## Limpieza y eventos

| Ruta | Pantalla | Quién puede usarla |
| --- | --- | --- |
| `/cleaning/{id}` | Detalle del grupo | Todos |
| `/cleaning/create`, `/cleaning/edit/{id}` | Alta y edición del grupo | Encargado de limpieza |
| `/cleaning/schedule` | Programa por turno | Encargado de limpieza |
| `/events/{id}` | Detalle del evento | Todos |
| `/events/create`, `/events/edit/{id}` | Alta y edición | Quien administra eventos |
| `/events/service-groups` | Grupos de servicio | Administrador |

## Impresión

| Ruta | Pantalla | Quién puede usarla |
| --- | --- | --- |
| `/print` | Imprimir listas. `?list=` abre una directamente. | Quien administra alguna de las cinco listas |

## Configuración

| Ruta | Pantalla |
| --- | --- |
| `/settings/theme`, `/settings/language`, `/settings/about` | Tema, idioma y acerca de |
| `/notifications` | Avisos recibidos |
| `/learning` | Recorridos de aprendizaje |
| `/organization-chart` | Organigrama en pantalla completa |
| `/billing`, `/billing/success`, `/billing/cancel` | Pagos y regreso desde Stripe |

Una dirección guardada, un aviso o un enlace antiguo pasan por `src/utils/navigation/redirect.ts`, que solo permite destinos internos.

Siguiente: [5. Roles y permisos](05-roles-y-permisos.md)
