# Remediación de dependencias

Este candidato parte del PR #5, que incorpora la corrección Expo de #8 y el job de Functions con Firestore Emulator. El audit de Expo reportó 63 alertas (52 moderadas, 10 altas, 1 crítica). La alerta crítica observada afecta a `cross-spawn`; npm reporta también avisos en rutas de Firebase, gRPC, ws, websocket-driver, tar y Expo Router. Los avisos no implican por sí solos explotación de OMP.

El workflow de diagnóstico ejecuta `npm audit fix --package-lock-only --ignore-scripts` en los dos árboles de dependencias sin `--force`, con la política de antigüedad de 7 días. No debe considerarse una solución hasta aplicar el diff generado por npm, revisar integridades y cambios de versiones, y ejecutar CI sobre el commit resultante. Se reportan por separado las dependencias completas y las de producción. Si quedan alertas críticas o altas, documentar la ruta, alcance de ejecución, versión corregida, riesgo residual y decisión de publicación. No subir secretos ni usar credenciales de producción.

No migrar Expo SDK, Firebase o versiones mayores sin revisión independiente. El candidato no cambia servicios remotos ni envía notificaciones.
