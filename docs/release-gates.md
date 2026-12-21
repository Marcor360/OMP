# Puertas de salida de OMP

Este documento no autoriza despliegues ni declara comprobaciones remotas aprobadas.

## Política de entorno (decisión del propietario, 2026-12-21)

No crear ni requerir un proyecto Firebase staging. El único destino remoto autorizado por el propietario como proyecto de OMP es `ormeprassig-public`; las pruebas de integración y regresión se ejecutan con Firebase Emulator Suite, proyecto sintético `demo-omp`, sin credenciales reales. Los documentos anteriores que exigen staging quedan subordinados a esta política. Esto no autoriza un despliegue ni habilita servicios.

La ausencia de staging aumenta el riesgo de diferencias con infraestructura real. Compensar con CI completo, inventario remoto de solo lectura, revisión de cambios, respaldo disponible, despliegue mínimo explícitamente aprobado, monitoreo y procedimiento de rollback. No probar escrituras destructivas, pagos, envíos de push ni migraciones sobre producción. Las pruebas que no puedan realizarse sin riesgo permanecen bloqueadas; no declararlas aprobadas.

## Protección del destino

Los comandos npm de despliegue usan Firebase CLI instalada por el lockfile, requieren un ID de proyecto explícito y un alcance `--only`, y rechazan alias, proyectos demo, destinos contradictorios, argumentos fuera del contrato y producción sin confirmación explícita. No ejecutan una shell con los argumentos. `OMP_DEPLOY_PROJECT` permite usar los scripts existentes, incluido deploy:all. El proyecto default de .firebaserc se protege como producción.

Pruebas sin red ni despliegue:

```bash
node --test scripts/__tests__/firebase-deploy-guard.test.cjs
```

Ejemplo de **consulta** con permisos de lectura:

```bash
./node_modules/.bin/firebase functions:list --project ormeprassig-public
```

No ejecutar despliegues masivos como prueba. Un despliegue de producción requiere evidencia, autorización explícita del alcance y del responsable, y el ID de destino. Además se exige `OMP_ALLOW_PRODUCTION_DEPLOY=1` como confirmación técnica. La confirmación no sustituye autorización, IAM, rollback ni revisión de los cambios. Este guard sólo protege los scripts npm de OMP; una invocación directa a Firebase CLI queda fuera del guard.

## Evidencias necesarias antes de publicar

| Bloque | Evidencia | Entorno |
|---|---|---|
| Calidad | CI verde, Expo compatible, suites Functions con emulador, recorridos Chromium | GitHub / demo-omp |
| Asignaciones | Reparto equilibrado, elegibilidad, conflictos, repetición sin duplicados, borradores, publicación concurrente | demo-omp |
| Reuniones y caché | Guardado perdido, recuperación tras recarga, limpieza pendiente, historial, reintentos y aislamiento de cuentas | demo-omp |
| Firebase | Node 24, inventario de índices y reglas remotos de solo lectura; pruebas de roles y congregaciones con emulador | Firebase |
| App Check | Proveedor web, atestación nativa real, renovación, métricas y rollback antes de enforcement | development builds / dispositivos; validación real controlada previa aprobación |
| Push | Dos cuentas, dos dispositivos, primer plano/fondo/cerrada, rotación, cierre sin red y no entrega cruzada | emulador y dispositivos; entrega real solo con autorización |
| Pagos | Checkout, Portal, webhook firmado, reenvío, fallos y límites coherentes | Stripe test aislado; nunca cobros reales como prueba |
| Observabilidad | Alertas, consumo y cuotas, backup y plan de restauración; no restaurar sobre producción para probar | Cloud Console |
| Rendimiento | Query Explain de solo lectura autorizado, métricas agregadas, paginación y p95 de consultas | demo-omp / Cloud Monitoring |
| Accesibilidad | Teclado, contraste, lectores de pantalla, texto ampliado, web/tablet/móvil | navegador y dispositivos |
| Distribución | Builds firmadas, versión remota EAS, credenciales, política de privacidad y revisión de tienda | EAS / Play / Apple |
| Documentación | README y capturas reales con datos sintéticos, aviso de aplicación no oficial | repositorio |

Ver también [predeploy-validation.md](predeploy-validation.md), [operational-readiness.md](operational-readiness.md), [testing.md](testing.md), [app-check-native-implementation.md](app-check-native-implementation.md), [deployment-mobile.md](deployment-mobile.md) y [seguimiento-salida-de-beta-2026-11-20.md](seguimiento-salida-de-beta-2026-11-20.md).

No activar enforcement, notificaciones, programaciones, pagos ni migraciones a partir de esta lista. Registrar responsable, fecha, entorno y resultado de cada validación. Mantener la publicación bloqueada hasta disponer de evidencia y aprobación.
