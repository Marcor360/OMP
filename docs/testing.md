# Testing

## Comando Actual

```bash
npm run validate
```

Este comando ejecuta lint de la app, TypeScript, tests frontend, lint/build de Functions y tests de Functions.
La cobertura forma parte de CI: el cliente no puede bajar de 50% statements,
33% branches, 49% functions y 52% lines; Functions no puede bajar de 30%,
15%, 25% y 28%, respectivamente. Los mínimos son una línea base, no una meta
de calidad: cada módulo nuevo debe incluir pruebas de sus flujos autorizados y
de sus fallos relevantes.

## Frontend

Comandos:

```bash
npm run test
npm run test:watch
npm run test:coverage
```

Cobertura inicial agregada:

- Planes y limites de usuarios activos.
- Permisos por rol tecnico y asignacion de servicio.
- Helpers de fecha `YYYY-MM-DD` y rango semanal.
- Cache persistente AsyncStorage con ciclo anual, TTL, limpieza por valor y limpieza por congregacion.

Prioridad para ampliar pruebas:

- Roles.
- Permisos.
- Rutas protegidas.
- Helpers de Firestore.
- Validaciones de usuario.
- Navegacion.
- Visibilidad de modulos.

## Navegadores

`e2e/cross-browser.spec.ts` reúne lo que depende del navegador: rutas directas, recarga, teclado, foco de los diálogos, ancho de teléfono y pérdida de conexión. Se ejecuta en Chromium con `npm run test:e2e` y en Firefox y WebKit con `npm run test:e2e:browsers` (antes, `npx playwright install firefox webkit`). Las reglas de negocio se prueban solo en Chromium. Al cambiar de página, WebKit informa como error la escucha de Firestore interrumpida; la prueba descarta solo ese mensaje.

WebKit de Playwright no es Safari: la instalación en iPhone, los avisos push y la entrada con huella se comprueban en un dispositivo.

## APK de Android

El workflow `android-release-smoke.yml` compila el APK de release con R8 y lo recorre en un emulador con `scripts/android-smoke.cjs`: primer arranque, idioma, login, teclado, botón Atrás, segundo arranque, permisos y cierres inesperados. Corre cuando cambian las dependencias, `app.json` o los plugins, y a mano desde Actions. Deja las capturas en el resultado.

No inicia sesión: la huella, los avisos push, App Check y el recorrido con datos necesitan un teléfono y la compilación firmada.

## Validación con Node 24

Usa Node 24.12 o posterior de la línea 24 para OMP y Cloud Functions. Java 25
es necesario para los emuladores desde firebase-tools 16. Instala los lockfiles con `npm ci`,
`npm ci --prefix functions` y `npm ci --prefix functions-auth-gen1`. Desde la raíz ejecuta:

```bash
npm run quality:check
```

Para Playwright, instala Chromium con `npm exec -- playwright install chromium`
y compila Functions con `npm --prefix functions run build` y
`npm --prefix functions-auth-gen1 run build`. Ejecuta:

```bash
./node_modules/.bin/firebase emulators:exec --only auth,firestore,functions --project demo-omp \
  './node_modules/.bin/playwright test -c e2e/playwright.config.ts --project=chromium --workers=2'
```

Si usas un Chromium instalado, configura su ruta en tu configuración local de
Playwright. El emulador puede solicitar el valor de App Check durante el
descubrimiento de funciones. Usa exclusivamente configuración de prueba con
`demo-omp`.

### Pruebas e2e por rol

`e2e/fixtures.ts` es la única infraestructura de Playwright. Cada prueba crea su
propia congregación en los emuladores, así que no comparten datos ni orden.

```ts
test('...', async ({ environment, openSession }) => {
  const { congregationId, members } = await seedMembers(environment, ['admin', 'preachingManager', 'user']);
  const manager = await openSession(members.preachingManager, { path: '/preaching/manager' });
  const user = await openSession(members.user, { mobile: true });
});
```

- `PROFILES` (`e2e/support/profiles.ts`): un perfil por rol y responsabilidad. Los
  permisos del cargo los calcula la función real; no se siembran.
- `openSession`: inicia sesión por la interfaz en un navegador aislado por persona.
- `callAs` y `asMember`: Functions y Firestore con la identidad real del miembro.
- `asServer`, `readDocument` y `readCollection` omiten las reglas. Úsalos solo para
  preparar o verificar datos, nunca para la operación que se está probando.

Para una sola suite: agrega su nombre al comando, por ejemplo `... --workers=2 roles`.

Las pruebas no pueden llegar a producción: se detienen si el proyecto no es
`demo-omp`, si un emulador no es local, si la terminal tiene las variables de
despliegue o si los emuladores no responden, y el navegador solo resuelve
direcciones locales (`e2e/support/emulator-guard.ts`).

## Firestore Rules

Comando:

```bash
npm run test:rules
```

Este comando usa Firestore Emulator mediante `firebase emulators:exec`.

Cobertura inicial agregada:

- Usuario activo puede leer su propio perfil.
- Usuario normal no lee otros perfiles de la misma congregacion.
- Admin y supervisor leen usuarios de la misma congregacion.
- Usuario de otra congregacion queda bloqueado.
- Usuario inactivo no lee otros perfiles.
- Congregacion suspendida bloquea acceso a datos de esa congregacion.
- Push token solo puede escribirse por el usuario dueno.

### Reglas de horarios de limpieza

La suite cubre creación por cargo de encargado de limpieza, por clave de
asignación y por permiso explícito. También verifica el aislamiento por
congregación, los perfiles inactivos, los bloqueos de facturación y
mantenimiento, y la conservación de los metadatos de creación. Ejecuta
`npm run test:rules` después de cambiar los predicados de acceso o los
validadores de horarios.

El dry-run de roles y planes legacy realizado el 23 de septiembre de 2026 no
encontro documentos que requirieran migracion. Las Rules ya rechazan roles
legacy y validan solo `admin`, `supervisor` y `user`.

## Manual

Probar en Android, iOS y Web:

- Login/logout.
- Recuperacion de perfil.
- Usuarios y permisos.
- Reuniones y asignaciones.
- Limpieza.
- Predicacion y territorios.
- Notificaciones.
- Estados vacios y errores.

## Prueba del planificador de participación

En el emulador, prepara una reunión con presidente y lector asignados, dos voluntarios autorizados para micrófonos y un hermano con una salida a discursar ese fin de semana. Marca a uno de los voluntarios con **Solo la próxima asignación**.

1. Selecciona manualmente a un voluntario y pulsa **Completar puestos vacíos** dos veces. Comprueba que conserva la selección, que el lector queda fuera de micrófonos y que el discursante queda fuera de los puestos locales.
2. Guarda el borrador y vuelve a abrirlo. La autorización de una sola participación debe seguir disponible.
3. Retira del perfil la autorización de un hermano asignado e intenta publicar. La publicación debe bloquearse. Restablece la autorización y publica. Comprueba que la autorización de un solo uso queda consumida.
4. En limpieza, elige un grupo manualmente y completa las demás reuniones. Comprueba que conserva ese grupo y respeta las reuniones reservadas para toda la congregación.

La prueba de regresión del reparto está en [hospitality-schedule-builder.test.ts](../src/modules/assignments/__tests__/hospitality-schedule-builder.test.ts). La publicación y el consumo de autorizaciones se prueban con Firestore en [hospitality-callables.emulator.test.ts](../functions/src/__tests__/hospitality-callables.emulator.test.ts).
