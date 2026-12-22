<div align="center">

# OMP Suite

### Organization, Ministry & Programs

Aplicación multiplataforma para la organización interna, administración y coordinación operativa de congregaciones.

`Web` · `Android` · `iOS` · `Expo` · `React Native` · `Firebase` · `Stripe`

**Versión actual:** `1.54.9` · **Estado:** beta avanzada en estabilización · **Última actualización:** 21 de diciembre de 2026

</div>

> [!IMPORTANT]
> OMP Suite es una herramienta tecnológica independiente. No es una aplicación oficial de JW.ORG ni está afiliada, respaldada, patrocinada o aprobada por ninguna entidad oficial de los Testigos de Jehová.

## Contenido

- [Descripción](#descripción)
- [Estado actual](#estado-actual)
- [Cambios recientes](#cambios-recientes)
- [Funciones principales](#funciones-principales)
- [Stack tecnológico](#stack-tecnológico)
- [Arquitectura y seguridad](#arquitectura-y-seguridad)
- [Modelo de datos](#modelo-de-datos)
- [Planes y facturación](#planes-y-facturación)
- [Internacionalización y mensajes de error](#internacionalización-y-mensajes-de-error)
- [Estructura del repositorio](#estructura-del-repositorio)
- [Instalación](#instalación)
- [Variables y secretos](#variables-y-secretos)
- [Comandos](#comandos)
- [Pruebas e integración continua](#pruebas-e-integración-continua)
- [Builds y despliegues](#builds-y-despliegues)
- [Versionado](#versionado)
- [Notificaciones](#notificaciones)
- [Cache y costos de Firestore](#cache-y-costos-de-firestore)
- [Estado de producción](#estado-de-producción)
- [Trabajo con agentes de IA](#trabajo-con-agentes-de-ia)
- [Documentación](#documentación)
- [Convenciones de contribución](#convenciones-de-contribución)
- [Licencia y uso](#licencia-y-uso)

## Descripción

OMP centraliza tareas que normalmente quedan repartidas entre documentos, mensajes y herramientas aisladas: usuarios, reuniones, asignaciones, limpieza, hospitalidad, predicación, territorios, notificaciones y facturación por congregación. Comparte una base de código entre Web, Android e iOS y usa Firebase como plataforma de identidad, datos y backend privilegiado.

Toda la información se administra por congregación y queda aislada mediante `congregationId`. No se permiten consultas globales salvo flujos superadministrativos explícitos y protegidos.

## Estado actual

| Dato | Valor |
| --- | --- |
| Versión (`app.json`, `package.json`) | `1.54.9` |
| Android `versionCode` | `15409` |
| iOS `buildNumber` | `1.54.9` |
| Android package / iOS bundle | `com.marcor360.omp` |
| Plataformas | Web, Android e iOS |
| Cliente | Expo SDK 57 / React Native 0.86 |
| Backend | Cloud Functions (`functions/` Node 24 Gen 2 y `functions-auth-gen1/` Node 22 Gen 1) |
| Datos y autenticación | Cloud Firestore y Firebase Authentication |
| Pagos | Stripe Billing |
| Proyecto Firebase de producción | `ormeprassig-public` (región `us-central1`) |
| CI | GitHub Actions |

`package.json`, `package-lock.json`, `app.json` y la configuración nativa Android se actualizan juntos en cada release. EAS usa números de build remotos para las tiendas.

## Cambios recientes

Fusionados en `main` (PR #36 a #45). Su estado de despliegue está en [Estado de producción](#estado-de-producción).

**Seguridad y datos de usuarios**

- Los supervisores ya no leen documentos completos de `/users`. Los selectores de personas reciben un directorio mínimo desde la Function `listUsersForCurrentCongregation`, también los encargados de módulo que antes recibían `permission-denied` (#39).
- Territorios no pide ese directorio a quien no gestiona grupos (#39).
- Al desactivar un usuario se revocan sus sesiones (`revokeRefreshTokens`), para que un token vigente no siga funcionando hasta una hora (#34).
- Los tokens push heredados se retiraron del perfil de usuario; los envíos usan solo `/users/{uid}/pushTokens`, que únicamente lee su dueño (#33).
- Push autenticado en Expo (`EXPO_PUSH_AUTH_ENABLED` + secreto `EXPO_ACCESS_TOKEN`) y App Check iniciado antes de Firestore y Functions en Web y Android, ambos desactivados por defecto (#41).

**Errores e idiomas**

- Catálogo único de errores en español e inglés, con un código estable por causa, qué pasó, por qué y cómo resolverlo. Se publica en [docs/errores.md](docs/errores.md) (#40, #42).
- Los textos visibles que seguían escritos en español dentro de las pantallas pasaron a los catálogos `es`/`en`, y una prueba detecta textos nuevos sin traducir (#44).

**Fechas, caché y rendimiento**

- La caché persistente devuelve los `Timestamp` de Firestore con sus métodos; antes, al reabrir la app, el inicio y el panel de asignaciones podían fallar (#43).
- El planificador de hospitalidad lee las fechas `AAAA-MM-DD` en hora local; antes, en México, podían correrse un día y asignar a quien salía a discursar (#43). Jest corre con la zona `America/Mexico_City` para detectar estos casos.
- Las salidas a discursar, el panel de informes y los selectores de personas dibujan las listas largas por partes (#45).
- La lista de gestión de reuniones usa caché de 60 s y se invalida después de cualquier callable de reuniones (#38).
- Recordatorios de facturación con fecha real, fin de gracia y restricción, en hora de México (#36).
- El hermano que sale a discursar ve sus propias salidas en el inicio (#35).

**Build y backend**

- El disparador Auth de primera generación vive en `functions-auth-gen1/` con Node 22, porque Gen 1 no admite Node 24 (#39).
- Android release con R8: minificación, reducción de recursos y optimización (`plugins/withAndroidR8Optimization.js`).
- Tipos de rutas con `Href` y sin `any` ni casts dobles (#44).

Las versiones anteriores se resumen en [Historial](#historial).

## Funciones principales

### Usuarios y congregaciones

- inicio de sesión, rutas protegidas y bloqueo por inactividad;
- perfiles, estados y pertenencia a congregación;
- creación, actualización, desactivación (con revocación de sesiones) y eliminación mediante Cloud Functions;
- roles técnicos `admin`, `supervisor` y `user`, separados de los privilegios organizativos;
- permisos por departamento y responsabilidad (encargado o auxiliar);
- directorio mínimo de personas para supervisores;
- límite de usuarios activos según el plan, comprobado en la misma transacción que activa el perfil.

### Reuniones y asignaciones

- reuniones entre semana, de fin de semana y otros eventos;
- borradores, publicación y administración protegida;
- asignaciones vinculadas a reuniones o independientes;
- filtros por fecha, categoría, subtipo, persona, estado y congregación;
- salidas a discursar con detección de conflictos en el servidor;
- tarjeta **Estado de la planificación** con conteos de las próximas 4 semanas (sin nombres).

### Hospitalidad, micrófonos y lectores

1. En **Usuarios**, un administrador marca en **Participación autorizada** las funciones de cada hermano. La lectura de La Atalaya y la del estudio bíblico entre semana se autorizan por separado. Los puestos de hospitalidad y las salidas a discursar exigen además el nombramiento de anciano o siervo ministerial.
2. El administrador elige un máximo mensual o **Solo la próxima asignación**. Publicar la lista o confirmar una salida consume esa oportunidad.
3. En el planificador, el encargado elige hermanos manualmente y pulsa **Completar puestos vacíos**. Un motor local y determinista conserva las selecciones y prioriza a quien tiene menos participaciones ese mes; no usa servicios de IA.
4. Antes de publicar, el encargado revisa las vacantes y su explicación. El servidor vuelve a comprobar la elegibilidad al publicar.

Reglas del planificador:

- Un lector queda excluido de micrófonos y el presidente de los demás puestos operativos.
- Una salida a discursar bloquea al hermano para toda la reunión de fin de semana de esa semana. El servidor lo valida al programar la salida, al guardar la reunión y al publicar la lista.
- Limpieza se organiza por grupo y nunca genera conflicto con otras listas.
- Los borradores tienen versión (`draftRevision`): si otro encargado guardó antes, el guardado se rechaza y se muestran sus cambios.
- Las selecciones pendientes se guardan en el dispositivo y se recuperan al volver a abrir la lista.

### Limpieza

- grupos estándar o familiares con integrantes de la misma congregación;
- programa por rango de reuniones con reparto de puestos vacíos entre grupos activos;
- borradores, publicación transaccional y sincronización;
- tarjeta de próximas responsabilidades personales.

### Predicación y territorios

- informes mensuales según permisos y horas para pioneros;
- panel de enviados, faltantes, horas, estudios y cursos, con exportación CSV;
- contador personal local, separado de los informes remotos;
- catálogo, edición y asignación mensual de territorios y grupos.

### Inicio, eventos y organización

- resumen por congregación (`dashboardSummary`) y accesos solo a las áreas que el usuario gestiona;
- próximas reuniones, asignaciones pendientes y salidas propias;
- eventos, grupos de servicio y avisos internos;
- organigrama generado desde las asignaciones de servicio;
- aviso de periodo de gracia o restricción por pago para quien gestiona o paga.

### Configuración

- tema claro, oscuro o del sistema;
- seis idiomas;
- bloqueo por inactividad y autenticación biométrica;
- cierre de sesión con limpieza del estado local sensible.

## Stack tecnológico

### Aplicación

| Tecnología | Versión |
| --- | --- |
| Expo | SDK `57` (`~57.0.34`) |
| React | `19.2.3` |
| React Native | `0.86.3` |
| React Native Web | `~0.21.0` |
| Expo Router | `~57.0.32` |
| TypeScript | `~6.0.3` (`strict`) |
| Firebase Web SDK | `^13.5.0` |
| NativeWind / Tailwind CSS | `^4.2.6` / `^3.4.17` |
| React Navigation | `^7.3.18` |
| Reanimated | `4.5.1` |
| AsyncStorage | `2.2.0` |

Están activados `typedRoutes` y React Compiler. El estado global usa React Context (`src/context`); no hay Redux, Zustand ni React Query.

### Backend

| Codebase | Runtime | Dependencias principales |
| --- | --- | --- |
| `functions/` (`default`) | Node 24, Gen 2 | `firebase-functions ^7.3.2`, `firebase-admin ^14.2.0`, `stripe ^23.1.0`, `expo-server-sdk ^8.0.0` |
| `functions-auth-gen1/` (`auth-gen1`) | Node 22, Gen 1 | `firebase-functions ^7.3.2`, `firebase-admin ^14.2.0` |

### Infraestructura

Firebase Authentication, Cloud Firestore, Cloud Functions, Firebase Admin Messaging, Expo Notifications, Stripe (Checkout, Customer Portal y Webhooks), App Check (Web y Android, opcional), EAS Build, GitHub Actions y emuladores de Firebase para pruebas.

## Arquitectura y seguridad

```text
Expo Router (app/)
        ↓
Pantallas, componentes, contextos y hooks (src/)
        ↓
Servicios, repositorios y cache (src/services)
        ↓
Firebase SDK / Callable Functions
        ↓
Firestore Rules y Cloud Functions   ← control real de acceso
        ↓
Authentication / Firestore / Stripe / Push
```

### Principios

1. La interfaz controla visibilidad y experiencia, pero no es la defensa definitiva.
2. Firestore Rules y Cloud Functions validan identidad, congregación, rol y permiso.
3. `/users/{uid}` es la fuente real de rol, estado activo y congregación.
4. Los privilegios organizativos (anciano, siervo, precursor) no conceden roles técnicos.
5. Los auxiliares de departamento no reciben acceso global.
6. Las operaciones sensibles de usuarios, reuniones, billing y notificaciones se ejecutan en el backend.
7. `dashboardSummary` es de solo lectura para clientes y `/system` no es escribible desde el cliente.
8. Los tokens push pertenecen al usuario autenticado y solo él los lee.
9. Los usuarios no pueden cambiar por sí mismos `role`, `isActive` ni `congregationId`.
10. Los supervisores ven de otros usuarios solo el directorio mínimo que devuelve el backend.

### App Check

El cliente puede enviar tokens desde Web (reCAPTCHA Enterprise o v3) y Android (Play Integrity, opcional por build con `EXPO_PUBLIC_FIREBASE_APPCHECK_NATIVE=1`). iOS aún no tiene proveedor. Los callables críticos comparten la bandera `ENFORCE_APPCHECK_CRITICAL_CALLABLES`, que permanece en `false` hasta completar [app-check-rollout.md](docs/app-check-rollout.md).

## Modelo de datos

```text
/users/{uid}
/users/{uid}/pushTokens/{tokenDocId}
/congregations/{congregationId}
/congregations/{congregationId}/persons/{personId}
/congregations/{congregationId}/meetings/{meetingId}
/congregations/{congregationId}/meetings/{meetingId}/assignments/{assignmentId}
/congregations/{congregationId}/assignments/{assignmentId}
/congregations/{congregationId}/cleaningGroups/{groupId}
/congregations/{congregationId}/cleaningSchedules/{scheduleId}
/congregations/{congregationId}/hospitalitySchedules/{scheduleId}
/congregations/{congregationId}/hospitalitySchedules/{scheduleId}/items/{itemId}
/congregations/{congregationId}/hospitalityPlanningLocks/{lockId}
/congregations/{congregationId}/outgoingTalks/{outgoingTalkId}
/congregations/{congregationId}/changeLogs/{changeLogId}
/congregations/{congregationId}/notifications/{notificationId}
/congregations/{congregationId}/preachingReports/{monthId}/submissions/{userId}
/dashboardSummary/{congregationId}
/system/{docId}
```

Las reglas fuente viven en `rules_src/` y se combinan con `npm run build:rules` en `firestore.rules`, que no debe editarse a mano. Los índices están en `firestore.indexes.json`.

## Planes y facturación

Los planes limitan usuarios activos, no funciones.

| Plan | Usuarios activos | Precio mensual configurado |
| --- | ---: | ---: |
| `OMP 100` (`omp_80`) | 100 | 70 MXN |
| `OMP 170` (`omp_150`) | 170 | 120 MXN |
| `OMP 270` (`omp_250`) | 270 | 200 MXN |

- La facturación pertenece a la congregación, no al usuario.
- El backend valida capacidad y permisos; el webhook de Stripe sincroniza el estado real del pago.
- Estados: `active`, `trialing`, `past_due`, `payment_action_required`, `unpaid`, `canceled`, `incomplete`, `exempt` y `disabled`.
- Cobro el día 1 de cada mes, 5 días de gracia, historial de 365 días. Los recordatorios usan la hora de `America/Mexico_City`.
- Desactivar un usuario libera su lugar; los límites no bloquean la lectura del historial.

Los precios y comisiones deben verificarse antes de cada publicación comercial. Detalle en [billing-and-subscriptions.md](docs/billing-and-subscriptions.md).

## Internacionalización y mensajes de error

Idiomas: español (`es`), inglés (`en`), francés (`fr`), árabe (`ar`), hindi (`hi`) y chino mandarín (`zh`).

- Español e inglés son completos; los demás son parciales y usan el inglés como respaldo.
- `AppTranslationKey` se deriva del locale español: una clave literal inexistente falla en el typecheck.
- Una prueba detecta textos visibles nuevos escritos directamente en las pantallas.

Los errores de Cloud Functions, servicios y el SDK de Firebase pasan por un catálogo único (`src/utils/errors/error-catalog.ts`) con código estable, causa y solución en ambos idiomas. [docs/errores.md](docs/errores.md) se genera con `npm run docs:errors`, y una prueba falla si el documento no está al día.

## Estructura del repositorio

```text
app/                       Rutas de Expo Router
  (auth)/                  Rutas públicas
  (protected)/             Rutas autenticadas
  (protected)/(tabs)/      Pestañas principales
src/
  components/              Componentes reutilizables (common/, layout/, cards/, forms/…)
  config/                  Configuración de Firebase
  context/                 Estado transversal (auth, user, theme, toast, app-lock)
  features/                Funciones verticales (notificaciones)
  hooks/                   Hooks compartidos
  i18n/                    Resolución y locales
  lib/firebase/            Inicialización, refs y errores de Firebase
  modules/                 Dominios: assignments, cleaning, events, field-service, organization
  screens/                 Pantallas principales
  services/                Servicios, repositorios y cache
  styles/                  Tema y colores
  types/                   Tipos y DTO
  utils/                   Utilidades puras (fechas, permisos, errores, validación, logger)
functions/                 Cloud Functions Gen 2 (Node 24)
functions-auth-gen1/       Disparador Auth Gen 1 (Node 22)
rules_src/                 Fuentes modulares de reglas
firestore-rules/           Pruebas de reglas
e2e/                       Pruebas Playwright
plugins/                   Config plugins de Expo (R8 en Android)
scripts/                   CI, auditorías, migraciones, despliegue y documentación generada
docs/                      Documentación técnica
.github/                   Workflows de CI, instrucciones y skills para agentes
.claude/                   Skills y comandos de Claude Code
firestore.rules            Reglas generadas
firestore.indexes.json     Índices de Firestore
firebase.json              Emuladores, codebases de Functions y Firestore
eas.json                   Perfiles de EAS
```

La carpeta `android/` se genera con prebuild y no se versiona.

## Instalación

### Requisitos

- Node.js 24.12 o superior dentro de la rama 24;
- npm;
- Java 21 para el emulador de Firestore y builds Android;
- Android Studio/SDK para compilación Android local;
- cuenta Expo/EAS para builds remotos;
- Xcode y macOS para builds iOS locales.

Firebase CLI viene como dependencia de desarrollo (`firebase-tools`); no hace falta instalarlo global.

### Dependencias

```bash
npm ci
npm ci --prefix functions
npm ci --prefix functions-auth-gen1
```

### Desarrollo

```bash
npm start
npm run web
npm run android
npm run ios
```

Expo Go no sirve como validación final de notificaciones push: usa un development build o un release.

## Variables y secretos

### Cliente Expo (`.env`, basado en `.env.example`)

```dotenv
EXPO_PUBLIC_FIREBASE_API_KEY=
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=
EXPO_PUBLIC_FIREBASE_PROJECT_ID=
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
EXPO_PUBLIC_FIREBASE_APP_ID=
EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID=
EXPO_PUBLIC_FIREBASE_APPCHECK_RECAPTCHA_ENTERPRISE_SITE_KEY=
EXPO_PUBLIC_FIREBASE_APPCHECK_RECAPTCHA_SITE_KEY=
EXPO_PUBLIC_FIREBASE_APPCHECK_NATIVE=
```

Todo lo que empieza con `EXPO_PUBLIC_` queda dentro del bundle: nunca pongas secretos ahí. En EAS, `GOOGLE_SERVICES_JSON` se entrega como variable de tipo archivo; `google-services.json` no se versiona.

### Cloud Functions

Secretos (Firebase Secrets):

```text
STRIPE_SECRET_KEY
STRIPE_WEBHOOK_SECRET
EXPO_ACCESS_TOKEN        solo si EXPO_PUSH_AUTH_ENABLED=true
```

Parámetros no secretos (`functions/.env`, basado en `functions/.env.example`):

```text
STRIPE_PRICE_OMP_80 / STRIPE_PRICE_OMP_150 / STRIPE_PRICE_OMP_250
APP_BILLING_RETURN_URL
EXPO_PUSH_AUTH_ENABLED=false
ENFORCE_APPCHECK_CRITICAL_CALLABLES=false
```

Nunca confirmes `.env`, keystores, certificados, credenciales ni logs.

## Comandos

### Aplicación

| Comando | Acción |
| --- | --- |
| `npm start` · `npm run web` · `npm run android` · `npm run ios` | Desarrollo |
| `npm run android:release` | Variante release de Android |
| `npm run build:web` / `npm run preview:web` | Exporta Web a `dist/` y lo sirve como SPA |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript sin emitir archivos |
| `npm test` · `npm run test:watch` · `npm run test:coverage` | Jest |
| `npm run test:e2e` · `npm run test:e2e:ui` | Playwright con emuladores `demo-omp` |
| `npm run docs:errors` | Regenera `docs/errores.md` desde el catálogo |
| `npm run validate` | Validación integral |
| `npm run quality:check` | Suite completa de calidad (`scripts/quality-checks.sh`) |

### Firestore y despliegue

| Comando | Acción |
| --- | --- |
| `npm run build:rules` / `npm run check:rules` | Genera o verifica `firestore.rules` |
| `npm run test:rules` | Pruebas de reglas con el emulador |
| `npm run check:indexes` | Valida índices `collectionGroup` |
| `npm run deploy:functions` | Despliega los dos codebases de Functions |
| `npm run deploy:rules` | Despliega reglas e índices |
| `npm run deploy:all` | Reglas, índices y Functions |

### Functions

| Comando | Acción |
| --- | --- |
| `npm --prefix functions run lint` · `run build` · `test -- --runInBand` | Backend Gen 2 |
| `npm --prefix functions-auth-gen1 run build` · `test` | Disparador Auth Gen 1 |
| `npm --prefix functions run serve` · `run logs` | Emulador y logs |

## Pruebas e integración continua

Validación local recomendada:

```bash
npm run validate
npm run test:rules
npm run build:web
```

`npm run validate` ejecuta índices, lint, typecheck y Jest de la app; lint, build y pruebas de Functions; build y pruebas del disparador Gen 1, y Expo Doctor.

Al 21 de diciembre de 2026, sobre `main`:

| Suite | Resultado |
| --- | --- |
| App (Jest) | 615 pruebas en 85 suites |
| Functions | 398 pruebas (40 más corren solo con emulador, en CI) |
| Functions Auth Gen 1 | 4 pruebas |
| Reglas de Firestore | 195 pruebas |

GitHub Actions:

- **CI** (`ci.yml`, cada PR y push):
  - App: pruebas de seguridad de despliegue, lint, typecheck, Jest, compatibilidad Expo, Expo Doctor y build web;
  - Functions: lint, build y pruebas;
  - Firestore Rules: reglas generadas, índices y pruebas en el emulador;
  - Commitlint: mensajes en formato Conventional Commits.
- **Integration and browser QA** (`integration.yml`): suites de Functions con emulador y Playwright en Chromium con Auth, Firestore y Functions emulados.
- **Android build with native App Check**: verifica que Play Integrity quede enlazado.
- **Expo dependency update candidate** y **Security dependency remediation candidate**: generan y validan candidatos de actualización sin aplicarlos automáticamente.

Un PR solo se fusiona con todos los trabajos en verde.

## Builds y despliegues

### Orden de despliegue

1. **Functions** (`deploy:functions`), antes que la app y la web: los selectores de personas de los supervisores dependen de `listUsersForCurrentCongregation`.
2. **App y web**: builds EAS y export web.
3. **Reglas** (`deploy:rules`), al final y solo cuando los supervisores ya actualizaron la app: las reglas nuevas dejan de permitirles leer `/users` completo, que las versiones anteriores todavía necesitan.

El script de despliegue nunca usa el proyecto activo del CLI. Exige el proyecto explícito y, para producción, una aprobación explícita:

```bash
OMP_DEPLOY_PROJECT=ormeprassig-public OMP_ALLOW_PRODUCTION_DEPLOY=1 npm run deploy:functions
```

Antes de desplegar Functions instala las dependencias de ambos codebases (`npm ci --prefix functions` y `npm ci --prefix functions-auth-gen1`).

### Android AAB local

```powershell
npx expo prebuild --platform android
cd android
.\gradlew.bat clean
.\gradlew.bat bundleRelease
```

Salida: `android/app/build/outputs/bundle/release/app-release.aab`. La firma release usa las propiedades `MYAPP_UPLOAD_*` del `gradle.properties` personal; sin ellas Gradle firma con debug y ese artefacto no debe publicarse.

### EAS

```bash
npx eas-cli@latest build --platform android --profile production
npx eas-cli@latest build --platform ios --profile production
npx eas-cli@latest submit --platform android --latest --profile production
```

Perfiles: `development` (development client, interno), `preview` (interno, APK Android) y `production` (tiendas, incremento remoto). `eas.json` usa `appVersionSource: remote`; confirma el número que asignará EAS antes de publicar.

### Web

```bash
npm run build:web
npm run preview:web
```

El resultado queda en `dist/`. Firebase Hosting no está configurado: la web se publica en el hosting externo del proyecto.

## Versionado

SemVer (`MAJOR.MINOR.PATCH`). En cada release se actualizan juntos:

```text
package.json / package-lock.json:   1.54.9
app.json → expo.version:            1.54.9
app.json → ios.buildNumber:         1.54.9
app.json → android.versionCode:     15409
```

Cambiar versión o permisos de Android obliga a regenerar el AAB. Los permisos Android permitidos son `VIBRATE` y `POST_NOTIFICATIONS`.

### Historial

- **1.54.x**: planificador de participación con motor local, borradores con versión, publicación transaccional, cupo de usuarios activos en transacción, tarjeta de planificación, salidas propias y los cambios de [Cambios recientes](#cambios-recientes).
- **1.54.0**: validación de redirecciones internas y metadatos de versión sincronizados.
- **1.50.0**: Expo SDK 57 y React Native 0.86, aislamiento de respuestas asíncronas por usuario y congregación, validación temprana de la configuración de Firebase y reglas que validan la estructura antes que los permisos.

Notas anteriores en [docs/releases](docs/releases).

## Notificaciones

OMP combina notificaciones internas en Firestore, tokens en `/users/{uid}/pushTokens`, Expo Notifications en el cliente y Expo Server SDK con Firebase Admin Messaging en el backend.

- solicitar permiso después de explicar su utilidad;
- segmentar siempre por congregación y nunca notificar a otra;
- desactivar los tokens que respondan `DeviceNotRegistered`;
- mantener los canales de Android;
- probar en development build o release sobre dispositivos físicos.

El push autenticado de Expo se activa siguiendo [push-security-rollout.md](docs/push-security-rollout.md).

## Cache y costos de Firestore

- cache-first con capas en memoria, sesión y AsyncStorage (`src/services/repositories`); la capa persistente restaura los `Timestamp`;
- `onSnapshot` solo cuando hace falta tiempo real, sin listeners duplicados y con limpieza al desmontar;
- guardas single-flight para solicitudes simultáneas;
- invalidación de cache después de crear, editar, publicar o borrar;
- `dashboardSummary` en lugar de colecciones completas;
- filtro por `congregationId` en todas las consultas.

Detalle en [cache-strategy.md](docs/cache-strategy.md).

## Estado de producción

La aplicación está en beta avanzada. El código contiene flujos productivos, pero una publicación amplia requiere evidencia operativa adicional.

### Despliegue de los cambios recientes

| Paso | Estado al 21 de diciembre de 2026 |
| --- | --- |
| 1. Functions (`functions` y `functions-auth-gen1`) | ✅ Desplegadas en `ormeprassig-public`: 80 funciones actualizadas, ninguna eliminada |
| 2. App (EAS) y web | ⏳ Pendiente |
| 3. Reglas e índices (`deploy:rules`) | ✅ Desplegados en `ormeprassig-public` |

Con las reglas nuevas, los supervisores ya no leen `/users` completo. Las versiones de la app anteriores al PR #39 no pueden cargar sus selectores de personas hasta actualizarse.

### Antes de cada release

- [ ] confirmar versión y números de build;
- [ ] ejecutar `npm run validate` y `npm run test:rules`;
- [ ] generar y revisar el build web;
- [ ] generar AAB/IPA con firma de producción;
- [ ] probar Android, iOS y Web con cada rol (admin, supervisor, user);
- [ ] probar notificaciones en dispositivos físicos;
- [ ] verificar Stripe Checkout, Portal y Webhook en el ambiente correcto;
- [ ] revisar Rules, índices y permisos;
- [ ] comprobar que no se incluyan secretos ni artefactos generados.

### Riesgos y trabajo pendiente

- QA físico completo de push en Android e iOS;
- validación end-to-end de billing en cada ambiente;
- App Check nativo en iOS y activación del enforcement;
- observabilidad centralizada y alertas;
- estrategia de backups y restauración probada;
- auditorías periódicas de Firestore Rules;
- más pruebas de navegación y componentes visuales.

## Trabajo con agentes de IA

- [AGENTS.md](AGENTS.md) es la fuente de verdad para cualquier agente: dominio, seguridad, roles, costos y formato de reporte de cambios.
- [CLAUDE.md](CLAUDE.md) complementa AGENTS.md para Claude Code con stack, mapa de carpetas y comandos.
- `.claude/skills/` contiene skills del proyecto (revisión de lógica, plan previo, TypeScript y React Native, rendimiento, UI, depuración, contratos de datos, pruebas, seguridad, Git) y `.claude/commands/` los comandos `/revisar`, `/qa`, `/fix` y `/plan`.
- `.github/skills/` contiene las revisiones `omp-*` de calidad, arquitectura, seguridad de Firebase y Playwright.

## Documentación

| Documento | Tema |
| --- | --- |
| [architecture.md](docs/architecture.md) | Arquitectura general |
| [Documentacion_Tecnica.md](docs/Documentacion_Tecnica.md) | Documentación técnica y arquitectura |
| [permissions-model.md](docs/permissions-model.md) | Modelo de permisos |
| [permissions-matrix.md](docs/permissions-matrix.md) | Matriz de acceso |
| [firestore-security.md](docs/firestore-security.md) | Seguridad de Firestore |
| [errores.md](docs/errores.md) | Catálogo de errores (generado) |
| [billing-and-subscriptions.md](docs/billing-and-subscriptions.md) | Billing y Stripe |
| [congregation-plans.md](docs/congregation-plans.md) | Planes y límites |
| [deployment.md](docs/deployment.md) | Despliegue general |
| [deployment-mobile.md](docs/deployment-mobile.md) | Builds móviles |
| [predeploy-validation.md](docs/predeploy-validation.md) | Checklist previo al despliegue |
| [release-gates.md](docs/release-gates.md) | Criterios para publicar |
| [notifications.md](docs/notifications.md) | Arquitectura de notificaciones |
| [push-security-rollout.md](docs/push-security-rollout.md) | Activación del push autenticado |
| [qa-notifications.md](docs/qa-notifications.md) | QA de push |
| [qa-mobile-navigation.md](docs/qa-mobile-navigation.md) | QA móvil |
| [app-check-rollout.md](docs/app-check-rollout.md) | Despliegue de App Check |
| [app-check-native-implementation.md](docs/app-check-native-implementation.md) | Atestación nativa de App Check |
| [cache-strategy.md](docs/cache-strategy.md) | Estrategia de cache |
| [testing.md](docs/testing.md) | Estrategia de pruebas |
| [ci-integration.md](docs/ci-integration.md) | Integración continua |
| [observability.md](docs/observability.md) | Observabilidad |
| [operational-readiness.md](docs/operational-readiness.md) | Preparación operativa |
| [ux-guidelines.md](docs/ux-guidelines.md) | Guías de interfaz |
| [smart-assignment-planner.md](docs/smart-assignment-planner.md) | Motor del planificador y vacantes |
| [hospitality-publication-notices.md](docs/hospitality-publication-notices.md) | Avisos al publicar hospitalidad |
| [cleaning-consolidation-plan.md](docs/cleaning-consolidation-plan.md) | Consolidación de grupos de limpieza |
| [refactor-plan.md](docs/refactor-plan.md) | Plan técnico de refactorización |
| [react-compiler-warnings.md](docs/react-compiler-warnings.md) | Advertencias de React Compiler |
| [expo-compatibility-update.md](docs/expo-compatibility-update.md) | Actualización controlada de Expo |
| [dependency-audit-2026-12-21.md](docs/dependency-audit-2026-12-21.md) | Auditoría de dependencias |
| [security-dependency-remediation.md](docs/security-dependency-remediation.md) | Remediación de dependencias |
| [private-use-policy.md](docs/private-use-policy.md) | Política de uso privado |

Las auditorías y seguimientos fechados (`auditoria-*`, `seguimiento-*`, `revision-*`, `validacion-*`) quedan en `docs/` como registro histórico.

## Convenciones de contribución

- Conventional Commits, validados por commitlint en cada commit (`tipo(alcance): resumen`);
- cambios pequeños y enfocados, sin mezclar migraciones, seguridad y cambios visuales;
- no editar `firestore.rules` directamente;
- acompañar cambios de autorización con pruebas;
- textos visibles siempre por i18n;
- actualizar documentación y versión cuando corresponda;
- no confirmar `.env`, certificados, keystores, credenciales, logs ni builds.

```text
feat(cleaning): add schedule filters
fix(i18n): add missing translation keys
test(functions): cover meeting cleanup
docs(readme): refresh release information
```

## Licencia y uso

La visibilidad del repositorio no concede por sí sola una licencia de uso, redistribución, reventa o publicación de aplicaciones derivadas. Mientras no exista un archivo `LICENSE` explícito, todos los derechos permanecen reservados.

OMP Suite debe presentarse siempre como una herramienta independiente y nunca como una aplicación oficial o afiliada a JW.ORG.
