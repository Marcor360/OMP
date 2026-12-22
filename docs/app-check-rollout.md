# Activación de App Check

App Check hace que Firebase acepte solo peticiones de la app real. Tiene dos partes independientes:

- **Enviar tokens** (cliente): no bloquea a nadie. Se puede activar en cuanto esté configurado.
- **Exigir tokens** (*enforcement*, servidor): rechaza a todo cliente que no los envíe, incluidas las
  versiones ya instaladas de la app. Es el último paso y necesita autorización expresa.

Hoy ambas están apagadas en este repositorio. Detalle técnico:
[app-check-native-implementation.md](app-check-native-implementation.md).

## 1. Web: enviar tokens

1. En Google Cloud, proyecto `ormeprassig-public`, crear una clave de reCAPTCHA Enterprise de tipo Web
   **basada en puntuación** (no de casilla) con el dominio de la app.
2. En Firebase Console → **Security → App Check → Apps**, registrar la app Web con esa clave.
   TTL recomendado: 1 día. reCAPTCHA Enterprise incluye 10 000 evaluaciones gratuitas al mes y cobra el
   excedente; con el TTL de 1 hora se consume una evaluación cerca de cada media hora de uso.
3. Definir `EXPO_PUBLIC_FIREBASE_APPCHECK_RECAPTCHA_ENTERPRISE_SITE_KEY` al compilar la Web y publicarla.

`EXPO_PUBLIC_FIREBASE_APPCHECK_RECAPTCHA_SITE_KEY` (v3) sigue funcionando. Si ya está en producción no hay
que cambiarla de inmediato, aunque Google recomienda Enterprise.

## 2. Android: enviar tokens

1. En Play Console → **Release → App integrity → Play Integrity API**, vincular el proyecto de Cloud
   `ormeprassig-public`. Debe hacerlo un propietario del proyecto.
2. En Firebase Console → **Security → App Check → Apps**, registrar `com.marcor360.omp` con Play Integrity
   y la huella SHA-256 del certificado de firma. Con Play App Signing, es la de la **clave de firma de la
   app** que muestra Play Console, no la clave de carga: es la que llevan las instalaciones reales.
3. En EAS, definir `EXPO_PUBLIC_FIREBASE_APPCHECK_NATIVE=1` primero en `development`. Validar ahí con un
   token de depuración registrado en Firebase Console, y después en `production`.
4. Publicar primero en la pista de pruebas internas de Play. Un APK instalado fuera de Play no recibe
   `PLAY_RECOGNIZED` y, con los ajustes predeterminados, no obtiene token.

Play Integrity admite 10 000 solicitudes diarias en su nivel estándar.

## 3. Medir antes de exigir

- **Firestore:** Firebase Console → App Check muestra solicitudes verificadas, de clientes
  desactualizados, de origen desconocido e inválidas.
- **Callables:** en Cloud Logging, filtrar
  `labels."firebase-log-type"="callable-request-verification"` y revisar
  `jsonPayload.verifications.app` (`VALID`, `MISSING`, `INVALID`). Las llamadas aceptadas se registran
  con severidad `DEBUG`.

## 4. Exigir tokens

No activar mientras se cumpla cualquiera de estas condiciones:

- hay usuarios en iOS, que todavía no tiene proveedor;
- quedan instalaciones activas de versiones Android anteriores a la que envía tokens;
- las métricas muestran tráfico legítimo sin token durante la última semana.

Orden, con autorización para cada paso:

1. `ENFORCE_APPCHECK_CRITICAL_CALLABLES=true` en `functions/.env.ormeprassig-public` y desplegar Functions.
   Afecta a los callables que usan `criticalCallableOptions`: alta, edición, contraseña, desactivación y
   eliminación de usuarios; alta, edición y eliminación de eventos; lista de personas para eventos, y
   grupos de servicio.
2. Firestore, desde Firebase Console. Afecta a toda la app. Puede tardar 15 minutos en aplicarse.

Los webhooks de Stripe no usan App Check: se validan por firma.

## Reversión

- Callables: volver la bandera a `false` y desplegar.
- Firestore: desactivar enforcement en Firebase Console.
- Envío de tokens: quitar la variable del build. Las versiones instaladas siguen funcionando.

Fuentes: [reCAPTCHA Enterprise](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider),
[Play Integrity](https://firebase.google.com/docs/app-check/android/play-integrity-provider),
[enforcement](https://firebase.google.com/docs/app-check/enable-enforcement),
[métricas de Functions](https://firebase.google.com/docs/app-check/monitor-functions-metrics).
