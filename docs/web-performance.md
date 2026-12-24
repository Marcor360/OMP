# Carga y web instalable

## Cómo se reparte el código

- `lazyScreen` (`src/components/navigation/lazy-screen.tsx`) descarga cada pantalla al abrirla. Solo van en la descarga inicial el login, el inicio, la elección de idioma y las pantallas de error.
- Para agregar una pantalla, la ruta en `app/` usa `lazyScreen(() => import(...))` con la ruta directa al archivo, no con el `index.ts` del módulo.
- Los iconos se importan como `import Ionicons from '@expo/vector-icons/Ionicons'`. El paquete completo incluye 15 familias; ESLint lo impide.
- Reanimated solo se carga en Android e iOS (`src/lib/reanimated.native.ts`).

## Service worker

`npm run build:web` genera `dist/sw.js` con la lista de archivos de esa compilación.

- Guarda el código y los iconos de la aplicación. No guarda respuestas de Firebase ni datos de la congregación.
- La página se pide siempre a la red; la copia guardada se usa sin conexión o si la red tarda más de 5 segundos.
- Una versión nueva se instala en segundo plano y borra la anterior cuando se cierran las pestañas abiertas.
- No se registra en desarrollo ni con el ahorro de datos del navegador activado.

### Retirarlo

Borrar `sw.js` del servidor no basta. Publica en su lugar este archivo y mantenlo varias semanas:

```js
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((name) => name.startsWith('omp-app-')).map((name) => caches.delete(name))))
      .then(() => self.registration.unregister())
  );
});
```

## Mediciones (23 de diciembre de 2026)

Compilación de producción en Chromium, mediana de 5 cargas del login sin caché. 4G lenta: 1.6 Mbps, 150 ms de latencia y CPU 4 veces más lenta.

| | Antes | Después |
| --- | --- | --- |
| Código descargado para ver el login | 1314 KB | 826 KB |
| Login visible, 4G lenta | 8.5 s | 5.8 s |
| Login visible, Wi-Fi | 0.88 s | 0.84 s |
| Fuentes e imágenes en el paquete de Android | 5.37 MB | 1.68 MB |
| Código en el paquete de Android (Hermes) | 8.66 MB | 8.28 MB |
| Consultas al abrir Usuarios (administrador) | 15 | 10 |
| Consultas al abrir Reuniones (administrador) | 14 | 10 |

Las consultas bajaron porque el listener del perfil repetía el perfil recién leído y cada pantalla volvía a cargar.

### Seguimiento de la versión 1.56.0

Mismo método, dos series alternadas de 5 cargas por versión. La carga masiva, el recorrido interactivo y el teléfono propio sumaron 48 KB al código del login; el tiempo no cambió de forma medible.

| | Fin de la optimización | 1.56.0 |
| --- | --- | --- |
| Código descargado para ver el login | 826 KB | 875 KB |
| Login visible, 4G lenta | 5.8 s | 5.9 s |
| Login visible, Wi-Fi | 0.84 s | 0.84 s |

Consultas al abrir: Inicio 26, Asignaciones 18 y Reuniones, Usuarios y Limpieza 11 (administrador, 6 reuniones). Asignaciones hace una consulta por reunión; la alternativa se evaluó en `seguimiento-firestore-dependencias-2026-11-18.md`.

Lo que más pesa en la descarga inicial es Firestore (434 KB sin comprimir), Expo Router (430), React Native Web (275), los dos idiomas (217) y Firebase Auth (150). Separar el inglés o el recorrido ahorraría alrededor del 5 %, a cambio de una espera al cambiar de idioma; no se hizo.
