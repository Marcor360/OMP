# Despliegue Android/iOS

OMP usa Expo. Para builds reales se recomienda EAS Build con Firebase configurado por ambiente.

## Variables de entorno (obligatorio)

Las `EXPO_PUBLIC_FIREBASE_*` viven en `.env` local, que esta en `.gitignore` y
por lo tanto **no se sube a EAS Build**. La política vigente no permite crear un proyecto staging. El perfil preview conserva su protección contra el uso accidental de producción, por lo que no se utiliza mientras no exista un destino independiente expresamente autorizado. No copiar variables de producción a preview ni desactivar este guard para forzar una build.

Para desarrollo y CI, utilizar emuladores locales `demo-omp` con datos sintéticos. El perfil production exige el ID declarado de producción, las seis variables públicas completas y no admite emuladores. El archivo GOOGLE_SERVICES_JSON de Android debe pertenecer al proyecto y es obligatorio para production Android; iOS no requiere ese archivo de Android. No versionar archivos ni credenciales. Consultar las variables ya existentes sin publicar sus valores:

```bash
eas env:list --environment production
```

Una build de producción requiere revisión y aprobación; su distribución y cualquier prueba que escriba en producción se autorizan por separado.

## Android

1. Instalar EAS CLI y autenticar:
   ```bash
   npm install -g eas-cli
   eas login
   ```
2. Verificar `app.json` y credenciales Android.
3. Crear build:
   ```bash
   eas build --platform android
   ```
4. Probar en dispositivo fisico antes de distribuir, especialmente Auth, Firestore, Functions y notificaciones.

## iOS

1. Requiere cuenta Apple Developer.
2. Crear build:
   ```bash
   eas build --platform ios
   ```
3. Validar permisos de notificaciones y certificados APNs.

## Firebase antes de publicar

Consultar primero [las puertas de salida](release-gates.md). Usar Firebase CLI bloqueada por el lockfile y el guard de despliegue del repositorio. No ejecutar despliegues desde este documento ni instalar una versión no fijada de la CLI.

Validar App Check en las tres plataformas antes de exigir tokens. No activar enforcement como parte de una build.
