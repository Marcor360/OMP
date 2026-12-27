<!-- Archivo generado por scripts/generate-error-docs.mjs. No lo edites a mano. -->

# Errores de OMP: causas y soluciones

Cada error muestra qué pasó, qué hacer y un código, por ejemplo:

> Otra persona cambió esta reunión mientras la editabas. Vuelve a abrirla para ver la versión actual y aplica tus cambios. (Código REU-002)

Busca aquí el código que reporte el usuario. El texto sale en español o en inglés según el idioma elegido en la app; los demás idiomas usan inglés. Los valores entre llaves, como `{name}`, se sustituyen por el dato real.

## Cómo identificar un error reportado

1. Pide el código, la hora aproximada y qué estaba haciendo la persona.
2. Busca el código en este documento y aplica la solución.
3. Si es `SIS-004`, revisa los registros de Cloud Functions a esa hora.
4. Si es `SIS-001`, reproduce los pasos en desarrollo y revisa la consola.

## Cómo agregar un error nuevo

1. Agrega el mensaje a una entrada existente de `src/utils/errors/error-catalog.ts`, o crea un código nuevo al final de su área. No reutilices ni renumeres códigos.
2. Ejecuta `npm run docs:errors`.
3. Las pruebas fallan si un mensaje de la app o de Cloud Functions no está en el catálogo, o si este documento no está al día.

## Inicio de sesión (AUT)

| Código | Qué pasó | Por qué se puede deber | Solución |
| --- | --- | --- | --- |
| `AUT-001` | Correo o contraseña incorrectos. | El correo no existe, la contraseña no coincide o la cuenta está desactivada en Firebase Auth. Se muestra el mismo mensaje en los tres casos para no revelar qué cuentas existen. | Verifica los datos. Si no recuerdas tu contraseña, pide en persona a un administrador que la cambie. |
| `AUT-002` | Hubo demasiados intentos de inicio de sesión. | Firebase Auth bloquea temporalmente el dispositivo o la cuenta tras varios intentos fallidos. | Espera unos minutos e inténtalo de nuevo. |
| `AUT-003` | No se pudo conectar para iniciar sesión. | El dispositivo no tiene internet, o una red, VPN o firewall bloquea los servicios de Google. | Revisa tu conexión a internet e inténtalo de nuevo. |
| `AUT-004` | Tu sesión ya no es válida. | Un administrador cambió la contraseña o desactivó la cuenta, y Firebase revocó la sesión. | Cierra sesión y vuelve a entrar. |
| `AUT-005` | No se pudo iniciar sesión. | Firebase Auth devolvió un error sin entrada propia en el catálogo. | Inténtalo de nuevo. Si continúa, comparte este código con un administrador. |
| `AUT-006` | No se pudo comprobar tu huella o rostro. | El equipo respondió con datos que no corresponden a la solicitud, o pasaron más de 5 minutos desde que se pidió la huella. | Inténtalo de nuevo o entra con tu contraseña. |
| `AUT-007` | La huella ya no está activa en este equipo. | Se quitó desde Configuración, o un administrador cambió la contraseña del usuario, lo que borra todas sus huellas. | Entra con tu contraseña y actívala de nuevo en Configuración. |
| `AUT-008` | Hay que confirmar tu contraseña para activar la huella. | Pasaron más de 5 minutos desde que se confirmó la contraseña. Evita que alguien active su huella en una sesión que quedó abierta. | Escríbela de nuevo e inténtalo otra vez. |
| `AUT-009` | Llegaste al máximo de 10 equipos con huella. | Cada usuario puede activar la huella en 10 equipos como máximo. | Quita uno que ya no uses e inténtalo de nuevo. |

## Sesión y cuenta (SES)

| Código | Qué pasó | Por qué se puede deber | Solución |
| --- | --- | --- | --- |
| `SES-001` | Tu sesión expiró o no has iniciado sesión. | La petición llegó sin credenciales válidas: sesión vencida o revocada. También ocurre si App Check rechaza el dispositivo. | Vuelve a iniciar sesión. |
| `SES-002` | Tu cuenta no tiene un perfil en OMP. | La cuenta existe en Firebase Auth, pero falta el documento /users/{uid}: se eliminó o el alta quedó incompleta. | Pide a un administrador que revise tu usuario. |
| `SES-003` | Tu cuenta está inactiva. | El campo isActive del perfil es false porque un administrador desactivó la cuenta. | Pide a un administrador que la active. |
| `SES-004` | Tu cuenta no tiene una congregación asignada. | El perfil no tiene congregationId, o todavía no terminaba de cargar cuando se hizo la acción. | Pide a un administrador que revise tu usuario. |
| `SES-005` | Tu perfil está inactivo o tiene datos incompletos. | Falta el rol o la congregación en el perfil, el rol no es admin, supervisor o user, o la cuenta está inactiva. | Pide a un administrador que revise tu estado, rol y congregación. |
| `SES-006` | La cuenta activa cambió mientras se guardaba. | Se cerró sesión o entró otro usuario en el mismo dispositivo antes de que terminara la operación. | Verifica con qué usuario entraste y repite la acción. |
| `SES-007` | La congregación {name} está desactivada. Motivo: {reason}. | La congregación fue bloqueada desde la administración general, por ejemplo por mantenimiento o por pago. | Contacta al administrador de tu congregación. |
| `SES-008` | El acceso de tu congregación está en pausa. | La administración general pausó, bloqueó o archivó la congregación, o hay un mantenimiento activo. Cloud Functions aplica el mismo bloqueo que las reglas de Firestore. | Contacta al administrador de tu congregación e inténtalo más tarde. |

## Permisos (PER)

| Código | Qué pasó | Por qué se puede deber | Solución |
| --- | --- | --- | --- |
| `PER-001` | No tienes permiso para realizar esta operación. | Las reglas de Firestore o Cloud Functions rechazaron la acción: falta el permiso, la cuenta está inactiva o la congregación tiene acceso restringido por pago. | Si la necesitas, pide a un administrador que revise tus permisos. |
| `PER-002` | Ese registro pertenece a otra congregación. | El congregationId del registro no coincide con el de tu perfil. Es el aislamiento entre congregaciones; suele deberse a un enlace antiguo o a un cambio de congregación. | Solo puedes trabajar con datos de tu congregación. Actualiza la pantalla e inténtalo de nuevo. |
| `PER-003` | No tienes permiso para ver o administrar usuarios. | El perfil no tiene la acción necesaria en el área Usuarios. | Pide a un administrador el permiso del área Usuarios. |
| `PER-004` | Tus permisos no permiten cambiar rol, permisos, privilegios ni funciones. | Solo un administrador puede cambiar estos campos. Así se evita que alguien amplíe sus propios permisos. | Guarda solo los datos básicos o pide el cambio a un administrador. |
| `PER-005` | Solo un administrador puede modificar a otro administrador. | Un supervisor con permiso de Usuarios intentó cambiar, desactivar o eliminar una cuenta con rol admin. | Pide el cambio a un administrador. |
| `PER-006` | No tienes permiso para administrar o publicar reuniones. | El perfil no es administrador ni tiene asignada el área Reuniones con la acción necesaria. | Pide a un administrador el permiso del área Reuniones. |
| `PER-007` | Esta reunión todavía no está publicada. | Los borradores solo los ve quien administra reuniones. | Espera a que el encargado la publique. |
| `PER-008` | No tienes permiso para administrar asignaciones. | El perfil no puede administrar las asignaciones de esa reunión. | Pide a un administrador que revise tus permisos. |
| `PER-009` | No tienes permiso para esta acción de limpieza. | Falta la acción correspondiente en el área Limpieza, o alguien que no es administrador intentó eliminar un grupo. | Pide a un administrador el permiso del área Limpieza. Solo un administrador puede eliminar grupos. |
| `PER-010` | No tienes permiso para editar o publicar acomodadores y micrófonos. | Falta el permiso de editar o de publicar en el área de acomodadores y micrófonos. Son permisos separados. | Pide a un administrador que revise tus permisos. |
| `PER-011` | No tienes permiso para modificar eventos o grupos de servicio. | La cuenta no puede administrar eventos, o no es un administrador activo de la congregación. | Pide el cambio a un administrador. |
| `PER-012` | No tienes permiso para administrar discursos. | El perfil no tiene permiso para editar salidas a discursar ni temas de discursos. | Pide a un administrador que revise tus permisos. |
| `PER-013` | No tienes permiso para ver la planificación o actualizar el resumen. | Los indicadores de planificación y el resumen general están reservados a responsables autorizados. | Pide a un administrador que revise tus permisos. |
| `PER-014` | Solo el coordinador o el secretario pueden modificar el organigrama. | El usuario no tiene el cargo de Coordinador ni de Secretario. | Pide el cambio a uno de ellos. |
| `PER-015` | No tienes permiso para esta acción de pagos. | Los pagos requieren el permiso o el cargo autorizado (coordinador o tesorería). Las exenciones son solo del administrador raíz. | Pide a un administrador que revise tu permiso de Pagos. |
| `PER-016` | No tienes acceso al organigrama. | El perfil no tiene permiso para ver el organigrama. | Pide a un administrador que revise tus permisos. |

## Usuarios (USR)

| Código | Qué pasó | Por qué se puede deber | Solución |
| --- | --- | --- | --- |
| `USR-001` | No se encontró a la persona seleccionada. | El usuario se eliminó o la lista en pantalla estaba desactualizada. | Actualiza la lista y vuelve a seleccionarla. |
| `USR-002` | Faltan datos para crear el usuario: {fields}. | El formulario se envió sin uno de los campos obligatorios. | Completa esos campos y guarda de nuevo. |
| `USR-003` | La contraseña no es válida. | Firebase Auth exige un mínimo de 6 caracteres. | Escribe una de al menos 6 caracteres. |
| `USR-004` | No se pudo generar un correo disponible para este nombre. | Ya existen demasiadas cuentas con el mismo nombre y apellido en ese dominio. | Agrega el segundo nombre o el segundo apellido y guarda de nuevo. |
| `USR-005` | La congregación tiene {total} usuarios activos y su plan permite {limit}. | Los planes permiten 100, 170 o 270 usuarios activos. Crear o reactivar a alguien superaría el límite. | Desactiva usuarios que ya no participan o cambia a un plan mayor. |
| `USR-006` | No puedes cambiar tu propia contraseña. | Regla del producto: las contraseñas las cambia un administrador en persona. | Pide en persona a otro administrador que la cambie. |
| `USR-007` | No puedes desactivar ni eliminar tu propio usuario. | Protección para que una congregación no se quede sin acceso por accidente. | Pide a otro administrador que lo haga. |
| `USR-008` | Este usuario fue creado por el sistema principal y no se puede eliminar. | Es la cuenta inicial de la congregación y está protegida. | Si ya no debe entrar, desactívalo. |
| `USR-009` | Este usuario tiene asignaciones o cargos activos. | Eliminarlo dejaría reuniones, grupos o listas apuntando a alguien que no existe. | Reasígnalos a otra persona y vuelve a eliminarlo. |
| `USR-010` | Ese cargo o función ya lo tiene otra persona activa. | Coordinador, Secretario y algunos cargos admiten una sola persona activa por congregación. | Quítaselo primero a esa persona y vuelve a guardar. |
| `USR-011` | Una persona no puede ser Coordinador y Secretario a la vez. | Se seleccionaron ambos cargos para el mismo usuario. | Deja solo uno de los dos cargos. |
| `USR-012` | Coordinador y Secretario requieren el rol Administrador. | Se asignó uno de esos cargos a un usuario con rol Supervisor o Usuario. | Cambia el rol del usuario o elige otro cargo. |
| `USR-013` | El cargo y el departamento no son compatibles. | El cargo se guardó sin departamento, con uno desconocido o con uno que no le corresponde. | Elige un departamento para Encargado, Auxiliar o Apoyo. Coordinador y Secretario no llevan departamento. |
| `USR-014` | Los privilegios seleccionados no pueden combinarse. | Se marcaron dos privilegios que se excluyen entre sí. | Elige solo Anciano o Siervo Ministerial, y solo Precursor Regular o Auxiliar. |
| `USR-015` | Las funciones congregacionales no son válidas. | Hay más de 20 funciones, una repetida o una que el sistema no reconoce. | Deja como máximo 20 y sin repetir. |
| `USR-016` | Los permisos seleccionados no son válidos. | La versión de la app envió un área o acción que el servidor no reconoce, normalmente por estar desactualizada. | Actualiza la app, vuelve a abrir el usuario y selecciona los permisos otra vez. |
| `USR-017` | Un dato del usuario no es válido. | El formulario envió un valor fuera de las opciones permitidas, normalmente desde una versión antigua de la app. | Revisa rol, género, privilegios y participación, y guarda de nuevo. |
| `USR-018` | No se pudo confirmar que el usuario se creó. | El servidor respondió, pero el perfil no se pudo leer después: hubo un corte de red o el alta quedó incompleta. | Búscalo en la lista antes de volver a crearlo, para no duplicarlo. |
| `USR-019` | No se pudo confirmar que los cambios del usuario se guardaron. | El perfil leído después de guardar no coincide con lo enviado, por red inestable o porque otra persona lo editó a la vez. | Vuelve a abrir el usuario, revisa sus datos y guarda de nuevo si falta algo. |
| `USR-020` | La persona seleccionada no pertenece a esta congregación. | El usuario cambió de congregación o la lista en pantalla estaba desactualizada. | Actualiza la lista y elige a otra persona. |
| `USR-021` | {name} tiene la cuenta inactiva. | Se intentó asignar a una persona desactivada. | Actívala o elige a otra persona. |
| `USR-022` | Esta cuenta está protegida y no se puede modificar. | Es una cuenta del sistema principal o de la administración general; un administrador de congregación no puede cambiarla. | Contacta a la administración general de OMP. |
| `USR-023` | La carga masiva de usuarios es solo para administradores. | La plantilla cambia roles, cargos y contraseñas iniciales; esos datos no se delegan a supervisores. | Pide a un administrador que la haga. |
| `USR-024` | La plantilla de usuarios contiene datos que OMP no reconoce. | Una celda supera 200 caracteres, el archivo tiene más de 1000 filas o la versión de la app no coincide con la de Functions. | Descarga una plantilla nueva, copia tus cambios y vuelve a cargarla. |
| `USR-025` | Otra carga de usuarios está en curso en esta congregación. | Solo se permite una carga a la vez para no crear usuarios duplicados. Si una se interrumpe, el bloqueo vence en 6 minutos. | Espera unos minutos y vuelve a intentarlo. |

## Reuniones (REU)

| Código | Qué pasó | Por qué se puede deber | Solución |
| --- | --- | --- | --- |
| `REU-001` | No se encontró la reunión. | La reunión se eliminó o el enlace es antiguo. | Actualiza la lista de reuniones. |
| `REU-002` | Otra persona cambió esta reunión mientras la editabas. | Dos personas editaron la misma reunión. Se detiene el guardado para no borrar el trabajo de la otra. | Vuelve a abrirla para ver la versión actual y aplica tus cambios. |
| `REU-003` | La fecha de la reunión ya pasó. | La fecha elegida es anterior a hoy, o el reloj del dispositivo está mal configurado. | Elige una fecha de hoy en adelante. |
| `REU-004` | La fecha está a más de 2 meses. | El sistema limita la programación anticipada a 2 meses. | Elige una fecha dentro de los próximos 2 meses. |
| `REU-005` | Ya existe una reunión del mismo tipo en esa fecha. | Solo puede haber una reunión de entre semana y una de fin de semana por semana. | Edita la reunión existente o elige otra semana. |
| `REU-006` | La fecha de la reunión no es válida. | Falta la fecha de inicio o fin, o el fin es anterior al inicio. | Selecciona la fecha otra vez y guarda. |
| `REU-007` | La reunión aún no está lista para asignaciones. | La reunión sigue en borrador o no tiene secciones. | Agrega al menos una sección al programa y guarda antes de asignar. |
| `REU-008` | La reunión no puede pasar a ese estado desde el actual. | Se saltó un paso de publicación, u otra persona ya cambió el estado. | Actualiza la reunión y sigue el orden: borrador, asignaciones y publicada. |
| `REU-009` | {name} sale a discursar esa semana. | Tiene una salida a discursar programada en la misma semana. | Elige a otra persona o cancela su salida. |
| `REU-010` | No se pudo confirmar que la reunión se guardó. | El servidor no devolvió el identificador de la reunión, por un corte de red o datos incompletos. | Revisa los campos y la lista de reuniones antes de guardar otra vez. |
| `REU-011` | Hay una asignación sin título en la sección "{section}". | Se agregó una asignación al programa y quedó sin completar. | Escribe el título o elimina la asignación y publica de nuevo. |
| `REU-012` | La asignación "{title}" tiene un nombre escrito a mano. | Las asignaciones internas deben vincularse a un usuario para poder notificarle. | Selecciona a la persona de la lista de usuarios. |
| `REU-013` | La persona asignada en "{title}" ya no está disponible. | El usuario se eliminó, se desactivó o cambió de congregación después de asignarlo. | Asigna a otra persona activa y publica de nuevo. |
| `REU-014` | La asignación "{title}" tiene un responsable especial no válido. | Se guardó un tipo de responsable que el servidor no reconoce. | Vuelve a seleccionar al responsable. |
| `REU-015` | Sesión {n}: el discurso público está incompleto. | Falta la sección, el tema o el discursante, o la persona asignada está inactiva. | Escribe el tema y asigna a un discursante activo o escribe el nombre del visitante. |
| `REU-016` | Sesión {n}: el Estudio de La Atalaya está incompleto. | Falta la sección, el tema, el conductor o el lector, o alguno está inactivo. | Escribe el tema y asigna un conductor y un lector activos de la lista de usuarios. |
| `REU-017` | Hay campos marcados con errores. | Falta un dato obligatorio en los datos básicos de la reunión. | Corrígelos antes de guardar. |
| `REU-018` | La parte "{title}" solo la dirige un anciano o siervo ministerial. | El perfil de la persona elegida no tiene marcado ninguno de esos privilegios. | Elige a otra persona o corrige el privilegio en su perfil. |

## Asignaciones (ASG)

| Código | Qué pasó | Por qué se puede deber | Solución |
| --- | --- | --- | --- |
| `ASG-001` | No se encontró la asignación. | Se eliminó o sustituyó mientras la pantalla estaba abierta. | Actualiza la lista. |
| `ASG-002` | El intento anterior ya guardó una asignación. | Se reintentó un guardado con datos distintos después de que el primero sí llegó al servidor. | Ábrela en la lista para aplicar tus cambios. |
| `ASG-003` | A la asignación le falta el título o el responsable. | El formulario se envió con un campo obligatorio vacío. | Completa el título y elige a la persona o el grupo. |
| `ASG-004` | La asignación no está vinculada a una reunión. | La reunión no se seleccionó o ya no existe. | Selecciona la reunión y guarda de nuevo. |
| `ASG-005` | El rango de fechas de las asignaciones no es válido. | La fecha final es anterior a la inicial o falta una de ellas. | Revisa la fecha inicial y la final. |

## Listas de acomodadores y micrófonos, y limpieza (PLA)

| Código | Qué pasó | Por qué se puede deber | Solución |
| --- | --- | --- | --- |
| `PLA-001` | No se encontró la lista. | La lista se eliminó o el enlace es antiguo. | Actualiza la pantalla y selecciónala otra vez. |
| `PLA-002` | Otro encargado guardó esta lista mientras la editabas. | Dos encargados editaron el mismo borrador. Se detiene el guardado para no perder cambios. | Recárgala para ver sus cambios antes de guardar. |
| `PLA-003` | Ya hay una lista publicada en esas fechas. | Dos listas publicadas no pueden compartir días. | Archívala o elige otro rango. |
| `PLA-004` | Las fechas de la lista no son válidas. | El rango está vacío, invertido, ya pasó o es demasiado largo. | Usa un rango que incluya hoy o fechas futuras y que no toque más de dos meses. |
| `PLA-005` | Esta lista ya no es un borrador. | La lista se publicó o archivó desde otro dispositivo. | Recárgala. Si ya está publicada, usa Sustituir para cambiar a una persona. |
| `PLA-006` | La asignación o su lista ya no están activas. | La lista se archivó o la asignación ya se había sustituido. | Actualiza la lista antes de sustituir a la persona. |
| `PLA-007` | La persona elegida no puede recibir esta asignación. | La persona está inactiva, es de otra congregación o su perfil de participación no autoriza ese puesto. | Elige a otra persona, o revisa que esté activa y autorizada para ese puesto en su perfil. |
| `PLA-008` | {name} no está autorizado para {role} ({date}). | El puesto exige un privilegio o una autorización que la persona no tiene. | Elige a otra persona o revisa su perfil de participación. |
| `PLA-009` | {name} sale a discursar esa semana ({date}). | Tiene una salida a discursar programada en la misma semana. | Elige a otra persona para el fin de semana. |
| `PLA-010` | La persona ya tiene otra asignación incompatible en esa reunión. | No podría atender ambas asignaciones a la vez, por ejemplo dirigir la reunión y llevar un micrófono. | Elige a otra persona o cambia su otra asignación. |
| `PLA-011` | La asignación supera la frecuencia autorizada para esa persona ({date}). | El perfil de participación limita cada cuánto puede participar. | Elige a otra persona o ajusta la frecuencia en su perfil. |
| `PLA-012` | La asignación en pantalla está desactualizada. | La reunión o la lista cambió de fecha, o alguien ya hizo la sustitución. | Actualiza la lista y repite el cambio. |
| `PLA-013` | La lista tiene datos vacíos o no válidos. | Se envió una lista sin asignaciones, con una incompleta o con un título demasiado largo. | Agrega al menos una asignación completa y usa un título de hasta 120 caracteres. |
| `PLA-014` | Faltan datos para archivar la lista o sustituir la asignación. | La pantalla perdió la selección antes de enviar la acción. | Vuelve a abrir la lista y repite la acción. |
| `PLA-015` | Una persona está asignada más de una vez en la reunión del {date}: {roles}. | La misma persona se seleccionó en dos o más puestos de la misma reunión. | Deja a esa persona en un solo puesto y elige a otra para los demás. |
| `PLA-016` | {name} no está disponible el {date}. | La persona o un encargado registró un viaje o ausencia que incluye ese día. | Elige a otra persona o corrige su ausencia en Fechas no disponibles. |
| `PLA-017` | Las fechas de la ausencia no son válidas. | El rango está invertido, ya terminó o queda demasiado lejos. | Elige una fecha final igual o posterior a la inicial, que no haya pasado y dentro de los próximos dos años. |
| `PLA-018` | Esa persona ya tiene 20 ausencias registradas. | Se limita a 20 ausencias vigentes por persona. | Elimina una que ya no haga falta o une fechas cercanas. |
| `PLA-019` | No puedes cambiar las ausencias de esa persona. | Solo administradores y encargados de reuniones, asignaciones o acomodadores pueden marcar ausencias ajenas, y solo en su congregación. | Pide a un administrador o a un encargado de asignaciones que lo haga. |
| `PLA-020` | Hay asignaciones fuera de las fechas de la lista. | Se cambiaron las fechas de la lista sin volver a cargar sus reuniones. | Vuelve a cargar las reuniones del periodo y guarda otra vez. |
| `PLA-021` | Ese puesto pertenece a una lista publicada. | El editor de la reunión no puede quitar a quien está confirmado en la lista publicada. | Abre la lista en el planificador y usa Sustituir. |
| `PLA-022` | La persona ya alcanzó su máximo del mes ({month}). | El perfil fija un máximo mensual para las salidas a discursar y otro para las partes de la reunión. | Elige a otra persona o sube su máximo mensual en su perfil. |

## Salidas a discursar y temas de discursos (DIS)

| Código | Qué pasó | Por qué se puede deber | Solución |
| --- | --- | --- | --- |
| `DIS-001` | No se encontró la salida a discursar. | La salida se eliminó desde otro dispositivo. | Actualiza la lista. |
| `DIS-002` | Faltan datos para registrar la salida. | El formulario se envió con un campo obligatorio vacío. | Completa discursante, congregación de destino, fecha y hora. |
| `DIS-003` | La fecha del discurso no es válida. | La fecha cae entre semana o está mal escrita. | Elige un sábado o un domingo. |
| `DIS-004` | La persona elegida no puede salir a discursar. | La persona está inactiva, no tiene el privilegio necesario o su perfil no autoriza salidas. | Elige a un anciano o siervo ministerial activo cuyo perfil autorice salidas. |
| `DIS-005` | Este hermano ya tiene una salida esa semana. | Solo se permite una salida activa por persona y semana. | Cancela la otra salida o elige otra semana. |
| `DIS-006` | Este hermano ya tiene una asignación en la reunión de ese fin de semana. | No puede estar en otra congregación y cumplir una asignación local el mismo fin de semana. | Quita primero esa asignación o elige a otra persona. |
| `DIS-007` | Ese número o título ya está en la lista: {topic} | Cada tema de discurso tiene un número y un título únicos en la congregación. | Edita el tema que ya existe o cambia el número. No se guardó ningún cambio. |
| `DIS-008` | El título del tema debe tener entre 1 y {limit} caracteres. | El título está vacío o es demasiado largo. | Corrige el título y guarda de nuevo. |
| `DIS-009` | El número del tema no es válido. | El número tiene letras, decimales o está fuera del rango permitido. | Usa un número entero del 1 al 999 o déjalo vacío. |
| `DIS-010` | Ese tema ya no está en la lista. | Otra persona eliminó el tema desde otro dispositivo. | Vuelve a abrir la pantalla para ver la lista actual. |
| `DIS-011` | La lista no puede tener más de {limit} temas. | La lista de temas de la congregación llegó a su máximo. | Elimina los que ya no se usan y guarda de nuevo. |

## Grupos de limpieza (LIM)

| Código | Qué pasó | Por qué se puede deber | Solución |
| --- | --- | --- | --- |
| `LIM-001` | No se encontró el grupo. | El grupo se eliminó o el enlace es antiguo. | Actualiza la lista de grupos. |
| `LIM-002` | El grupo necesita un nombre. | El campo del nombre se envió vacío. | Escríbelo y guarda de nuevo. |
| `LIM-003` | El nombre o la descripción supera {limit} caracteres. | El texto supera el límite del campo. | Acorta el texto y guarda de nuevo. |
| `LIM-004` | Un grupo no puede tener más de {limit} integrantes. | Se alcanzó el máximo de integrantes por grupo. | Quita integrantes o crea otro grupo. |
| `LIM-005` | {name} ya pertenece al grupo {group}. | Cada persona puede estar en un solo grupo de limpieza. | Quítalo de ese grupo antes de agregarlo a otro. |
| `LIM-006` | {name} no pertenece a la congregación del grupo. | La persona cambió de congregación o la lista estaba desactualizada. | Actualiza la lista y elige a otra persona. |
| `LIM-007` | Los integrantes del grupo cambiaron. | Otra persona movió o quitó a un integrante mientras el grupo estaba abierto. | Actualiza el grupo y repite la acción. |
| `LIM-008` | No hay cambios válidos para guardar en el grupo. | Se guardó sin modificar nada, o un campo tenía un valor no permitido. | Modifica el nombre, la descripción o el tipo y guarda de nuevo. |
| `LIM-009` | No se pudo completar la operación de limpieza. | El servidor no confirmó el guardado o la red se interrumpió. | Revisa tu conexión, actualiza los grupos e inténtalo de nuevo. |

## Eventos y grupos de servicio (EVE)

| Código | Qué pasó | Por qué se puede deber | Solución |
| --- | --- | --- | --- |
| `EVE-001` | No se encontró el evento. | El evento se eliminó o el enlace es antiguo. | Actualiza la lista de eventos. |
| `EVE-002` | Otra persona actualizó el evento mientras lo editabas. | Dos personas editaron el mismo evento. Se detiene el guardado para no perder cambios. | Vuelve a abrirlo antes de guardar. |
| `EVE-003` | Las fechas no son válidas. | Falta una fecha, la inicial ya pasó o la final es anterior a la inicial. | Elige una fecha inicial de hoy en adelante y una final igual o posterior. |
| `EVE-004` | Los datos del evento están incompletos o no son válidos. | Falta el título, el nombre del superintendente en una visita o el texto de un anuncio, o un texto es demasiado largo. | Revisa tipo, título o superintendente, y usa hasta 200 caracteres por campo (1000 en el texto de un anuncio). |
| `EVE-005` | La categoría o el grupo del evento no es válido. | No se eligió categoría o grupo, o el grupo se desactivó. | Selecciona una categoría y, si aplica, un grupo activo de esa categoría. |
| `EVE-006` | Hay cambios de horario sin aplicar. | Se cambió la hora de los turnos sin pulsar Aplicar. | Aplícalos antes de publicar. |
| `EVE-007` | Una lista de turnos del evento no es válida. | Hay un campo vacío, un horario invertido o una fecha fuera del evento. | Revisa nombre, horario, duración y cantidad de personas, y que su fecha esté dentro del evento. |
| `EVE-008` | Hay turnos incompletos o con una persona repetida. | Falta alguien en un turno o la misma persona aparece dos veces. | Completa todos los turnos con personas distintas. |
| `EVE-009` | Una persona tiene dos turnos a la misma hora. | La misma persona está en dos listas del evento con horarios cruzados. | Cambia a la persona en uno de los turnos. |
| `EVE-010` | Una persona ya tiene otro turno el {date}, de {start} a {end}. | El otro turno está en un evento distinto de la misma congregación. | Elige a otra persona o cambia el horario. |
| `EVE-011` | El evento o el día alcanzó el límite de personas o turnos. | Existe un máximo de personas por evento y de turnos por día. | Reduce turnos o divide el evento. |
| `EVE-012` | El grupo de servicio está incompleto o no es válido. | Falta un responsable, no hay integrantes, son demasiados o alguno está inactivo. | Indica un nombre, dos responsables distintos e integrantes activos de tu congregación. |
| `EVE-013` | Otra persona cambió el grupo mientras lo editabas. | Dos personas editaron el mismo grupo. | Vuelve a cargarlo antes de guardar. |
| `EVE-014` | Ya existe un grupo de servicio con ese nombre. | Los nombres de grupo no se pueden repetir en la congregación. | Usa otro nombre. |

## Territorios y grupos de predicación (TER)

| Código | Qué pasó | Por qué se puede deber | Solución |
| --- | --- | --- | --- |
| `TER-001` | Los datos del territorio no son válidos. | Falta el número o la descripción, o el texto es demasiado largo. | Escribe un número entero mayor que 0 y una descripción breve. |
| `TER-002` | Ya existe un territorio con ese número. | El número identifica al territorio y no puede repetirse, aunque el otro esté inactivo. | Usa otro número o edita el existente. |
| `TER-003` | El número de un territorio no se puede cambiar. | El historial de asignaciones depende del número. | Crea otro territorio con el número correcto y desactiva este. |
| `TER-004` | El grupo de predicación está incompleto o no es válido. | Falta el capitán, no está entre los integrantes o hay alguien inactivo. | Indica un número y un capitán, e incluye a capitán y auxiliar entre los integrantes activos. |
| `TER-005` | Una persona ya pertenece a otro grupo de predicación activo. | Cada persona puede estar en un solo grupo activo. | Quítala del otro grupo antes de agregarla. |
| `TER-006` | La asignación de territorios no es válida. | El territorio o el grupo está inactivo, o el territorio ya se asignó ese mes. | Usa un grupo activo y territorios activos, sin repetirlos en el mismo mes. |
| `TER-007` | El mes seleccionado no es válido. | El mes no llegó en formato AAAA-MM. | Selecciona el mes otra vez. |

## Informes de predicación (INF)

| Código | Qué pasó | Por qué se puede deber | Solución |
| --- | --- | --- | --- |
| `INF-001` | Una cantidad del informe no es válida. | Se escribió un número negativo, con decimales o con texto. | Usa números de 0 en adelante, sin letras. |
| `INF-002` | El mes del informe no es válido. | El mes no llegó en formato AAAA-MM. | Selecciona el mes otra vez. |
| `INF-003` | No se pudo enviar el informe mensual. | Se perdió la conexión o el servidor rechazó el envío. | Revisa tu conexión e inténtalo de nuevo. Tus horas siguen guardadas en este dispositivo. |
| `INF-004` | No se pudo cargar el contador de horas. | Falló la lectura del almacenamiento del dispositivo, por falta de espacio o datos dañados. | Cierra y vuelve a abrir la app. |
| `INF-005` | No escribiste tiempo. | Las horas y los minutos quedaron en cero. | Ingresa al menos 1 minuto. |
| `INF-006` | La suma supera 24 horas en el día. | Se agregó tiempo a un día que ya tenía horas registradas. | Reduce el tiempo o reemplaza el que ya estaba registrado. |
| `INF-007` | El tiempo escrito no es válido. | Se escribió texto, un número negativo, 60 minutos o más, o más de 24 horas. | Usa hasta 24 horas y minutos entre 0 y 59, sin negativos. |
| `INF-008` | No puedes enviar recordatorios de informes. | Solo el anciano encargado de predicación o territorios puede ver quién falta y recordárselo. | Pide al encargado de predicación que lo haga. |
| `INF-009` | Ese mes ya no se puede recordar. | La app solo permite enviar el informe del mes en curso y del anterior. | Elige el mes actual o el anterior. |

## Organigrama (ORG)

| Código | Qué pasó | Por qué se puede deber | Solución |
| --- | --- | --- | --- |
| `ORG-001` | No se pudo cargar el organigrama. | No hay conexión, o la cuenta está inactiva o pertenece a otra congregación. | Revisa tu conexión y reintenta. Si continúa, pide que revisen tu usuario. |
| `ORG-002` | No se pudieron crear los departamentos base. | La red se interrumpió mientras se guardaban los departamentos. | Revisa tu conexión e inténtalo de nuevo. |

## Pagos (PAG)

| Código | Qué pasó | Por qué se puede deber | Solución |
| --- | --- | --- | --- |
| `PAG-001` | El pago de la congregación está pendiente y los cambios administrativos están en pausa. | Terminó el periodo de gracia sin un pago confirmado. | Pide a la persona encargada de pagos que lo regularice. |
| `PAG-002` | La solicitud de pago no es válida. | No llegó un plan reconocido (omp_80, omp_150 u omp_250) o faltó la congregación. | Vuelve a abrir Pagos y selecciona el plan otra vez. |
| `PAG-003` | Esta congregación está exenta de cobro. | El administrador raíz activó la exención. | No necesitas realizar ningún pago. |
| `PAG-004` | La congregación todavía no tiene un pago registrado. | Se abrió el portal de Stripe antes de la primera suscripción. | Contrata primero un plan; después podrás administrar el método de pago. |
| `PAG-005` | No se pudo abrir la página de pago. | Stripe respondió sin enlace, normalmente por una interrupción temporal de su servicio. | Espera un momento e inténtalo de nuevo. No se realizó ningún cobro. |
| `PAG-006` | Los pagos no están configurados en el servidor. | Falta un secreto de Stripe en Cloud Functions. Se resuelve con `firebase functions:secrets:set` y un despliegue. | Comparte este código con el equipo técnico de OMP. |
| `PAG-007` | No se encontró la congregación. | El documento de la congregación no existe o el perfil apunta a un identificador incorrecto. | Cierra sesión, vuelve a entrar y reintenta. |
| `PAG-008` | El valor de la exención no es válido. | La app envió un valor distinto de sí o no. | Actualiza la app y vuelve a cambiar la exención. |
| `PAG-009` | La congregación ya tiene un plan contratado. | Contratar otro plan crearía una segunda suscripción y un cobro doble. No se hizo ningún cargo. | En Pagos usa «Abrir portal de Stripe» para cambiar de plan, pagar un adeudo o actualizar la tarjeta. |

## Notificaciones (NOT)

| Código | Qué pasó | Por qué se puede deber | Solución |
| --- | --- | --- | --- |
| `NOT-001` | El registro de notificaciones de este dispositivo ya no es válido. | El registro caducó o el dispositivo se usó antes con otra cuenta. | Cierra y vuelve a abrir la app. Si continúa, cierra sesión y entra otra vez. |
| `NOT-002` | Tu cuenta no puede activar notificaciones. | La cuenta está inactiva o no tiene congregación. | Pide a un administrador que revise si está activa. |

## Datos enviados por la app (DAT)

| Código | Qué pasó | Por qué se puede deber | Solución |
| --- | --- | --- | --- |
| `DAT-001` | Algunos datos enviados no son válidos. | El servidor no reconoce el formato de la solicitud, normalmente porque la app está desactualizada. | Revisa los campos y guarda de nuevo. Si continúa, actualiza la app. |
| `DAT-002` | No se pudo identificar tu congregación en esta operación. | La acción se envió antes de cargar el perfil, o el perfil no tiene congregationId. | Actualiza la pantalla. Si continúa, cierra sesión y vuelve a entrar. |
| `DAT-003` | No se pudo identificar el registro seleccionado. | Faltó un identificador en la solicitud, por un enlace incompleto o una pantalla sin terminar de cargar. | Vuelve a la lista, ábrelo otra vez y repite la acción. |
| `DAT-004` | No se pudo cargar la siguiente página de la lista. | El último registro cargado se eliminó o el cursor venció. | Actualiza la lista desde el inicio. |
| `DAT-005` | No se pudo comprobar la versión de lo que estás guardando. | La app no envió el control de versión que evita sobrescribir cambios ajenos. | Vuelve a abrir el registro y guarda de nuevo. Si continúa, actualiza la app. |
| `DAT-006` | Falta un dato o no es válido: {field}. | El servidor validó un campo concreto y lo rechazó. | Corrígelo y guarda de nuevo. |
| `DAT-007` | No hay datos para copiar. | El campo está vacío. | Completa la información antes de copiarla. |

## Sistema y conexión (SIS)

| Código | Qué pasó | Por qué se puede deber | Solución |
| --- | --- | --- | --- |
| `SIS-001` | Ocurrió un error inesperado. | Fallo sin causa identificada en la app. Hay que reproducirlo en desarrollo para ver el detalle en consola. | Inténtalo de nuevo. Si continúa, comparte este código y lo que estabas haciendo con un administrador. |
| `SIS-002` | No hay conexión con el servidor. | El dispositivo está sin red o Firebase tiene una interrupción temporal. | Revisa tu internet e inténtalo de nuevo. |
| `SIS-003` | La operación tardó demasiado. | La red es lenta o la función superó su tiempo máximo. El cambio pudo haberse guardado. | Actualiza la pantalla para ver si se guardó antes de repetirla. |
| `SIS-004` | Ocurrió un error en el servidor. | Una Cloud Function falló sin controlar el error. El detalle está en los registros de Cloud Functions a esa hora. También ocurre si la web no puede llegar a la función. | Inténtalo de nuevo en unos minutos. Si continúa, comparte este código y la hora con un administrador. |
| `SIS-005` | El servicio {fn} no está disponible o el registro ya no existe. | La función no está desplegada. La app también llega aquí cuando el servidor responde "no encontrado" porque el registro se eliminó. | Actualiza la lista. Si continúa, comparte este código con el equipo técnico de OMP. |
| `SIS-006` | Esta función todavía no está disponible en el servidor. | La app es más nueva que las Cloud Functions desplegadas. | Comparte este código con el equipo técnico de OMP. |
| `SIS-007` | Se alcanzó un límite de uso del servicio. | Se agotó una cuota de Firebase. Revisa el uso y la facturación del proyecto en la consola. | Espera unos minutos e inténtalo de nuevo. |
| `SIS-008` | No se encontró el registro. | El documento ya no existe, o se llamó a una función que no está desplegada. | Actualiza la pantalla; es posible que lo hayan eliminado. |
| `SIS-009` | Ese registro ya existe. | Se intentó crear dos veces el mismo registro. | Actualiza la lista y edita el existente. |
| `SIS-010` | La operación no se puede completar en el estado actual. | El registro cambió de estado o no cumple una condición previa. | Actualiza la pantalla y repite la acción. |
| `SIS-011` | Otra persona modificó estos datos al mismo tiempo. | Dos guardados chocaron y Firestore canceló uno para proteger los datos. | Actualiza la pantalla y repite el cambio. |
| `SIS-012` | La operación se canceló. | Se salió de la pantalla o se interrumpió la red antes de terminar. | Inténtalo de nuevo si todavía la necesitas. |
| `SIS-013` | Falta una configuración de la base de datos para esta consulta. | Firestore pide un índice que no está desplegado o sigue construyéndose. Revisa firestore.indexes.json y despliega los índices. | Comparte este código con el equipo técnico de OMP. |

## Arranque de la app (APP)

| Código | Qué pasó | Por qué se puede deber | Solución |
| --- | --- | --- | --- |
| `APP-BOOT-104` | No se pudo iniciar OMP. | Una pantalla falló al dibujarse o falta la configuración de Firebase en la compilación. | Pulsa Reintentar. Si continúa, cierra la app, actualízala y vuelve a abrirla. |
