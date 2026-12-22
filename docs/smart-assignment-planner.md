# Planificador inteligente de hospitalidad y micrófonos

Motor local, determinista y sin API de IA externa. Reutiliza la elegibilidad, límites mensuales, autorizaciones de un solo uso, historial, presidente, lectores, apertura y salidas a discursar existentes. Las selecciones manuales y las que vienen de la reunión son fijas.

El reparto previo (menor carga mensual, participación menos reciente y desempate estable) se usa como punto de partida. Si deja puestos libres, un flujo máximo con capacidades por usuario/reunión, usuario/mes y usuario para todo el rango encuentra caminos de reasignación de las propuestas automáticas. Esto maximiza el número de puestos cubiertos bajo esas restricciones; no promete un óptimo global de equidad. Una autorización insuficiente deja el puesto vacío. No inventa candidatos.

Al pulsar Cargar y preparar borrador en un rango nuevo, o cargar/generar reuniones, se consultan reuniones, historial y perfiles, se prepara el borrador local y se mantiene la publicación manual. Un borrador ya existente se restaura sin regenerar ni rellenar selecciones eliminadas deliberadamente; el botón Completar puestos vacíos sigue siendo explícito. Los cambios permanecen aislados por cuenta y congregación. El backend vuelve a comprobar permisos y límites al publicar.

Cada puesto que queda vacío muestra un motivo verificable, sin datos personales, evaluado en orden de restricción dura: sin autorización activa, límite de participación, conflicto en la misma reunión, discurso fuera, o capacidad (cubrirlo dejaría otro puesto vacío). Ver `src/modules/assignments/utils/vacancy-diagnostics.ts`.

No se publica automáticamente el programa de la reunión ni se envían avisos durante la generación. Las reuniones nuevas del planificador permanecen en revisión. La notificación de la lista publicada requiere una validación independiente de la ruta actual de avisos (especialmente si la reunión aún no está publicada).

## Validación

Pruebas unitarias del emparejamiento, elegibilidad y borradores; ejecutar CI con los arreglos de #5 y pruebas de integración. Verificar con los emuladores locales (`demo-omp`): usuario no autorizado, participante inactivo, mes agotado, autorización de una vez, conflicto del programa, borrador existente, publicación concurrente, entrega y ausencia de notificaciones en borrador. No usar datos reales en CI.

Alcance inicial: hospitalidad/micrófonos, acomodadores, audio/video, presidente y lectores de las reuniones del planificador actual. Los discursos necesitan adaptadores y reglas propias antes de extender el motor. La limpieza y las partes de la reunión se reparten aparte, como se explica abajo.

## Rotación de limpieza

El programa de limpieza no usa este motor: reparte grupos, no personas, y por eso no genera conflictos con otras asignaciones. `src/modules/cleaning/utils/cleaning-rotation.ts` da cada reunión al grupo que lleva más tiempo sin limpiar, en el orden natural de los nombres, y continúa desde el último programa publicado. Respeta las elecciones manuales y las reuniones reservadas para varios grupos. Volver a repartir pide confirmación y no cambia reuniones pasadas. Nada se guarda hasta pulsar Guardar o Publicar.

## Partes de la reunión

En **Asignaciones de la reunión**, **Proponer personas** llena las partes vacías del programa. No guarda nada: el encargado revisa y guarda como siempre.

- **Quién puede tener cada parte:** se marca en cada perfil (`users/{uid}.meetingParts`) y solo lo cambia un administrador mediante Cloud Functions. No se deduce del rol ni del privilegio. Es un campo separado de `participation`, porque crear un `participation` sin roles quitaría a la persona de limpieza y hospitalidad.
- **Reparto:** nadie recibe dos partes ni una parte además de otro puesto en la misma reunión. Se prefiere a quien lleva más tiempo sin esa parte (8 semanas atrás y 4 adelante). En fin de semana se excluye a quien sale a discursar.
- **Qué no propone:** ayudantes, discursante público y secciones dinámicas. Presidente y lectores siguen en hospitalidad.
- **Alcance de la marca:** limita la propuesta, no la selección manual.
- **Costo:** una consulta acotada de reuniones (máximo 60 documentos) al pulsar el botón, sin escuchas ni índices nuevos.
- **Despliegue:** no marcar partes en perfiles hasta publicar las reglas. Sin ellas, la persona marcada no puede guardar sus preferencias de avisos.
