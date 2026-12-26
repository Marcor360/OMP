<div align="center">

# OMP Suite

### Organization, Ministry & Programs

Aplicación multiplataforma para la organización interna, administración y coordinación operativa de congregaciones.

`Web` · `Android` · `iOS` · `Expo` · `React Native` · `Firebase` · `Stripe`

**Versión actual:** `1.56.0`

**Estado:** beta avanzada en estabilización

**Última actualización:** 21 de diciembre de 2026

</div>

> [!IMPORTANT]
> OMP Suite es una herramienta tecnológica independiente. No es una aplicación oficial de JW.ORG ni está afiliada, respaldada, patrocinada o aprobada por ninguna entidad oficial de los Testigos de Jehová.

## Contenido

- [Descripción](#descripción)
- [Estado actual](#estado-actual)
- [Funciones principales](#funciones-principales)
- [Stack tecnológico](#stack-tecnológico)
- [Arquitectura y seguridad](#arquitectura-y-seguridad)
- [Modelo de datos](#modelo-de-datos)
- [Planes y facturación](#planes-y-facturación)
- [Internacionalización](#internacionalización)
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
- [Documentación](#documentación)
- [Licencia y uso](#licencia-y-uso)

## Descripción

OMP centraliza tareas que normalmente quedan repartidas entre documentos, mensajes y herramientas aisladas. La aplicación comparte una base de código entre Web, Android e iOS y usa Firebase como plataforma de identidad, datos y backend privilegiado.

El producto administra información por congregación. Toda operación congregacional debe quedar aislada mediante `congregationId`; no se permiten consultas globales salvo flujos superadministrativos explícitos y protegidos.

## Estado actual

| Dato | Valor |
| --- | --- |
| Nombre | OMP Suite |
| Versión en el repositorio | `1.56.0` |
| Android `versionCode` | `15600` |
| iOS `buildNumber` | `1.56.0` |
| Referencia de release EAS | Android `15400` · iOS `1.54.0` |
| Android package | `com.marcor360.omp` |
| iOS bundle identifier | `com.marcor360.omp` |
| Plataformas | Web, Android e iOS |
| Estado | Beta avanzada |
| Cliente | Expo / React Native |
| Backend | Firebase Cloud Functions |
| Base de datos | Cloud Firestore |
| Autenticación | Firebase Authentication |
| Pagos | Stripe Billing |
| CI | GitHub Actions |

La versión visible proviene de `app.json → expo.version`. `package.json`, `package-lock.json`, `app.json` y la configuración nativa Android deben actualizarse juntos en cada release. EAS usa números remotos para builds de tienda.

### Cambios recientes (21 de diciembre de 2026, sin desplegar)

Todo lo siguiente está fusionado en `main` con CI verde. **Nada se ha desplegado todavía** en Firebase; ver [Pendiente de despliegue](#pendiente-de-despliegue).

**Planificación y conflictos**

- El planificador de hospitalidad usa un motor local y determinista de cobertura máxima (`src/modules/assignments/utils/planning-match.ts`, flujo con capacidades por persona, mes y reunión), sin APIs de IA, tokens ni suscripciones. Explica cada puesto que queda vacío (`vacancy-diagnostics.ts`) y por qué propuso a cada persona (`choice-explanations.ts`). El prototipo duplicado del PR #17 se retiró (#19).
- Publicar listas de hospitalidad y de limpieza comprueba el solapamiento dentro de la misma transacción: dos publicaciones simultáneas ya no pueden quedar activas a la vez (#20). La consulta usa `endDate` y nuevos índices (#22).
- **Regla de conflicto entre listas:** limpieza nunca genera conflicto, porque se hace por grupo. El único cruce que importa es la salida a discursar contra **cualquier** asignación de la reunión de fin de semana de esa semana, incluido quien preside. Se valida en los dos sentidos y en el servidor (#28).
- Los borradores de hospitalidad tienen versión (`draftRevision`). Si otro encargado guardó antes, el guardado se rechaza y la app recarga su versión en lugar de sobrescribirla (#31).

**Paneles**

- El inicio muestra accesos solo a las áreas que el usuario puede gestionar (`getWorkspaceAreas`); el auxiliar de hospitalidad ve "Solo borradores" (#26).
- La tarjeta **Estado de la planificación** (administración de reuniones o asignaciones) muestra, para los próximos 28 días, reuniones sin publicar, listas de hospitalidad en borrador, puestos sin asignar y conflictos con discursos fuera. Solo devuelve conteos, sin nombres (`getPlanningHealthByManager`) (#32).
- El hermano que sale a discursar ve sus propias salidas en el inicio. Las reglas le permiten leer solo las suyas (#35).
- Aviso global cuando la congregación está en periodo de gracia o restringida por pago, solo para quien gestiona o paga (#30).

**Seguridad y mantenimiento**

- Un administrador de una congregación ya no puede borrar personas ni asignaciones independientes de otra (#21, 95 pruebas de aislamiento).
- Búsqueda de personas unificada e insensible a acentos (`SearchField`, `person-search.ts`) (#27).
- Firebase Web SDK 13.5.0 (corrige avisos altos de `@grpc/grpc-js`) y `semver` de Functions (#23, #25). Detalle en [dependency-audit-2026-12-21.md](docs/dependency-audit-2026-12-21.md).
- Pushes con prioridad alta y limpieza de código muerto (#24).

Desde la versión `1.54.9`, el plan básico admite 100 usuarios activos, el intermedio 170 y el completo 270. Al crear o reactivar un usuario, Firestore comprueba el cupo dentro de la misma transacción que activa el perfil. El planificador también recupera las selecciones locales al volver a abrir una lista.

Desde la versión `1.54.7`, el panel de eventos conserva la última lista cargada si falla una actualización y permite reintentar. Al cambiar de cuenta o congregación, la pantalla descarta la lista anterior.

La versión `1.54.8` incorpora el planificador de participación, probado localmente con el emulador de Firestore. Quedan pendientes el despliegue de la app, Functions y reglas de Firestore, y la comprobación en dispositivos.

### Novedades de la versión 1.54.0

- se endureció la validación de redirecciones hacia rutas internas protegidas;
- se retiró un efecto de inicio sin acciones;
- se hizo explícito que la lectura de usuarios es de una sola consulta;
- se sincronizaron los metadatos de versión para Android, iOS y el proyecto.

### Novedades de la versión 1.50.0

Esta versión consolida las mejoras entregadas desde `1.45.0` y actualiza los
manifiestos Web, Android e iOS al mismo release público.

#### Android en local

`android/` no se versiona. Si se generó antes de un cambio en `app.json` o en `plugins/`, Gradle compila con la configuración vieja (por ejemplo, sin R8). Antes de generar un AAB local:

```bash
npm run android:prebuild
npm run android:check-r8
```

`npm run android:prebuild` borra y recrea `android/`. Si encuentra una llave de firma (`.jks`, `.keystore`) o datos de firma en `android/gradle.properties`, se detiene sin borrar nada.

La llave de subida vive fuera del repositorio. Configúrala una vez en `~/.gradle/gradle.properties` (en Windows, `%USERPROFILE%\.gradle\gradle.properties`), con rutas absolutas y `/`:

```properties
OMP_UPLOAD_STORE_FILE=C:/Users/tu-usuario/omp-signing/upload.jks
OMP_UPLOAD_STORE_PASSWORD=...
OMP_UPLOAD_KEY_ALIAS=...
OMP_UPLOAD_KEY_PASSWORD=...
```

`plugins/withAndroidReleaseSigning.js` usa esa llave en release; sin ella, release firma con la llave debug y Play rechaza el AAB. EAS Build usa sus propias credenciales.

Cada AAB que se suba a Play necesita un `versionCode` mayor que el anterior. Sube también `android/app/build/outputs/mapping/release/mapping.txt` para desofuscar los errores.

### Web

- la sesión web por inactividad usa una única fuente de tiempo fuera del render,
  evitando trabajo impuro durante la compilación de React;
- la configuración de Firebase se valida al arrancar, con diagnóstico claro de
  variables públicas faltantes durante builds y despliegues web;
- los anuncios, notificaciones y datos de congregación se asocian al usuario y
  congregación actuales, impidiendo que una respuesta previa se muestre al
  cambiar de sesión o pestaña.

#### Aplicación móvil y experiencia compartida

- los detalles de reuniones, eventos y asignaciones cancelan solicitudes que
  dejan de ser vigentes y muestran únicamente datos del contexto actual;
- los formularios de usuarios normalizan rol, cargo y departamento al momento
  de la interacción, evitando estados intermedios inválidos y puestos duplicados;
- el contador de predicación mantiene el usuario hidratado como estado visible,
  para no revelar datos locales del usuario anterior en dispositivos compartidos;
- territorios, grupos de predicación, planes y dominios de correo usan estados
  con clave de congregación para aislar resultados asíncronos;
- la lectura de anuncios, notificaciones no leídas y permisos iniciales evita
  suscripciones duplicadas y limpia suscripciones al desmontar.

#### Seguridad, reglas y backend

- las reglas Firestore validan primero la estructura de asignaciones, territorios,
  grupos y programaciones antes de ejecutar comprobaciones administrativas más
  costosas; los permisos efectivos no cambian;
- la actualización de lectura de notificaciones valida primero los campos que
  puede cambiar el destinatario;
- las pruebas de reglas usan el proyecto local único `demo-omp`, cierran el
  emulador de forma confiable y cubren 74 casos de autorización;
- se modernizaron tipos de autorización del backend y se limpiaron directivas
  ESLint obsoletas en scripts de mantenimiento.

#### Calidad y refactorización

- el lint principal y global quedan sin advertencias;
- se corrigieron dependencias de memoización y accesos a refs durante render;
- los módulos asíncronos aplican cancelación y estados con clave de solicitud
  para reducir renders redundantes y condiciones de carrera;
- se mantienen 46 suites de pruebas de aplicación, 33 de Cloud Functions y 8
  de reglas Firestore como validación de regresión.

- actualización compatible a Expo SDK 57, React Native 0.86 y Firebase Web SDK 12.19;
- validación de Expo restaurada: `expo install --check` y Expo Doctor completan correctamente, excluyendo solo cuatro parches SDK 57 que todavía no están publicados en npm;
- reconciliación diaria de permisos derivados paginada para no leer todos los usuarios de una sola vez;
- operaciones administrativas de contraseña informan el resultado parcial cuando Auth se actualiza pero falla la metadata de Firestore;
- App Check para callables críticos se controla centralmente con `ENFORCE_APPCHECK_CRITICAL_CALLABLES`; permanece desactivado mientras se implementa la atestación nativa real;
- Functions desplegadas en `ormeprassig-public` después de validar lint, compilación y pruebas.

## Funciones principales

### Usuarios y congregaciones

- inicio de sesión y rutas protegidas;
- perfiles, estados y pertenencia a congregación;
- creación, actualización, desactivación y eliminación mediante Cloud Functions;
- roles técnicos `admin`, `supervisor` y `user`;
- privilegios organizativos separados de los roles técnicos;
- permisos por departamento y responsabilidad;
- límites de usuarios activos según el plan contratado.

### Reuniones y asignaciones

- reuniones entre semana, de fin de semana y otros eventos;
- borradores, publicación y administración protegida;
- asignaciones vinculadas a reuniones o independientes;
- filtros por fecha, categoría, subtipo, persona, estado y congregación;
- discursos externos, estados y detección de conflictos;
- sincronización de responsabilidades relacionadas.

### Limpieza

- grupos estándar o familiares;
- integrantes válidos de la misma congregación;
- alta, edición, desactivación y eliminación controladas;
- programa de limpieza por rango de reuniones con reparto de puestos vacíos entre grupos activos y conservación de las selecciones manuales;
- borradores, publicación y sincronización;
- tarjeta de próximas responsabilidades personales;
- cache local de datos consultados con frecuencia.

### Hospitalidad, micrófonos y lectores

1. En **Usuarios**, un administrador abre el perfil y marca las funciones en **Participación autorizada**. La lectura de La Atalaya y la del estudio bíblico entre semana se autorizan por separado. Para los puestos de hospitalidad y las salidas a discursar también se exige el nombramiento de anciano o siervo ministerial.
2. El administrador elige tres máximos mensuales independientes (del 1 al 8, o Siempre): listas de acomodadores, salidas a discursar y partes de la reunión. También puede activar **Solo la próxima asignación**. Guardar un borrador conserva esa oportunidad. Publicar la lista o confirmar una salida a discursar la consume.
3. En el planificador, el encargado puede elegir hermanos manualmente y pulsar **Completar puestos vacíos**. OMP conserva las selecciones y prioriza a los candidatos autorizados con menos participaciones ese mes. En caso de empate, usa la fecha de participación más antigua del historial consultado.
4. El encargado revisa las vacantes antes de publicar. Si quedan puestos libres, puede consultar las autorizaciones, los límites y los compromisos de esa reunión. El servidor vuelve a comprobar la elegibilidad al publicar. En cada puesto automático, OMP muestra el motivo de la propuesta; al tocarlo aparece el detalle. Lo elegido a mano no lleva motivo.

El planificador conserva en el dispositivo las selecciones pendientes de la cuenta y muestra la hora del guardado local. Al volver a abrirlo con conexión, recupera el borrador más reciente de esa congregación. Si otro encargado modificó el mismo puesto, muestra cuál debes revisar y conserva la selección del servidor. **Guardar borrador** envía los cambios al servidor.

Un lector queda excluido de micrófonos. El presidente queda excluido de los demás puestos operativos. Una parte identificada en los primeros diez minutos impide servir de acomodador y permite llevar micrófono si las demás condiciones se cumplen. En **Salidas a discursar**, el encargado también puede solicitar una sugerencia para una fecha de fin de semana.

Cada máximo cuenta solo lo suyo. El de listas de acomodadores (`participation.monthlyLimit`) incluye las listas vencidas o archivadas. Los de salidas y partes (`monthlyLimits.outgoingTalks` y `monthlyLimits.meetingParts`) no tienen tope si no se han elegido; el servidor los revisa al programar la salida y al guardar las asignaciones de la reunión. Cada lista se borra con su historial tres meses después de su último mes: la de enero, al terminar abril. En limpieza, la rotación se hace por grupo y, por diseño, no genera conflictos con otras listas.

**Conflictos.** Una salida a discursar bloquea al hermano para toda la reunión de fin de semana de esa semana: presidir, conducir o leer La Atalaya, cualquier parte o un puesto de hospitalidad. El servidor lo rechaza al programar la salida, al guardar la reunión y al publicar la lista de hospitalidad.

**Borradores con versión.** Cada guardado incrementa `draftRevision`. Si dos encargados editan la misma lista, el segundo recibe el aviso "Otro encargado guardó esta lista…" y ve los cambios del primero antes de volver a guardar.

### Predicación y territorios

- informes mensuales según permisos;
- horas para usuarios compatibles con el flujo de pioneros;
- panel administrativo de enviados, faltantes, horas, estudios y cursos;
- contador personal local, separado de los informes remotos;
- catálogo, edición y asignación de territorios;
- recordatorios y mantenimiento programado.

### Dashboard, eventos y organización

- resumen por congregación;
- accesos según las áreas que cada usuario gestiona;
- estado de la planificación de las próximas 4 semanas para quien gestiona reuniones o asignaciones;
- salidas a discursar propias para el hermano asignado;
- próximas reuniones y asignaciones pendientes;
- eventos y avisos;
- organigrama generado desde asignaciones de servicio;
- navegación y tarjetas condicionadas por permisos;
- anuncios internos del sistema.

### Configuración y seguridad local

- tema claro, oscuro o del sistema;
- selección de idioma;
- perfil y datos de la aplicación;
- bloqueo por inactividad;
- autenticación biométrica cuando el dispositivo la soporta;
- cierre de sesión y limpieza de estado local sensible.

## Stack tecnológico

Las versiones siguientes se obtienen de los manifiestos actuales del repositorio.

### Aplicación

| Tecnología | Versión |
| --- | --- |
| Expo | SDK `57` (`~57.0.34`) |
| React | `19.2.3` |
| React Native | `0.86.3` |
| React Native Web | `~0.21.0` |
| Expo Router | `~57.0.31` |
| TypeScript | `~6.0.3` |
| Firebase Web SDK | `^13.5.0` |
| NativeWind | `^4.2.6` |
| Tailwind CSS | `^3.4.17` |
| React Navigation | `^7.3.18` |
| Reanimated | `4.5.1` |
| AsyncStorage | `2.2.0` |

La aplicación tiene activados `typedRoutes` y React Compiler.

### Backend

| Tecnología | Versión o uso |
| --- | --- |
| Node.js | `24` |
| Firebase Functions | `^7.3.2` |
| Firebase Admin | `^14.2.0` |
| Stripe SDK | `^23.1.0` |
| Expo Server SDK | `^8.0.0` |
| TypeScript de Functions | `~6.0.3` |

### Infraestructura

- Firebase Authentication;
- Cloud Firestore;
- Cloud Functions de primera y segunda generación, principalmente Gen 2;
- Firebase Admin Messaging;
- Expo Notifications;
- Stripe Checkout, Customer Portal y Webhooks;
- GitHub Actions;
- EAS Build;
- Firestore Emulator para pruebas de reglas.

## Arquitectura y seguridad

```text
Expo Router / pantallas
        ↓
Componentes, contextos y hooks
        ↓
Servicios y módulos de dominio
        ↓
Repositorios / Firebase SDK / Callable Functions
        ↓
Firestore Rules y Cloud Functions
        ↓
Authentication / Firestore / Stripe / Push
```

### Principios

1. La interfaz controla visibilidad y experiencia, pero no es la defensa definitiva.
2. Firestore Rules y Cloud Functions validan identidad, congregación, rol y permiso.
3. `/users/{uid}` es la fuente real de rol, estado activo y congregación.
4. Los privilegios organizativos no conceden automáticamente roles técnicos.
5. Los asistentes de departamento no reciben acceso global.
6. Las operaciones sensibles de usuarios, reuniones, billing y notificaciones permanecen en backend.
7. `dashboardSummary` es de solo lectura para clientes.
8. Los documentos de `/system` no son escribibles desde el cliente.
9. Los tokens push pertenecen al usuario autenticado.
10. Los usuarios no pueden cambiar por sí mismos `role`, `isActive` o `congregationId`.

### App Check

Los callables críticos comparten una bandera de backend `ENFORCE_APPCHECK_CRITICAL_CALLABLES`, desplegada actualmente como `false`. El cliente ya puede enviar tokens desde Web (reCAPTCHA) y Android (Play Integrity), pero ambos están apagados por defecto e iOS aún no tiene proveedor. No debe activarse el enforcement hasta completar [app-check-rollout.md](docs/app-check-rollout.md).

## Modelo de datos

Rutas principales:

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
/congregations/{congregationId}/unavailability/{userId}
/congregations/{congregationId}/changeLogs/{changeLogId}
/congregations/{congregationId}/notifications/{notificationId}
/congregations/{congregationId}/preachingReports/{monthId}/submissions/{userId}
/dashboardSummary/{congregationId}
/system/{docId}
```

Las reglas fuente viven en `rules_src/`; `firestore.rules` es el artefacto generado. No debe editarse manualmente.

## Planes y facturación

Los planes limitan usuarios activos, no funciones.

| Plan | Usuarios activos | Precio mensual configurado |
| --- | ---: | ---: |
| `OMP 100` (`omp_80`) | 100 | 70 MXN |
| `OMP 170` (`omp_150`) | 170 | 120 MXN |
| `OMP 270` (`omp_250`) | 270 | 200 MXN |

La facturación pertenece a la congregación, no al usuario individual. El backend valida capacidad y permisos; Stripe Webhook sincroniza el estado real del pago.

Estados contemplados incluyen `active`, `trialing`, `past_due`, `payment_action_required`, `unpaid`, `canceled`, `incomplete`, `exempt` y `disabled`.

Parámetros actuales del backend:

- día de facturación: primero de cada mes;
- periodo de gracia: 5 días;
- historial de billing: retención de 365 días;
- región de Functions: `us-central1`.

Los precios y comisiones externas deben verificarse antes de cada publicación comercial. La referencia técnica completa está en [docs/billing-and-subscriptions.md](docs/billing-and-subscriptions.md).

## Internacionalización

Idiomas seleccionables:

- español (`es`);
- inglés (`en`);
- francés (`fr`);
- árabe (`ar`);
- hindi (`hi`);
- chino mandarín (`zh`).

Español e inglés contienen los locales completos. Francés, árabe, hindi y chino son traducciones parciales que heredan el locale inglés como fallback.

`AppTranslationKey` se deriva del locale español. Una llamada con una clave literal inexistente falla durante el typecheck.

## Estructura del repositorio

```text
app/                         Rutas de Expo Router
  (auth)/                    Rutas públicas
  (protected)/               Rutas autenticadas
  (protected)/(tabs)/        Pestañas principales
src/
  components/                Componentes reutilizables
  context/                   Estado transversal
  features/                  Funciones verticales
  hooks/                     Hooks compartidos
  i18n/                      Resolución y locales
  lib/firebase/              Inicialización de Firebase
  modules/                   Dominios funcionales
  screens/                   Pantallas principales
  services/                  Servicios y repositorios
  styles/                    Tema y colores
  types/                     Tipos y DTO
  utils/                     Utilidades puras
functions/                   Firebase Cloud Functions
rules_src/                   Fuentes modulares de reglas
docs/                        Documentación técnica
android/                     Proyecto nativo Android
firestore.rules              Reglas generadas
firestore.indexes.json       Índices de Firestore
firebase.json                Emuladores, Functions y Firestore
eas.json                     Perfiles de EAS
```

## Instalación

### Requisitos

- Node.js 24.12 o superior dentro de la rama 24 para la app, Functions y las pruebas de reglas;
- npm;
- Java 25 para los emuladores de Firebase y las pruebas que los usan;
- Java 21 para ejecutar Gradle al compilar Android, con Java 17 también instalado: React Native 0.86 compila con él;
- Android Studio/SDK para compilación Android local;
- Firebase CLI para emuladores y despliegues;
- cuenta Expo/EAS para builds remotos;
- Xcode y macOS para builds iOS locales.

### Dependencias

Con Node 24 activo, instala los tres paquetes:

```bash
npm ci
npm ci --prefix functions
npm ci --prefix functions-auth-gen1
```

Consulta [la guía de pruebas](docs/testing.md) para ejecutar las validaciones locales.

### Desarrollo

```bash
npm start
npm run web
npm run android
npm run ios
```

No debe usarse Expo Go como validación final de notificaciones push. Utiliza un development build o release.

## Variables y secretos

### Cliente Expo

El cliente lee estas variables públicas durante el build:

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
EXPO_PUBLIC_FIRESTORE_DEBUG=0
```

Las variables `EXPO_PUBLIC_*` forman parte del bundle y no deben contener secretos.

### Secrets de Cloud Functions

```text
STRIPE_SECRET_KEY
STRIPE_WEBHOOK_SECRET
STRIPE_PRICE_OMP_80
STRIPE_PRICE_OMP_150
STRIPE_PRICE_OMP_250
APP_BILLING_RETURN_URL
EXPO_ACCESS_TOKEN (solo si EXPO_PUSH_AUTH_ENABLED=true)
```

Parámetros de runtime no secretos:

```text
ENFORCE_APPCHECK_CRITICAL_CALLABLES=false
EXPO_PUSH_AUTH_ENABLED=false
```

Configúralos con Firebase Secrets. Nunca confirmes `.env`, keystores, certificados, credenciales o archivos de logs.

## Comandos

### Aplicación

| Comando | Acción |
| --- | --- |
| `npm start` | Inicia Expo |
| `npm run web` | Inicia Web en desarrollo |
| `npm run android` | Ejecuta Android nativo |
| `npm run android:prebuild` | Regenera `android/` desde `app.json`; se detiene si hay una llave de firma dentro |
| `npm run android:check-r8` | Verifica que `android/` compila release con R8 |
| `npm run android:release` | Regenera `android/`, verifica R8 y ejecuta la variante release |
| `npm run ios` | Ejecuta iOS nativo |
| `npm run build:web` | Exporta Web a `dist/`, copia `.htaccess` y genera `sw.js` |
| `npm run preview:web` | Sirve `dist/` como SPA |
| `npm run lint` | Ejecuta ESLint |
| `npm run typecheck` | Ejecuta TypeScript sin emitir archivos |
| `npm test` | Ejecuta Jest |
| `npm run test:watch` | Jest en modo watch |
| `npm run test:coverage` | Genera cobertura |
| `npm run validate` | Validación integral del repositorio |

### Firestore y despliegue

| Comando | Acción |
| --- | --- |
| `npm run build:rules` | Genera `firestore.rules` |
| `npm run check:rules` | Verifica que las reglas generadas estén actualizadas |
| `npm run test:rules` | Prueba reglas con Firestore Emulator |
| `npm run check:indexes` | Valida índices `collectionGroup` |
| `npm run deploy:rules` | Despliega reglas e índices |
| `npm run deploy:functions` | Despliega Functions |
| `npm run deploy:all` | Despliega reglas, índices y Functions |

### Functions

| Comando | Acción |
| --- | --- |
| `npm --prefix functions run lint` | Lint de backend |
| `npm --prefix functions run build` | Compila backend |
| `npm --prefix functions test -- --runInBand` | Pruebas de backend |
| `npm --prefix functions-auth-gen1 run build` | Compila el disparador Auth Gen1 |
| `npm --prefix functions-auth-gen1 test` | Pruebas del disparador Auth Gen1 |
| `npm --prefix functions run serve` | Emulador de Functions |
| `npm --prefix functions run shell` | Firebase Functions Shell |
| `npm --prefix functions run logs` | Consulta logs |

## Pruebas e integración continua

Validación local recomendada:

```bash
npm ci
npm ci --prefix functions
npm run validate
npm run test:rules
npm run build:web
```

`npm run validate` ejecuta:

1. validación de índices;
2. lint de la aplicación;
3. typecheck de la aplicación;
4. pruebas Jest de la aplicación;
5. lint de Functions;
6. build de Functions;
7. pruebas de Functions;
8. build y pruebas del disparador Auth Gen1;
9. Expo Doctor.

GitHub Actions ejecuta en cada PR:

- **App**: pruebas de seguridad de despliegue, lint, typecheck, Jest, compatibilidad Expo, Expo Doctor y build web;
- **Functions**: lint, build y pruebas con el emulador de Firestore (`demo-omp`), con cobertura;
- **Firestore Rules**: índices `collectionGroup`, reglas generadas idénticas a `rules_src/` y pruebas de reglas en el emulador;
- **Commitlint**: mensajes en formato Conventional Commits;
- **Firestore integration and Chromium** (`integration.yml`): emuladores de Auth, Firestore y Functions con Playwright en Chromium.

Un PR solo se fusiona con todos los trabajos en verde. Al 21 de diciembre de 2026, `main` pasa 394 pruebas de app, 405 de Functions con emulador y 191 de reglas.

## Builds y despliegues

### Android AAB local

Desde la carpeta `android`:

```powershell
cd A:\OMP\android
.\gradlew.bat clean
.\gradlew.bat bundleRelease
```

Salida:

```text
android/app/build/outputs/bundle/release/app-release.aab
```

La firma release usa propiedades `MYAPP_UPLOAD_*` en el `gradle.properties` personal del desarrollador. Si no están configuradas, Gradle cae a la firma debug; ese artefacto no debe publicarse en Play Store.

### EAS

```bash
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile production
npx eas-cli@latest build --platform ios --profile production
npx eas-cli@latest submit --platform android --latest --profile production
```

Perfiles disponibles:

- `development`: development client, distribución interna;
- `preview`: APK interno; bloqueado mientras no exista un proyecto Firebase aparte de producción (usa la prueba interna de Play);
- `production`: build de tienda con incremento remoto automático.

`eas.json` usa `appVersionSource: remote`. La referencia local de la versión 1.56.0 es Android `15600` e iOS `1.56.0`; el perfil `production` incrementa el número de build remoto automáticamente. Antes de publicar, confirma el número que EAS asignará.

### Web

```bash
npm run build:web
npm run preview:web
```

El resultado queda en `dist/`. `firebase.json` no configura Firebase Hosting; el despliegue web debe realizarse en el hosting externo elegido para el proyecto.

## Versionado

OMP usa SemVer para la versión pública:

```text
MAJOR.MINOR.PATCH
```

- `MAJOR`: cambios incompatibles o una nueva generación del producto;
- `MINOR`: funciones nuevas compatibles;
- `PATCH`: correcciones compatibles.

Estado de la versión `1.56.0`:

```text
package.json:                    1.56.0
package-lock.json:               1.56.0
app.json → expo.version:         1.56.0
app.json → ios.buildNumber:      1.56.0
app.json → android.versionCode:  15600
android versionName:             1.56.0
android versionCode:             15600
```

Los nombres de lanzamiento son opcionales y no reemplazan la versión técnica. Pueden usarse en notas de release con el formato `OMP 1.54.0 — Nombre`.

## Notificaciones

OMP combina:

- notificaciones internas en Firestore;
- tokens en `/users/{uid}/pushTokens`;
- Expo Notifications en el cliente;
- Expo Server SDK y Firebase Admin Messaging en backend;
- canales Android;
- navegación interna mediante enlaces permitidos;
- limpieza de tokens inválidos y datos antiguos.

Reglas operativas:

- solicitar permiso después de explicar su utilidad;
- segmentar siempre por congregación;
- no enviar a usuarios de otra congregación;
- desactivar tokens que respondan `DeviceNotRegistered`;
- probar en development build y release sobre dispositivos físicos.

## Cache y costos de Firestore

El proyecto usa AsyncStorage y capas de cache/repositorios. Para controlar lecturas:

- priorizar estrategias cache-first;
- reservar `onSnapshot` para datos realmente en tiempo real;
- evitar listeners duplicados;
- limpiar suscripciones al desmontar;
- usar guardas single-flight para solicitudes simultáneas;
- invalidar cache después de escrituras;
- usar `dashboardSummary` en lugar de descargar colecciones completas;
- filtrar siempre por `congregationId`.

## Estado de producción

La aplicación está en beta avanzada. El código contiene flujos productivos, pero una publicación amplia requiere evidencia operativa adicional.

### Pendiente de despliegue

Los cambios fusionados en `main` no llegan solos a producción. El script de despliegue exige `OMP_DEPLOY_PROJECT=ormeprassig-public` y `OMP_ALLOW_PRODUCTION_DEPLOY=1`. Orden obligatorio:

1. En el portal de clientes de Stripe, permitir el cambio de plan entre `omp_80`, `omp_150` y `omp_250`: el código ya no abre una segunda suscripción.
2. Índices y borrado automático (TTL): `node scripts/firebase-deploy-retry.js --only firestore:indexes`. Esperar a que aparezcan como **Habilitado**.
3. `npm run deploy:functions`.
4. `npm run deploy:rules`.
5. Publicar la web y después las apps (EAS).

### Antes de cada release

- [ ] confirmar versión y números de build;
- [ ] ejecutar `npm run validate`;
- [ ] ejecutar `npm run test:rules`;
- [ ] generar y revisar el build web;
- [ ] generar AAB/IPA con firma de producción;
- [ ] probar Android, iOS y Web;
- [ ] validar autenticación y rutas protegidas;
- [ ] probar notificaciones en dispositivos físicos;
- [ ] verificar Stripe Checkout, Portal y Webhook en el ambiente correcto;
- [ ] revisar Rules, índices y permisos;
- [ ] comprobar que no se incluyan secretos ni artefactos generados.

### Riesgos y trabajo pendiente

- QA físico completo de push en Android e iOS;
- validación end-to-end de billing en cada ambiente;
- App Check nativo;
- observabilidad centralizada y alertas;
- estrategia de backups y restauración probada;
- auditorías periódicas de Firestore Rules;
- pruebas de navegación y componentes visuales;
- mantener sincronizados código, documentación y notas de release.

## Documentación

La carpeta [Documentación](Documentación/README.md) es el punto de partida: el [documento técnico completo](Documentación/Técnica/README.md) y los [tutoriales por tema](Documentación/Tutoriales/README.md). Las guías siguientes profundizan en un solo tema.

| Documento | Tema |
| --- | --- |
| [architecture.md](docs/architecture.md) | Arquitectura general |
| [permissions-model.md](docs/permissions-model.md) | Modelo de permisos |
| [permissions-matrix.md](docs/permissions-matrix.md) | Matriz de acceso |
| [firestore-security.md](docs/firestore-security.md) | Seguridad de Firestore |
| [billing-and-subscriptions.md](docs/billing-and-subscriptions.md) | Billing y Stripe |
| [congregation-plans.md](docs/congregation-plans.md) | Planes y límites |
| [deployment.md](docs/deployment.md) | Despliegue general |
| [apagar-y-encender.md](docs/apagar-y-encender.md) | Pausar OMP y volver a encenderlo |
| [deployment-mobile.md](docs/deployment-mobile.md) | Builds móviles |
| [notifications.md](docs/notifications.md) | Arquitectura de notificaciones |
| [qa-notifications.md](docs/qa-notifications.md) | QA de push |
| [qa-mobile-navigation.md](docs/qa-mobile-navigation.md) | QA móvil |
| [app-check-rollout.md](docs/app-check-rollout.md) | Despliegue de App Check |
| [push-security-rollout.md](docs/push-security-rollout.md) | Activación del push autenticado en Expo |
| [app-check-native-implementation.md](docs/app-check-native-implementation.md) | Requisitos de atestación nativa de App Check |
| [cache-strategy.md](docs/cache-strategy.md) | Estrategia de cache |
| [testing.md](docs/testing.md) | Estrategia de pruebas |
| [predeploy-validation.md](docs/predeploy-validation.md) | Checklist previo al despliegue |
| [ux-guidelines.md](docs/ux-guidelines.md) | Guías de interfaz |
| [refactor-plan.md](docs/refactor-plan.md) | Plan técnico de refactorización |
| [private-use-policy.md](docs/private-use-policy.md) | Política de uso privado |
| [smart-assignment-planner.md](docs/smart-assignment-planner.md) | Motor del planificador y diagnóstico de vacantes |
| [hospitality-publication-notices.md](docs/hospitality-publication-notices.md) | Avisos idempotentes al publicar hospitalidad |
| [dependency-audit-2026-12-21.md](docs/dependency-audit-2026-12-21.md) | Auditoría de dependencias |
| [ci-integration.md](docs/ci-integration.md) | Integración continua |
| [release-gates.md](docs/release-gates.md) | Criterios para publicar |
| [observability.md](docs/observability.md) | Observabilidad |
| [operational-readiness.md](docs/operational-readiness.md) | Preparación operativa |

## Convenciones de contribución

- usar Conventional Commits;
- mantener cambios pequeños y enfocados;
- no mezclar migraciones, seguridad y cambios visuales sin necesidad;
- no editar `firestore.rules` directamente;
- acompañar cambios de autorización con pruebas;
- actualizar documentación y versión cuando corresponda;
- no confirmar `.env`, certificados, keystores, credenciales, logs o builds.

Ejemplos:

```text
feat(cleaning): add schedule filters
fix(i18n): add missing translation keys
test(functions): cover meeting cleanup
docs(readme): refresh release information
```

## Licencia y uso

La visibilidad del repositorio no concede por sí sola una licencia de uso, redistribución, reventa o publicación de aplicaciones derivadas. Mientras no exista un archivo `LICENSE` explícito, todos los derechos permanecen reservados.

OMP Suite debe presentarse siempre como una herramienta independiente y nunca como una aplicación oficial o afiliada a JW.ORG.
