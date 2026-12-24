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

## Avisos restantes en producción de la app

`npm audit --omit=dev` baja de 23 a 7 avisos: 5 altos y 2 moderados, con dos orígenes. En `functions` y `functions-auth-gen1` hay 0.

| Origen | Ruta | ¿Llega al usuario? | Qué lo corrige |
|---|---|---|---|
| decode-uri-component 0.2.2 | expo-router > query-string | No. Expo Router lee los parámetros con `URLSearchParams`; solo usa `query-string` para escribir rutas. | Expo SDK 58 |
| css-what, domutils | react-native-svg > css-select | No. Solo los usa `react-native-svg/css`, que OMP no importa. | Que react-native-svg admita css-select 7 |

No se fuerza `decode-uri-component` 0.5.1: solo publica ESM y `query-string` 7 espera una función al cargarlo con `require`, así que fallaría si algún código llegara a leer parámetros con ella.

Comprobación de exposición: la función vulnerable, llamada directamente, tarda 5,4 s con 2 KB de texto manipulado. La web exportada, abierta en Chromium con ese mismo texto en la URL, carga en 338 ms, igual que una URL normal (359 ms). Repetir esta prueba si alguna pantalla empieza a usar `query-string` o a leer rutas con `getStateFromPath` de React Navigation.

## Ficha de lo que no se pudo corregir

| Dependencia | Instalada | Candidata | Avisos | Exposición real | Bloqueo | Mitigación actual | Requisito futuro |
|---|---|---|---|---|---|---|---|
| decode-uri-component | 0.2.2 | 0.5.1 | GHSA-qr28-fpjm-wq7f (alto), GHSA-vcc3-ghjq-m6fr | Ninguna conocida | query-string 7 no puede cargar un paquete solo ESM | La ruta vulnerable no se ejecuta | Expo SDK 58 |
| domutils | 3.2.2 | 4.1.2 | GHSA-42h4-gpjh-8xhf y GHSA-67qx-9g9r-35qr (altos), más 4 moderados | Ninguna | react-native-svg pide css-select 5 | OMP solo usa `Svg` y `Path`, nunca CSS ni SVG externos | react-native-svg con css-select 7 |
| css-what | 6.2.2 | 8.1.0 | 3 moderados | Ninguna | Igual que domutils | Igual que domutils | Igual que domutils |
| glob y minimatch | 10.5.0 y 9.0.9 | 13.0.7 y 11.0.8 | GHSA-3g3m-2fjr-6pw4, GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4 (moderados) | Equipo de desarrollo y CI | archiver 7 y exegesis 4, que usa firebase-tools 16, piden glob 10 | Solo procesan rutas del propio repositorio; no están en la app ni en Functions | firebase-tools con archiver y exegesis más recientes |
| parse5 | 7.3.0 | 8.1.1 | GHSA-wp8c-jm64-5g84 (alto) | Solo pruebas | jest-expo 57 usa jsdom 20 | Solo lee HTML de las propias pruebas | jest-expo con un jsdom más reciente |

## Overrides añadidos

| Override | Motivo | Comprobación | Cuándo retirarlo |
|---|---|---|---|
| simple-plist > plist ^5.2.2 | GHSA-rwwr-mcmf-whxp | `expo prebuild` genera proyectos de iOS y Android idénticos a los anteriores | Cuando simple-plist admita plist 5 |
| @expo/fingerprint > minimatch ^11.0.13 | GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4 | Misma huella de Android antes y después | Cuando Expo lo actualice |

Ambos paquetes son herramientas de compilación y no entran en la app.

## Avisos solo de desarrollo

| Origen | Ruta | Qué lo corrige |
|---|---|---|
| glob, minimatch | firebase-tools 16 > archiver 7 y exegesis 4 | Una versión de firebase-tools que los actualice |
| parse5 | jest-expo > jsdom 20 | Una versión de jest-expo con jsdom más reciente |

## Versiones mayores no aplicadas

| Paquete | Actual | Disponible | Motivo exacto | Condición para actualizar |
|---|---|---|---|---|
| Expo SDK y React Native | 57 / 0.86.3 | 58 / 0.88.2 | Ver la sección siguiente | 29 de diciembre y prueba en teléfono |
| Expo SDK 59 | | 59.0.7 | Publicada como `next`, aún no es estable | Que pase a `latest` |
| Android Gradle Plugin | 8.12.0 | 9.2.1 | La fija React Native | Llega con SDK 58, junto con Gradle 9.4.1 |
| tailwindcss | 3.4.19 | 4.3.5 | NativeWind 4 exige Tailwind 3 | NativeWind con soporte para Tailwind 4 |
| TypeScript | 6.0.3 | 7 | typescript-eslint exige < 6.1 y ts-jest exige < 7 | Que ambos admitan 7 |
| jest, babel-jest, @types/jest | 29 | 30 | jest-expo 57 usa Jest 29 | jest-expo con Jest 30 |
| async-storage | 2.2.0 | 3.2.1 | Expo fija 2.2.0 también en SDK 58 | Que Expo cambie el catálogo |
| eslint (app) | 9.39.5 | 10.17.0 | Sin beneficio de seguridad; sus plugins dependen de eslint-config-expo | Revisar junto con SDK 58 |
| stripe | 23.1.0 | 23.4.0 | Sin correcciones de seguridad; cambia la versión de API fijada para cobros | Revisión propia del flujo de pagos |
| Node de Auth Gen1 | 22 | 24 | Gen1 no admite Node 24 | Migrar a `onUserDeleted` de Gen2 |

Capacitor y Prettier no se usan en OMP.

## Ensayo de Expo SDK 58

Se instaló en una copia aislada con Expo 58.1.3, React Native 0.88.2 y React 19.3.0.

- Pasaron lint, 748 pruebas, exportación web, `expo prebuild` de Android y la comprobación de R8.
- TypeScript dio 29 errores por los tipos estrictos de React Native. Veinte ya están corregidos aquí de forma compatible con SDK 57. Quedan nueve, todos en `app/(protected)/(tabs)/_layout.tsx`: el color del icono es ahora `ColorValue`.
- Se elimina el aviso de `decode-uri-component`.

No se integra todavía por dos motivos. El catálogo actual de Expo pide versiones del 22 de diciembre, que cumplen la espera de 7 días el 29. Además, cambian el compilador de Android, los gestos (v3), la vista previa de notificaciones en primer plano y el ciclo de vida de iOS, y eso requiere un teléfono.

Prueba mínima en dispositivo antes de publicar: entrada con contraseña y huella, botón atrás, notificación con la app abierta y cerrada, teclado en formularios y actualización sobre la versión instalada.
