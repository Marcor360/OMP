# Despliegue

## Validacion Local

```bash
npm run validate
```

## Firebase CLI

Usar siempre:

```bash
./node_modules/.bin/firebase --version
./node_modules/.bin/firebase login
./node_modules/.bin/firebase projects:list
```

## Firestore

Los despliegues requieren un ID explícito previamente autorizado y CI aprobado. No usar el proyecto por defecto. Consulta [las puertas de salida](release-gates.md) para producción y rollback.

```bash
OMP_DEPLOY_PROJECT="$OMP_STAGING_PROJECT" npm run deploy:rules
```

## Cloud Functions

```bash
npm --prefix functions run lint
npm --prefix functions run build
npm --prefix functions test
OMP_DEPLOY_PROJECT="$OMP_STAGING_PROJECT" npm run deploy:functions
```

## Web

```bash
npm run build:web
npm run preview:web
```

Firebase Hosting esta deshabilitado para este proyecto. Subir la salida web al
host externo configurado para OMP.

## Android

```bash
npm run android
npm run android:release
eas build --platform android
```

No usar Expo Go como validacion final de notificaciones.

## Produccion

Antes de publicar:

- Validar version.
- Verificar permisos Android.
- Confirmar variables de entorno.
- Confirmar que no hay secretos en Git.
- Probar Auth, Firestore, Functions, cache y notificaciones.
- Revisar `docs/predeploy-validation.md`.
