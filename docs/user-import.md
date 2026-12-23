# Carga masiva de usuarios

Solo web y solo para administradores. En Usuarios, **Carga masiva** ofrece:

- **Descargar plantilla**: Excel con los usuarios actuales de la congregación y filas vacías para los nuevos.
- **Cargar/Actualizar**: lee el archivo, muestra qué cambia y aplica los cambios al confirmarlos.

## Reglas

- La columna ID es el `uid` del usuario y es la única bloqueada. Una fila sin ID es un usuario nuevo; el servidor crea su ID.
- Estado: Activo, Inactivo o Eliminar. Quitar una fila del archivo no elimina a nadie.
- La contraseña inicial solo se acepta en usuarios nuevos.
- Si una fila tiene errores no se aplica ninguna. Un nombre, correo o ID repetido es un error.
- Hay tres máximos por mes: listas de acomodadores (`participation.monthlyLimit`), salidas a discursar (`monthlyLimits.outgoingTalks`) y partes de la reunión (`monthlyLimits.meetingParts`). Vacíos, los dos últimos valen Siempre.
- Eliminar exige una confirmación aparte, que el servidor vuelve a comprobar.
- Los permisos detallados de un supervisor y el grupo de limpieza se administran en el perfil.

## Cómo se detectan los cambios

La hoja oculta `_omp` guarda la congregación y los datos de cada usuario al descargar. El servidor compara ese original, el archivo y los datos actuales: solo cuenta lo que se editó en el Excel, y avisa si otra persona cambió el mismo dato después de la descarga.

## Servidor

| Función | Uso |
| --- | --- |
| `getUserImportTemplateByAdmin` | Datos de la plantilla |
| `previewUserImportByAdmin` | Compara sin escribir |
| `applyUserImportByAdmin` | Aplica bloques de 20 (máximo 1000 filas) |

Cada fila pasa por la misma lógica que crear, editar o eliminar desde el perfil. `congregations/{id}/private/userImport` impide dos cargas simultáneas y `congregations/{id}/changeLogs` registra el resultado (`users_imported`).

Orden de despliegue: Functions y después la web. No requiere reglas ni índices nuevos.

El archivo contiene datos personales y contraseñas iniciales: hay que borrarlo después de cargarlo.
