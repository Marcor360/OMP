# App Check por plataforma

## Arquitectura

OMP usa el SDK JavaScript de Firebase en Web, Android e iOS. `src/lib/firebase/app.ts` llama a
`startAppCheck(app)` antes de crear Auth, Firestore y Functions, para que ninguna petición inicial salga
sin token. Si no hay configuración, no hace nada.

| Plataforma | Atestación | Se activa con | Estado |
| --- | --- | --- | --- |
| Web | reCAPTCHA Enterprise (o v3) | site key pública en el build | Listo, apagado |
| Android | Play Integrity | `EXPO_PUBLIC_FIREBASE_APPCHECK_NATIVE=1` en el build | Listo, apagado; falta validarlo en un dispositivo |
| iOS | — | — | Sin proveedor |

## Android

`@react-native-firebase/app-check` obtiene la atestación y Firebase emite el token.
`play-integrity-provider.android.ts` lo entrega al SDK JavaScript mediante `CustomProvider`, por lo que
Firestore y Functions lo adjuntan sin migrar ninguna consulta. No hace falta un backend propio: el
token lo firma Firebase, no OMP.

- Sin la bandera, `react-native.config.js` no enlaza código nativo de React Native Firebase.
- La app nativa lee `google-services.json`; debe ser del mismo proyecto que las variables
  `EXPO_PUBLIC_FIREBASE_*`. `app.config.ts` lo valida en EAS.
- En desarrollo usa el proveedor `debug`. Su token aparece con
  `adb logcat | grep DebugAppCheckProvider` y se registra en Firebase Console. Nunca se versiona.
- Una atestación que no responde se abandona a los 10 segundos; la petición continúa sin token válido.
- El workflow `native-app-check-build.yml` comprueba que el módulo compila.

## Por qué iOS queda fuera

El SDK de Firebase para Apple que usa esta versión de React Native Firebase (13.x) se distribuye solo por
Swift Package Manager y exige frameworks dinámicos. Eso cambia cómo se compila toda la app de iOS y
necesita un Mac o EAS, `GoogleService-Info.plist`, App Attest y un iPhone para validarlo. Mientras haya
usuarios en iOS, activar enforcement los bloquearía.

App Check complementa Auth y Firestore Rules. No sustituye los controles por `congregationId`, rol,
permisos ni pagos.

Fuentes: [React Native Firebase](https://rnfirebase.io/app-check/usage),
[compatibilidad del SDK JavaScript](https://firebase.google.com/docs/web/environments-js-sdk).
