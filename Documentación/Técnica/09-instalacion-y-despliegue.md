# 9. Instalación, pruebas y despliegue

> **En pocas palabras:** Para trabajar basta con Node, Java y los emuladores: no hace falta tocar datos reales. Publicar es aparte y tiene un orden que importa.

## Requisitos

- Node.js 24.12 o superior dentro de la rama 24.
- Java 25 para los emuladores. Java 21 y 17 para compilar Android.
- Android Studio para Android. macOS y Xcode para iOS.

## Primera vez

```bash
npm ci
npm ci --prefix functions
npm ci --prefix functions-auth-gen1
cp .env.example .env
```

Completa en `.env` las variables `EXPO_PUBLIC_FIREBASE_…` de tu proyecto de Firebase. No subas ese archivo.

## Ejecutar

| Objetivo | Comando |
| --- | --- |
| Web | `npm run web` |
| Android | `npm run android` |
| iOS | `npm run ios` |
| Web compilada | `npm run build:web` y `npm run preview:web` |

Para probar sin tocar datos reales, usa los emuladores: Authentication en el puerto 9099, Firestore en el 9085 y Functions en el 5001. Las pruebas de navegador los levantan solas.

## Pruebas

| Comando | Qué comprueba |
| --- | --- |
| `npm run lint` | Estilo del código |
| `npm run typecheck` | Tipos |
| `npm test` | Lógica y componentes |
| `npm --prefix functions test` | Cloud Functions |
| `npm run test:rules` | Reglas de Firestore |
| `npm run check:indexes` | Índices de las consultas de grupo |
| `npm run test:e2e` | Recorridos completos en Chromium |
| `npm run validate` | Lo principal, junto |

GitHub ejecuta estas comprobaciones en cada pull request. Detalle: [testing.md](../../docs/testing.md) y [ci-integration.md](../../docs/ci-integration.md).

## Publicar

```mermaid
flowchart LR
  A[1. Índices<br/>esperar a que terminen] --> B[2. Functions] --> C[3. Web] --> D[4. Android e iOS] --> E[5. Reglas]
```

Este es el orden general cuando las reglas nuevas quitan un acceso que usaba la app anterior: primero se actualiza la app y al final se cierran las reglas. Si las reglas nuevas solo **agregan** un acceso que la app nueva necesita, van antes que la web. Cada pull request indica su orden.

- **Producción es un solo proyecto.** No hay un entorno de prueba en la nube.
- Los comandos de despliegue exigen `OMP_DEPLOY_PROJECT` y `OMP_ALLOW_PRODUCTION_DEPLOY=1`.
- `npm run deploy:all` publica primero las reglas. No lo uses cuando la app publicada dependa de las anteriores.
- `npm run deploy:functions` publica los dos conjuntos: `default` y `auth-gen1`.
- La web se sube completa al alojamiento externo, con los archivos ocultos `.htaccess` y `.well-known`. Firebase Hosting no se usa.
- `npm run build:web` termina bien aunque falte `.env`, pero el sitio no abre. Revísalo con `npm run preview:web`.
- Android se compila con el perfil `production` y se prueba en la pista interna de Google Play. El perfil `preview` está bloqueado para el proyecto de producción.
- La versión pública está en `app.json`. EAS lleva el número de compilación.

Listas completas: [deployment.md](../../docs/deployment.md), [deployment-mobile.md](../../docs/deployment-mobile.md), [predeploy-validation.md](../../docs/predeploy-validation.md) y [release-gates.md](../../docs/release-gates.md).

## Pausar OMP

El procedimiento para apagar y volver a encender el servicio está en [apagar-y-encender.md](../../docs/apagar-y-encender.md).

## Contribuir

- Una rama y un pull request por cambio.
- Mensajes con Conventional Commits: `feat(cleaning): …`, `fix(i18n): …`, `docs(…): …`.
- Todo texto visible en español y en inglés.
- El resumen del pull request incluye seguridad, datos, costos, pruebas y riesgos. Ver [AGENTS.md](../../AGENTS.md).

Siguiente: [10. Panel administrativo](10-panel-administrativo.md)
