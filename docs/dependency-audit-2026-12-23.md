# Auditoría de dependencias: 2026-12-23

Sustituye a `dependency-audit-2026-12-21.md` como referencia vigente. Se midió el 23 de diciembre y se repitió ese día sobre `f7505c9`, con el mismo resultado. Se usó Node 24.24.0, npm 11.21.3 y `min-release-age=7`.

## Actualizado

| Paquete | Antes | Ahora | Motivo |
|---|---|---|---|
| semver (transitiva) | 7.8.5 / 6.3.1 | 7.8.6 / 6.3.2 | GHSA-rfgr-cjwv-66j6 |
| hono (transitiva, desarrollo) | 4.13.19 | 4.13.27 | GHSA-fchq-xxfc-3c5m |
| firebase | 13.5.0 | 13.5.1 | Parche de Auth |
| firebase-admin | 14.5.1 / 14.6.0 | 14.7.0 | Misma versión en ambos codebases |
| firebase-functions | 7.4.0 | 7.4.1 | Parche |
| actions/checkout, setup-node, setup-java, cache | v4 | v7, v7, v6, v6 | Node 20 ya no tiene soporte |
| @react-navigation/native | 7.5.2 | eliminada | Sin uso; Expo Router trae su propia copia |
| firebase-tools | 15.38.1 | 16.0.0 | tar 8.1.9; retira uuid 9, gaxios 6 y @opentelemetry/core 1. Los emuladores exigen Java 25 |

`functions/` y `functions-auth-gen1/` tienen ahora su propio `.npmrc` con la espera de 7 días. npm no hereda el de la raíz.

## Avisos restantes de la app

Con Expo SDK 58 desaparece el aviso de `decode-uri-component`, porque Expo Router ya no usa `query-string`. El 30 de diciembre `npm audit` da 3 avisos publicados esa semana. Todos se resuelven con `npm update` cuando sus correcciones cumplan la espera de 7 días:

| Dependencia | Aviso | Dónde se usa | ¿Llega al usuario? | Corrección |
|---|---|---|---|---|
| node-forge 1.4.5 | Alto | `@expo/cli`, certificados de compilación | No | 1.5.0, desde el 3 de enero |
| minimatch 11 | Moderado | `@expo/fingerprint`, ESLint, firebase-tools | No | 11.0.25 o posterior |
| tar 8.1.12 | Bajo, solo Windows | firebase-tools | No | 8.2.1, desde el 1 de enero |

En `functions` y `functions-auth-gen1` no cambia nada con SDK 58.

## Overrides añadidos

| Override | Motivo | Comprobación | Cuándo retirarlo |
|---|---|---|---|
| simple-plist > plist ^5.2.2 | GHSA-rwwr-mcmf-whxp | `expo prebuild` genera proyectos de iOS y Android idénticos a los anteriores | Cuando simple-plist admita plist 5 |
| @expo/fingerprint > minimatch ^11.0.13 | GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4 | Misma huella de Android antes y después | Cuando Expo lo actualice |
| archiver-utils y exegesis > glob ^14.0.6 | GHSA-3g3m-2fjr-6pw4 y los de minimatch | Se crea un zip, se expanden patrones y se cargan controladores con ambos paquetes | Cuando firebase-tools los actualice |
| jsdom y @types/jsdom > parse5 ^8.1.1 | GHSA-wp8c-jm64-5g84 | 994 pruebas de la app | Cuando jest-expo use un jsdom más reciente |
| test-exclude 7, jest-config, jest-runtime y @jest/reporters > glob ^14.0.6 | Los de glob y minimatch | Pruebas con cobertura | Cuando Jest los actualice |
| react-native-svg > css-select ^7.0.0 y css-what ^8.1.0 | 9 avisos de domutils y css-what | `inlineStyles` da el mismo resultado con 12 selectores en css-select 5 y 7 | Cuando react-native-svg admita css-select 7 |

Salvo `css-select`, son herramientas de compilación o pruebas y no entran en la app. `css-select` solo lo carga `react-native-svg/css`, que OMP no importa. Si se empieza a usar, Jest necesitará transformar ese paquete, porque solo publica ESM.

## Avisos solo de desarrollo

Ninguno.

## Versiones mayores no aplicadas

| Paquete | Actual | Disponible | Motivo exacto | Condición para actualizar |
|---|---|---|---|---|
| Expo SDK 59 | | 59.0.7 | Publicada como `next`, aún no es estable | Que pase a `latest` |
| tailwindcss | 3.4.19 | 4.3.5 | NativeWind 4 exige Tailwind 3 | NativeWind con soporte para Tailwind 4 |
| TypeScript | 6.0.3 | 7 | typescript-eslint exige < 6.1 y ts-jest exige < 7 | Que ambos admitan 7 |
| async-storage | 2.2.0 | 3.2.1 | Expo fija 2.2.0 también en SDK 58 | Que Expo cambie el catálogo |
| eslint (app) | 9.39.5 | 10.17.0 | Sin beneficio de seguridad; sus plugins dependen de eslint-config-expo | Revisar junto con SDK 58 |
| stripe | 23.1.0 | 23.4.0 | Sin correcciones de seguridad; cambia la versión de API fijada para cobros | Revisión propia del flujo de pagos |
| Node de Auth Gen1 | 22 | 24 | Gen1 no admite Node 24 | Migrar a `onUserDeleted` de Gen2 |

Capacitor y Prettier no se usan en OMP.

## Migración a Expo SDK 58

| Paquete | Antes | Ahora |
|---|---|---|
| Expo | 57.0.34 | 58.1.5 |
| React Native / React | 0.86.3 / 19.2.3 | 0.88.2 / 19.3.0 |
| Jest | 29.7 | 30.5 |
| Android Gradle Plugin / Gradle | 8.12.0 / 9.3.1 | 9.2.1 / 9.4.1 |
| react-native-gesture-handler | 2.32 | 3.3 (OMP no lo importa directamente) |

Cambios en OMP:

- Las referencias a componentes usan `ComponentRef<typeof View>`: `View` y `ScrollView` ya no sirven como tipo de la instancia.
- Se retiró `plugins/withAndroidR8Optimization.js`: la plantilla de Expo ya usa `proguard-android-optimize.txt`. `android:check-r8` lo sigue comprobando.
- La prueba de la plantilla de Excel usa `jest.dom-parser-environment.js`: el preset de React Native no funciona con el entorno jsdom completo.

Lo que no cambia: versión mínima de Android (API 24) y de iOS (16.4), `web.output` sigue en `single` y las notificaciones con la app abierta siguen el `setNotificationHandler` de OMP. La web se divide en más archivos; el JavaScript inicial pasa de 894 a 859 KB comprimidos.

Prueba mínima en dispositivo antes de publicar: entrada con contraseña y huella, botón atrás, notificación con la app abierta y cerrada, teclado en formularios y actualización sobre la versión instalada. En iOS cambia el ciclo de vida (escenas): comprobar también abrir la app desde una notificación.
