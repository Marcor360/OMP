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

No hay staging remoto. Las pruebas de reglas e índices se ejecutan con `npm run test:rules` y `npm run check:indexes` en el entorno local de pruebas; no requieren despliegue. Para cambios remotos seguir la autorización por alcance en las puertas de salida.

## Cloud Functions

```bash
npm --prefix functions run lint
npm --prefix functions run build
npm --prefix functions test
npm --prefix functions-auth-gen1 run build
npm --prefix functions-auth-gen1 test
```

Hay dos codebases en `firebase.json` y `npm run deploy:functions` publica ambos:

| Codebase | Carpeta | Runtime | Contenido |
| --- | --- | --- | --- |
| `default` | `functions/` | Node 24 | Funciones Gen2 |
| `auth-gen1` | `functions-auth-gen1/` | Node 22 | `deleteUserProfileOnAuthDelete` (Auth Gen1) |

Gen1 no admite Node 24 y el runtime se define por codebase, por eso están separados. Instala antes las dependencias de ambos (`npm ci --prefix functions` y `npm ci --prefix functions-auth-gen1`).

El primer despliegue tras la separación debe incluir los dos codebases (`npm run deploy:functions`). Con `--only functions:default`, la CLI vería `deleteUserProfileOnAuthDelete` como eliminada de `default` y propondría borrarla. Después de ese primer despliegue, `--only functions:auth-gen1` publica solo el disparador.

Node 22 se retira en Gen1 el 2027-10-31. Antes de esa fecha hay que migrar a `onUserDeleted` (Gen2), hoy en versión preliminar.

La publicación remota de Functions usa el guard del script raíz, también al invocarlo mediante `npm --prefix functions run deploy`. No ejecutar una CLI directa que omita esa protección.

## Web

```bash
npm run build:web
npm run preview:web
```

Firebase Hosting esta deshabilitado para este proyecto. Subir la salida web al
host externo configurado para OMP, incluidos los archivos ocultos (`.htaccess` y
`.well-known`) y `sw.js`. Más detalle: [Carga y web instalable](web-performance.md).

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
