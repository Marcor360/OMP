# Puertas de salida de OMP

Este documento no autoriza despliegues ni declara comprobaciones remotas aprobadas.

## Protección del destino

Los comandos npm de despliegue usan Firebase CLI instalada por el lockfile, requieren un ID de proyecto explícito y un alcance `--only`, y rechazan alias, proyectos demo, destinos contradictorios, argumentos fuera del contrato y producción sin confirmación explícita. No ejecutan una shell con los argumentos. `OMP_DEPLOY_PROJECT` permite usar los scripts existentes, incluido deploy:all. El proyecto default de .firebaserc se protege como producción.

Pruebas sin red ni despliegue:

```bash
node --test scripts/__tests__/firebase-deploy-guard.test.cjs
```

Ejemplo de **consulta** tras identificar y autorizar el proyecto de staging:

```bash
./node_modules/.bin/firebase functions:list --project "$OMP_STAGING_PROJECT"
```

Ejemplo de **despliegue**, sólo después de autorización, CI aprobada y comprobación del proyecto:

```bash
OMP_DEPLOY_PROJECT="$OMP_STAGING_PROJECT" npm run deploy:all
```

No copiar valores de producción a staging. En producción, además del ID explícito, se exige `OMP_ALLOW_PRODUCTION_DEPLOY=1` como confirmación técnica. La confirmación no sustituye autorización, IAM, rollback ni revisión de los cambios. Este guard sólo protege los scripts npm de OMP; una invocación directa a Firebase CLI queda fuera del guard.

## Evidencias necesarias antes de publicar

| Bloque | Evidencia | Entorno |
|---|---|---|
| Calidad | CI verde, Expo compatible, suites Functions con emulador, recorridos Chromium | GitHub / demo-omp |
| Asignaciones | Reparto equilibrado, elegibilidad, conflictos, repetición sin duplicados, borradores, publicación concurrente | demo-omp / staging |
| Reuniones y caché | Guardado perdido, recuperación tras recarga, limpieza pendiente, historial, reintentos y aislamiento de cuentas | demo-omp / staging |
| Firebase | Proyecto staging aprobado, Node 24, índices y reglas remotos, pruebas de roles y congregaciones | Firebase |
| App Check | Proveedor web, atestación nativa real, renovación, métricas y rollback antes de enforcement | staging, dispositivos |
| Push | Dos cuentas, dos dispositivos, primer plano/fondo/cerrada, rotación, cierre sin red y no entrega cruzada | staging, Android/iOS |
| Pagos | Checkout, Portal, webhook firmado, reenvío, fallos y límites coherentes | Stripe test |
| Observabilidad | Alertas, consumo y cuotas, backup y restauración aislada | Cloud Console |
| Rendimiento | Query Explain y métricas de lecturas, paginación que conserva documentos históricos, p95 de consultas | staging |
| Accesibilidad | Teclado, contraste, lectores de pantalla, texto ampliado, web/tablet/móvil | navegador y dispositivos |
| Distribución | Builds firmadas, versión remota EAS, credenciales, política de privacidad y revisión de tienda | EAS / Play / Apple |
| Documentación | README y capturas reales con datos sintéticos, aviso de aplicación no oficial | repositorio |

Ver también [predeploy-validation.md](predeploy-validation.md), [operational-readiness.md](operational-readiness.md), [testing.md](testing.md), [app-check-native-implementation.md](app-check-native-implementation.md), [deployment-mobile.md](deployment-mobile.md) y [seguimiento-salida-de-beta-2026-11-20.md](seguimiento-salida-de-beta-2026-11-20.md).

No activar enforcement, notificaciones, programaciones, pagos ni migraciones a partir de esta lista. Registrar responsable, fecha, entorno y resultado de cada validación. Mantener la publicación bloqueada hasta disponer de evidencia y aprobación.
