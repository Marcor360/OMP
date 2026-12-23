# Planificador inteligente de hospitalidad y micrófonos

Motor local, determinista y sin API de IA externa. Reutiliza la elegibilidad, límites mensuales, autorizaciones de un solo uso, historial, presidente, lectores, apertura y salidas a discursar existentes. Las selecciones manuales y las que vienen de la reunión son fijas.

El reparto previo (menor carga mensual, participación menos reciente y desempate estable) se usa como punto de partida. Si deja puestos libres, un flujo máximo con capacidades por usuario/reunión, usuario/mes y usuario para todo el rango encuentra caminos de reasignación de las propuestas automáticas. Esto maximiza el número de puestos cubiertos bajo esas restricciones; no promete un óptimo global de equidad. Una autorización insuficiente deja el puesto vacío. No inventa candidatos.

Al pulsar Cargar y preparar borrador en un rango nuevo, o cargar/generar reuniones, se consultan reuniones, historial y perfiles, se prepara el borrador local y se mantiene la publicación manual. Un borrador ya existente se restaura sin regenerar ni rellenar selecciones eliminadas deliberadamente; el botón Completar puestos vacíos sigue siendo explícito. Los cambios permanecen aislados por cuenta y congregación. El backend vuelve a comprobar permisos y límites al publicar.

Cada puesto que queda vacío muestra un motivo verificable, sin datos personales, evaluado en orden de restricción dura: sin autorización activa, límite de participación, ausencia registrada, conflicto en la misma reunión, discurso fuera, o capacidad (cubrirlo dejaría otro puesto vacío). Ver `src/modules/assignments/utils/vacancy-diagnostics.ts`.

## Rehacer solo lo automático

El planificador recuerda qué puestos llenó él. **Rehacer solo lo automático** pide confirmación, vuelve a consultar reuniones, perfiles, ausencias y salidas, libera esos puestos y los reparte de nuevo junto con los vacíos. Lo elegido a mano no cambia, aunque tenga un conflicto: ese conflicto se sigue mostrando en el puesto.

- **Qué cuenta como manual:** todo lo que no tenga la marca, incluidos presidente y lector que vienen de la reunión. Elegir a mano a la misma persona que propuso el planificador la deja fija.
- **Puestos vacíos:** se completan siempre, aunque alguien los haya vaciado a mano.
- **Datos:** `automatic: true` en `/congregations/{congregationId}/hospitalitySchedules/{scheduleId}/items/{itemId}` y en el borrador local. Sustituir a la persona en una lista publicada quita la marca. Una lista publicada no se rehace.
- **Listas anteriores:** no tienen la marca, así que todo se trata como manual.
- **Despliegue:** primero Functions y después la app. Con las Functions anteriores nada falla, pero la marca se pierde al guardar el borrador y esos puestos pasan a contar como manuales.

## Fechas no disponibles

Cada persona registra sus viajes y ausencias en **Perfil o Asignaciones → Fechas no disponibles**. Un administrador o quien edita reuniones, asignaciones o acomodadores puede hacerlo por otra persona de su congregación.

- Datos: `/congregations/{congregationId}/unavailability/{userId}` con `periods[{ startDate, endDate }]` y `lastEndDate`. No se guarda el motivo. Los periodos terminados se descartan en el siguiente cambio y el documento se borra con el usuario.
- Escritura solo por `saveUnavailablePeriod` y `deleteUnavailablePeriod`. Las reglas permiten leer el documento propio, o todos a quien asigna personas.
- El motor trata la ausencia como restricción dura. El servidor la vuelve a comprobar al guardar el borrador, publicar, asignar, sustituir y registrar una salida a discursar.
- Limpieza no la usa, porque se asigna por grupos.
- Una ausencia nueva no quita asignaciones existentes: la app avisa qué días hay que reasignar y el planificador marca el puesto en conflicto.

No se publica automáticamente el programa de la reunión ni se envían avisos durante la generación. Las reuniones nuevas del planificador permanecen en revisión. La notificación de la lista publicada requiere una validación independiente de la ruta actual de avisos (especialmente si la reunión aún no está publicada).

## Validación

Pruebas unitarias del emparejamiento, elegibilidad y borradores; ejecutar CI con los arreglos de #5 y pruebas de integración. Verificar con los emuladores locales (`demo-omp`): usuario no autorizado, participante inactivo, mes agotado, autorización de una vez, conflicto del programa, borrador existente, publicación concurrente, entrega y ausencia de notificaciones en borrador. No usar datos reales en CI.

Alcance inicial: hospitalidad/micrófonos, acomodadores, audio/video, presidente y lectores de las reuniones del planificador actual. Los discursos necesitan adaptadores y reglas propias antes de extender el motor. La limpieza y las partes de la reunión se reparten aparte, como se explica abajo.

## Rotación de limpieza

El programa de limpieza no usa este motor: reparte grupos, no personas, y por eso no genera conflictos con otras asignaciones. `src/modules/cleaning/utils/cleaning-rotation.ts` da cada reunión al grupo que lleva más tiempo sin limpiar, en el orden natural de los nombres, y continúa desde el último programa publicado. Respeta las elecciones manuales y las reuniones reservadas para varios grupos. Volver a repartir pide confirmación y no cambia reuniones pasadas. Nada se guarda hasta pulsar Guardar o Publicar.

## Partes de la reunión

En **Asignaciones de la reunión**, **Proponer personas** llena las partes vacías del programa. No guarda nada: el encargado revisa y guarda como siempre.

- **Quién puede tener cada parte:** se marca en cada perfil (`users/{uid}.meetingParts`) y solo lo cambia un administrador mediante Cloud Functions. No se deduce del rol del sistema. Es un campo separado de `participation`, porque crear un `participation` sin roles quitaría a la persona de limpieza y hospitalidad.
- **Máximo mensual:** `users/{uid}.monthlyLimits.meetingParts`, aparte del de las listas de acomodadores. Sin valor no hay tope. La propuesta no lo supera y el servidor rechaza a quien se agregue por encima; bajarlo después no bloquea otras correcciones.
- **Partes que se dirigen:** todas salvo la lectura de la Biblia y Seamos mejores maestros requieren, además de la marca, ser anciano o siervo ministerial según el privilegio del perfil. Las listas para elegir a mano solo muestran a esas personas y el servidor rechaza a cualquier otra que se agregue (`functions/src/shared/meeting-parts.ts`, `requiresElderOrServant`). Lo guardado antes de esta regla no bloquea otras correcciones.
- **Discurso público:** se propone solo si alguien tiene la marca. Sin marcas no cuenta como parte vacía, porque el discursante suele venir de otra congregación.
- **Creación:** las reuniones del planificador nacen con el programa completo (`functions/src/shared/meeting-program-templates.ts`). Las que se crearon vacías lo reciben al publicar el programa de acomodadores y micrófonos.
- **Reparto:** nadie recibe dos partes ni una parte además de otro puesto en la misma reunión. Se prefiere a quien lleva más tiempo sin esa parte (8 semanas atrás y 31 días adelante). En fin de semana se excluye a quien sale a discursar.
- **Ausencias:** no se propone a quien tiene registrada esa fecha. Al guardar, el servidor rechaza a la persona ausente que se agrega; no bloquea por ausencias registradas después de asignarla.
- **Qué no propone:** ayudantes y secciones dinámicas. Presidente y lectores siguen en hospitalidad.
- **Alcance de la marca:** limita la propuesta, no la selección manual.
- **Presidir:** se autoriza por separado entre semana y en fin de semana (`participation.chairmanOnly`). Sin ese campo, la autorización vale para ambas, así que los perfiles anteriores no cambian.
- **Costo:** una consulta acotada de reuniones (máximo 60 documentos) al pulsar el botón, sin escuchas ni índices nuevos.
- **Despliegue:** no marcar partes en perfiles hasta publicar las reglas. Sin ellas, la persona marcada no puede guardar sus preferencias de avisos.
