# 5. Roles y permisos

> **En pocas palabras:** El acceso es la suma de tres cosas: el rol, los cargos y los permisos marcados a mano. Los nombramientos, como anciano, no suman permisos.

Cuatro conceptos distintos deciden lo que una persona ve y hace. No se deben mezclar.

| Concepto | Ejemplo | Para qué sirve |
| --- | --- | --- |
| **Rol** | Administrador, supervisor, usuario | Nivel técnico de acceso |
| **Cargo** | Encargado de limpieza, auxiliar de tesorería | Da permisos en un área |
| **Permiso** | Reuniones: editar | Autoriza una acción concreta |
| **Nombramiento** | Anciano, siervo ministerial, precursor | Dato de la persona. No da acceso técnico. |

Un administrador no es necesariamente anciano. Un supervisor no es necesariamente siervo ministerial.

## Cómo se decide un acceso

```mermaid
flowchart TB
  A([Acción]) --> B{"¿Cuenta activa y de<br/>esa congregación?"}
  B -- no --> X([Denegado])
  B -- sí --> C{"¿Congregación o<br/>sistema bloqueados?"}
  C -- sí --> X
  C -- no --> D{"¿Es un cambio administrativo<br/>con pago restringido?"}
  D -- sí --> X
  D -- no --> E{"¿Administrador?"}
  E -- sí --> OK([Permitido])
  E -- no --> F{"¿Coordinador o secretario?"}
  F -- sí --> OK
  F -- no --> G{"¿Permiso manual o<br/>derivado del cargo?"}
  G -- sí --> OK
  G -- no --> X
```

Excepción importante: **los pagos** no se abren por ser administrador. Requieren un cargo o un permiso explícito.

## Roles

| Rol | Alcance |
| --- | --- |
| `admin` | Todas las áreas, salvo realizar pagos |
| `supervisor` | Lo que se marque en sus permisos |
| `user` | Ver reuniones y avisos, enviar su informe y consultar lo suyo |

## Permisos

Áreas: `usuarios`, `reuniones`, `limpieza`, `departments`, `predicacion`, `tesoreria`, `pagos`, `configuracion`, `avisos`, `asignaciones`, `acomodadores_microfonos`, `organigrama`.

Acciones: `view`, `create`, `edit`, `delete`, `manage`, `approve`, `export`.

`predicacion` tiene además `territories`, con `view`, `create`, `edit`, `delete`, `assign` y `manage`.

El permiso efectivo es la suma de los marcados a mano (`permissions`) y los que da el cargo (`derivedPermissions`).

## Qué da cada cargo

| Cargo | Permisos |
| --- | --- |
| Coordinador, secretario | Acceso a todas las áreas. Al dar el cargo, la cuenta queda como administrador. |
| Encargado de limpieza | Limpieza completa |
| Auxiliar de limpieza | Limpieza: ver y editar |
| Encargado de tesorería | Tesorería y pagos completos |
| Auxiliar de tesorería | Tesorería: ver, crear y editar. Pagos: ver. |
| Encargado de predicación | Predicación: ver, aprobar, exportar y administrar. Territorios completos. |
| Auxiliar de predicación | Predicación: ver y exportar. Los permisos de territorios se marcan a mano. |
| Encargado de reuniones | Reuniones completas, con las partes de cada programa. Las asignaciones individuales no. |
| Auxiliar de reuniones | Reuniones: ver y editar |
| Encargado de discursos o de asignaciones | Asignaciones completas. El de discursos administra también las salidas, los temas y el discurso de cada reunión. |
| Auxiliar de discursos o de asignaciones | Asignaciones: ver y editar |
| Encargado de acomodadores o de hospitalidad | Listas y asignaciones: ver, crear, editar, administrar. Reuniones: ver y editar. |
| Auxiliar de acomodadores o de hospitalidad | Lo mismo, pero solo ver y editar. No publica. |
| Literatura, mantenimiento, audio y video | Ninguno: no tienen módulo propio |
| Usuarios, configuración | Ninguno, a propósito. Quien administra usuarios puede cambiar permisos, así que solo se concede a mano. |

Los eventos no dependen de un cargo: los administra el administrador o quien tenga `avisos` con crear y editar, o administrar.

El panel de informes exige dos cosas: ser encargado de predicación y estar marcado como anciano.

Imprimir usa los mismos permisos: cada quien imprime las listas del área que administra. El organigrama también lo imprime cualquier administrador. La lista de quién imprime qué está en `src/modules/printing/utils/print-lists.ts`.

El permiso de asignar territorios abre la asignación mensual. Un capitán no la recibe por ser capitán.

## Cuándo se recalculan

```mermaid
sequenceDiagram
  participant A as Administrador
  participant F as updateUserByAdmin
  participant D as users/{uid}
  participant T as reconcileDerivedPermissionsOnUserWrite
  A->>F: Cambia el cargo
  F->>D: Guarda serviceAssignments
  D-->>T: El documento cambió
  T->>D: Escribe derivedPermissions si son distintos
```

Cada día a las 03:17, `reconcileDerivedPermissionsScheduled` revisa que ninguna cuenta haya quedado desfasada.

## Dónde está cada comprobación

El mismo criterio existe en tres lugares. Un cambio debe hacerse en los tres, dentro del mismo pull request.

| Lugar | Archivo | Función |
| --- | --- | --- |
| App | `src/utils/permissions/permissions.ts` | Muestra u oculta opciones |
| Servidor | `functions/src/shared/derived-permissions.ts`, `permissions.ts` | Autoriza funciones |
| Reglas | `rules_src/03` a `06` | Autoriza lecturas y escrituras directas |

Para agregar un permiso:

1. Decide el área y la acción. Reutiliza las existentes si puedes.
2. Actualiza los tres lugares.
3. Agrega pruebas de la app, del servidor y de las reglas, tanto del caso permitido como del denegado.
4. Actualiza esta página y [permissions-matrix.md](../../docs/permissions-matrix.md).

Más detalle: [permissions-model.md](../../docs/permissions-model.md).

Siguiente: [6. Funciones del servidor](06-funciones-del-servidor.md)
