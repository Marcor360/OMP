---
name: rn-performance-audit
description: Auditoría y optimización de rendimiento móvil en OMP (React Native 0.86, React Compiler, Reanimated 4, FlatList, Firestore). Úsala al crear o revisar listas, pantallas con muchos datos, animaciones, imágenes, listeners de Firestore, timers o cuando el usuario reporte lentitud, lag, consumo de batería o lecturas excesivas.
---

# RN performance audit (OMP)

## Re-renders
- React Compiler memoiza automáticamente; busca primero causas estructurales: contextos que cambian en cada render (valor de provider nuevo), estado demasiado arriba, props objeto/función creados en componentes no compilados.
- Contextos (`user-context`, `auth-context`, `theme-context`): consumir solo lo necesario; no meter datos que cambian seguido en contextos globales.
- Revisa warnings de `react-hooks/*` del lint: indican código que el compilador no puede optimizar.

## Listas
- Usa `FlatList`/`SectionList` (ya disponibles). **FlashList no está instalado**: proponlo solo para listas muy largas y con aprobación del usuario.
- `keyExtractor` con id estable (nunca índice). `renderItem` estable con componente de fila extraído.
- `ListEmptyComponent` con `EmptyState`, `ListFooterComponent` para paginación.
- Listas largas: `initialNumToRender`, `windowSize`, `maxToRenderPerBatch`, `removeClippedSubviews` (Android), `getItemLayout` si la altura es fija.
- No anides `FlatList` vertical dentro de `ScrollView` vertical.
- Filtros/ordenamientos sobre arrays grandes: calcula fuera del render de la fila.

## Firestore = rendimiento + costo
- Cache-first (`firestore-cache-first.ts`, `session-cache.ts`, `persistent-cache.ts`). `getDocs` por defecto; `onSnapshot` solo si hace falta tiempo real y con cleanup.
- Sin listeners duplicados (mismo query montado en dos pantallas). Single-flight para requests simultáneos.
- Paginar/limitar (`limit`) y leer summaries (`dashboardSummary`) en vez de colecciones completas.
- `use-refresh-on-focus`: evita recargas en cada foco si la caché está fresca.

## Animaciones y gestos
- Reanimated 4 (`useSharedValue`, `useAnimatedStyle`, `withTiming`) corre en UI thread; no uses `Animated` de RN con `useNativeDriver: false` para transformaciones.
- Worklets: no capturar objetos grandes; usar `scheduleOnRN`/`runOnJS` según la versión instalada (verifica en `node_modules/react-native-worklets`).
- Gestos con `react-native-gesture-handler`.

## Imágenes y assets
- No hay `expo-image` instalado: usa `Image` de RN con dimensiones explícitas; assets locales comprimidos. Proponer `expo-image` solo con aprobación.
- SVG (`react-native-svg`) para iconos; `@expo/vector-icons` antes que nuevos packs.

## Memory leaks
- Cada `setInterval`/`setTimeout`/`addEventListener`/`AppState.addEventListener`/`Notifications.add*Listener`/`onSnapshot`/`onAuthStateChanged` tiene cleanup.
- Requests async: ignorar resultado tras unmount (flag `cancelled` o `AbortController`).
- Cachés en memoria con límite o invalidación (`use-cache-control-cleanup`, `use-congregation-cache-boundary` al cambiar de congregación/logout).

## Salida
Lista priorizada: impacto (alto/medio/bajo), archivo:línea, causa, fix mínimo. Si propones medir, indica cómo (React DevTools Profiler, `console.time` en dev, conteo de lecturas en emulador).
