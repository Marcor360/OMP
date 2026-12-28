# Documentación técnica de OMP Suite

Explica cómo está construido OMP Suite: sus piezas, su base de datos, sus pantallas, sus permisos y sus procesos. Describe la versión `1.56.0`.

| Capítulo | Responde a |
| --- | --- |
| [1. Visión general](01-vision-general.md) | ¿Qué es OMP y de qué piezas se compone? |
| [2. Arquitectura](02-arquitectura.md) | ¿Cómo está organizado el código y cómo arranca la app? |
| [3. Base de datos](03-base-de-datos.md) | ¿Qué se guarda, dónde, con qué campos y por cuánto tiempo? |
| [4. Mapa de pantallas](04-mapa-de-pantallas.md) | ¿Qué pantallas existen y cómo se llega a ellas? |
| [5. Roles y permisos](05-roles-y-permisos.md) | ¿Quién puede hacer qué? |
| [6. Funciones del servidor](06-funciones-del-servidor.md) | ¿Qué hace el servidor y cuándo? |
| [7. Flujos principales](07-flujos.md) | ¿Qué ocurre, paso a paso, en cada proceso importante? |
| [8. Seguridad](08-seguridad.md) | ¿Cómo se protegen los datos? |
| [9. Instalación, pruebas y despliegue](09-instalacion-y-despliegue.md) | ¿Cómo se ejecuta, se prueba y se publica? |
| [10. Panel administrativo](10-panel-administrativo.md) | ¿Cómo funciona el panel del propietario? |
| [11. Cómo hacer cambios](11-como-hacer-cambios.md) | ¿Qué archivos toco para agregar algo? |
| [12. Diagnóstico de fallas](12-diagnostico.md) | Algo falla: ¿dónde miro? |
| [13. Ejemplos y vocabulario](13-ejemplos-y-vocabulario.md) | ¿Cómo se ve un documento y cómo se llama cada cosa en el código? |

## Por dónde empezar

| Quieres | Lee |
| --- | --- |
| Entender OMP sin programar | 1, los dibujos del 7 y el [resumen para usuarios](<../Tutoriales/Primeros pasos/como-funciona.md>) |
| Empezar a programar | 1, 2, 9 y 11 |
| Saber dónde se guarda algo | 3 y 13 |
| Revisar quién puede hacer algo | 5 y 8 |
| Resolver una falla | 12 |

Cada capítulo empieza con un resumen, **En pocas palabras**.

Las guías que profundizan en un solo tema siguen en [`docs/`](../../docs) y se enlazan desde cada capítulo.

## Cómo mantenerla al día

La fuente de verdad es el código. Cuando un cambio toque una de estas piezas, actualiza su capítulo en el mismo pull request:

| Si cambias | Actualiza |
| --- | --- |
| Una colección, un campo, una regla o un plazo de borrado | Capítulo 3 |
| Una ruta en `app/` | Capítulo 4 |
| Un permiso o un cargo | Capítulo 5 |
| Una función exportada en `functions/src/index.ts` | Capítulo 6 |
| Un paso que ve el usuario | El tutorial correspondiente en [`Tutoriales/`](../Tutoriales) |
