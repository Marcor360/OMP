# Planificador inteligente de hospitalidad y micrófonos

Motor local, determinista y sin API de IA externa. Reutiliza la elegibilidad, límites mensuales, autorizaciones de un solo uso, historial, presidente, lectores, apertura y salidas a discursar existentes. Las selecciones manuales y las que vienen de la reunión son fijas.

El reparto previo (menor carga mensual, participación menos reciente y desempate estable) se usa como punto de partida. Si deja puestos libres, un flujo máximo con capacidades por usuario/reunión, usuario/mes y usuario para todo el rango encuentra caminos de reasignación de las propuestas automáticas. Esto maximiza el número de puestos cubiertos bajo esas restricciones; no promete un óptimo global de equidad. Una autorización insuficiente deja el puesto vacío. No inventa candidatos.

Al pulsar Cargar y preparar borrador en un rango nuevo, o cargar/generar reuniones, se consultan reuniones, historial y perfiles, se prepara el borrador local y se mantiene la publicación manual. Un borrador ya existente se restaura sin regenerar ni rellenar selecciones eliminadas deliberadamente; el botón Completar puestos vacíos sigue siendo explícito. Los cambios permanecen aislados por cuenta y congregación. El backend vuelve a comprobar permisos y límites al publicar.

Cada puesto que queda vacío muestra un motivo verificable, sin datos personales, evaluado en orden de restricción dura: sin autorización activa, límite de participación, conflicto en la misma reunión, discurso fuera, o capacidad (cubrirlo dejaría otro puesto vacío). Ver `src/modules/assignments/utils/vacancy-diagnostics.ts`.

No se publica automáticamente el programa de la reunión ni se envían avisos durante la generación. Las reuniones nuevas del planificador permanecen en revisión. La notificación de la lista publicada requiere una validación independiente de la ruta actual de avisos (especialmente si la reunión aún no está publicada).

## Validación

Pruebas unitarias del emparejamiento, elegibilidad y borradores; ejecutar CI con los arreglos de #5 y pruebas de integración. Verificar con los emuladores locales (`demo-omp`): usuario no autorizado, participante inactivo, mes agotado, autorización de una vez, conflicto del programa, borrador existente, publicación concurrente, entrega y ausencia de notificaciones en borrador. No usar datos reales en CI.

Alcance inicial: hospitalidad/micrófonos, acomodadores, audio/video, presidente y lectores de las reuniones del planificador actual. Discursos y el resto del programa necesitan adaptadores y reglas propias antes de extender el motor.

## Rotación de limpieza

El programa de limpieza no usa este motor: reparte grupos, no personas, y por eso no genera conflictos con otras asignaciones. `src/modules/cleaning/utils/cleaning-rotation.ts` da cada reunión al grupo que lleva más tiempo sin limpiar, en el orden natural de los nombres, y continúa desde el último programa publicado. Respeta las elecciones manuales y las reuniones reservadas para varios grupos. Volver a repartir pide confirmación y no cambia reuniones pasadas. Nada se guarda hasta pulsar Guardar o Publicar.
