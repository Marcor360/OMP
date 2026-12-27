# 2. Arquitectura

## Carpetas

| Carpeta | Responsabilidad |
| --- | --- |
| `app/` | Rutas de Expo Router. Cada archivo es una pantalla. |
| `src/screens/`, `src/modules/`, `src/features/` | Pantallas y lógica por dominio |
| `src/components/` | Componentes reutilizables |
| `src/hooks/`, `src/context/` | Lógica y estado compartidos |
| `src/services/` | Acceso a Firebase, repositorios y caché |
| `src/types/` | Contratos TypeScript |
| `src/utils/permissions/` | Cálculo de permisos en la app |
| `src/i18n/` | Textos en español e inglés |
| `functions/` | Cloud Functions (Gen2) |
| `functions/src/shared/` | Código puro que usan la app y el servidor |
| `functions-auth-gen1/` | Un disparador de Authentication (Gen1) |
| `rules_src/` | Fuente de las reglas de Firestore |
| `firestore.rules` | Reglas generadas. No se editan a mano. |
| `firestore-rules/`, `e2e/` | Pruebas de reglas y de navegador |
| `docs/` | Guías técnicas de un solo tema |

## Capas

```mermaid
flowchart TB
  R["Ruta<br/>app/"] --> S["Pantalla<br/>src/screens, src/modules"]
  S --> H["Hook o contexto<br/>src/hooks, src/context"]
  H --> SV["Servicio<br/>src/services"]
  SV --> REPO["Repositorio<br/>src/services/repositories"]
  REPO --> C["Caché<br/>memoria, dispositivo"]
  REPO --> FS[(Firestore)]
  SV --> FN["Cloud Functions"]
  FN --> FS
  SH["Reglas puras compartidas<br/>functions/src/shared"] -.-> SV
  SH -.-> FN
```

Reglas de diseño:

- Una pantalla no consulta Firestore: usa un servicio.
- Ocultar un botón no es seguridad. Firestore o el servidor vuelven a comprobar el permiso.
- Lo que deben calcular igual la app y el servidor vive en `functions/src/shared/`.
- Todo texto visible usa una clave de `src/i18n/`, en español y en inglés.

## Arranque de la app

```mermaid
flowchart TB
  A([Abrir OMP]) --> B{"¿Configuración de<br/>Firebase completa?"}
  B -- no --> B1[Pantalla de configuración incompleta]
  B -- sí --> C[Cargar tema, idioma y caché]
  C --> D{"¿Ya eligió idioma?"}
  D -- no --> D1["Elegir idioma<br/>/language-setup"]
  D -- sí --> E{"¿Hay sesión?"}
  D1 --> E
  E -- no --> E1["/login"]
  E1 --> I
  E -- sí --> I{"¿Bloqueo con huella<br/>activo en el teléfono?"}
  I -- sí --> I1[Desbloquear]
  I -- no --> F[Leer el perfil users/uid]
  I1 --> F
  F --> G{"¿Perfil activo y<br/>con congregación?"}
  G -- no --> G1[Sesión no válida]
  G -- sí --> H{"¿Congregación<br/>o sistema bloqueados?"}
  H -- sí --> H1[Congregación desactivada<br/>o mantenimiento]
  H -- no --> J[Inicio]
```

Archivos: `app/_layout.tsx` decide entre idioma, acceso y app. `app/(protected)/_layout.tsx` aplica el bloqueo del teléfono y comprueba el perfil y la congregación. `src/context/user-context.tsx` mantiene el perfil.

## Lectura de datos y caché

```mermaid
flowchart LR
  P[Pantalla] --> M{"¿En memoria?"}
  M -- sí --> OK([Mostrar])
  M -- no --> D{"¿En el dispositivo?"}
  D -- sí --> OK
  D -- no --> L{"¿En la caché<br/>de Firestore?"}
  L -- sí --> OK
  L -- no --> F[(Servidor)] --> OK
```

- La caché acelera la carga. Nunca autoriza nada.
- Al crear, editar o publicar, el servicio invalida las entradas afectadas.
- Cerrar sesión o cambiar de congregación borra toda la caché.
- La escucha en tiempo real se usa solo donde hace falta. Lo demás se lee una vez y se refresca al volver a la pantalla.

Detalle: [cache-strategy.md](../../docs/cache-strategy.md).

## Diferencias por plataforma

| Función | Web | Android e iOS |
| --- | --- | --- |
| Avisos dentro de la app | Sí | Sí |
| Avisos push | No | Sí |
| Bloqueo con huella o rostro | No | Sí |
| Contador de horas de precursor | Sí, guardado en ese navegador | Sí, guardado en ese dispositivo |
| Cierre de sesión tras 15 minutos sin uso | Sí | No |
| Carga masiva de usuarios | Sí | No |
| Instalable como aplicación | Sí (PWA) | Tienda |

## Convenciones

- Fechas de calendario: texto `AAAA-MM-DD`. Meses: `AAAA-MM`. Instantes: `Timestamp`.
- Zona horaria del servidor: `America/Mexico_City`.
- Errores: cada uno tiene un código, por ejemplo `APP-BOOT-104`, en el [catálogo](../../docs/errores.md).

Siguiente: [3. Base de datos](03-base-de-datos.md)
