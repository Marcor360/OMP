---
name: ui-mobile-design
description: Diseño de UI móvil limpia y consistente para OMP con NativeWind/Tailwind, tokens de src/styles, ThemedText/ThemedView y componentes comunes. Úsala al crear o modificar pantallas, formularios, tarjetas, modales o navegación. Exige jerarquía tipográfica, espaciado consistente, contraste accesible, safe areas, teclado y los 4 estados (carga, vacío, error, éxito) en cada pantalla.
---

# UI mobile design (OMP)

Lee `docs/ux-guidelines.md` y mira 1–2 pantallas existentes del mismo dominio antes de diseñar.

## Reutiliza primero
- Layout: `ScreenContainer`, `PageHeader` (`src/components/layout`).
- Estados: `LoadingState`, `EmptyState`, `ErrorState`, `ActionErrorBanner`, `StatusBadge` (`src/components/common`).
- Texto/fondos: `ThemedText`, `ThemedView`; colores: `useAppColors()` / `src/styles` (`palette`, `theme`, `app-colors`). Formularios: `src/components/forms`. Tarjetas: `src/components/cards`.
- Confirmaciones destructivas: `src/utils/ui/alerts`. Feedback: `toast-context`.
- Crea un componente nuevo solo si no existe equivalente; colócalo en `src/components/<área>` o `src/modules/<dominio>/components`.

## Reglas visuales
- Jerarquía: un título por pantalla (PageHeader), subtítulos de sección, cuerpo, texto secundario atenuado. Máximo 3–4 tamaños por pantalla.
- Espaciado en escala Tailwind (`p-4`, `gap-3`, `mb-6`…); no valores arbitrarios salvo justificación.
- Contraste WCAG AA (4.5:1 texto normal) en tema claro **y** oscuro; nunca colores hex sueltos.
- Áreas táctiles ≥ 44×44 (`hitSlop` si el ícono es pequeño). `accessibilityRole`, `accessibilityLabel` y `accessibilityState` en controles.
- Safe areas: `ScreenContainer`/`react-native-safe-area-context` (no el `SafeAreaView` de RN, que no sirve en Android).
- Formularios: `KeyboardAvoidingView` (`behavior="padding"` en iOS) o el patrón ya usado en `src/screens/*/…-form`; `keyboardShouldPersistTaps="handled"` en scroll; `returnKeyType` y foco al siguiente campo.
- Web: layout responsivo (las pantallas también se usan en escritorio — ver `.visual-audit/`).
- Copy: sin tono oficial/institucional, sin términos técnicos, todo vía i18n (`es`/`en`).

## 4 estados obligatorios
| Estado | Cómo |
|---|---|
| Carga | `LoadingState` (o skeleton) — sin parpadeos si hay caché |
| Vacío | `EmptyState` con mensaje y acción sugerida si el rol puede crear |
| Error | `ErrorState` con mensaje traducido y "Reintentar" |
| Éxito | contenido + feedback de acciones (toast, botón deshabilitado mientras guarda) |

Además: estado "sin permiso" cuando el rol no puede ver la sección, y botones destructivos con confirmación.

## Entrega
Indica qué componentes/tokens reutilizaste, qué estados cubriste y qué validar visualmente en móvil (claro/oscuro) y web. Para revisión de accesibilidad en navegador usa `.github/skills/omp-playwright-qa`.
