# 8. Seguridad

> **En pocas palabras:** Ocultar un botón no protege nada. Lo que protege son las reglas de Firestore y las comprobaciones del servidor, y por eso cada permiso se prueba también en el caso denegado.

## Principios

1. **Cada congregación está aislada.** Todo dato lleva `congregationId` o vive dentro de su congregación. Ser administrador de una no da acceso a otra.
2. **La app no es la autoridad.** Deciden las reglas y el servidor.
3. **Lo sensible pasa por el servidor.** Usuarios, reuniones, publicación, pagos.
4. **Se niega por defecto.** Una colección sin regla no se puede leer ni escribir.
5. **Los secretos nunca están en la app** ni en el repositorio.

## Capas de protección

```mermaid
flowchart LR
  A[Sesión válida] --> B[Perfil activo] --> C[Misma congregación] --> D[Sin bloqueos] --> E[Permiso del área] --> F[Datos con forma válida] --> G([Se guarda])
```

## Reglas de Firestore

`firestore.rules` se genera. Los cambios se hacen en `rules_src/` y se compilan:

```bash
npm run build:rules   # genera firestore.rules
npm run check:rules   # falla si no coinciden
npm run test:rules    # prueba con el emulador
```

| Módulos | Contenido |
| --- | --- |
| `01`, `02` | Usuario actual y validaciones básicas |
| `03` a `06` | Roles, cargos, pagos y permisos |
| `07` | Bloqueos de la congregación y mantenimiento |
| `08` a `18` | Forma válida de cada documento |
| `19` a `24` | Permisos de lectura y escritura por ruta |

Límite a tener en cuenta: Firestore evalúa como máximo 1000 expresiones por petición. Si una regla crece, usa un camino corto y separado, como el del teléfono propio, y pruébalo con los perfiles de más cargos.

Detalle: [firestore-security.md](../../docs/firestore-security.md).

## Qué ve cada quien de los demás

| Dato | Quién lo ve |
| --- | --- |
| Nombre y cargo en el organigrama | Miembros |
| Teléfono, correo y permisos | Quien puede ver usuarios |
| Informe de predicación | La propia persona, el encargado autorizado, administración |
| Fechas no disponibles | La propia persona y quien planifica |
| Borradores de reuniones y listas | Quien planifica |
| Pagos | Tesorería y personas autorizadas |

## Sesión

- En la web, la sesión se cierra tras 15 minutos sin uso. Avisa un minuto antes.
- Al cerrar sesión se borra la caché y se desvincula el teléfono de los avisos.
- El bloqueo con huella o rostro es local, solo en Android e iOS. No reemplaza el inicio de sesión.

## Secretos

| Secreto | Dónde vive |
| --- | --- |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_OMP_80`, `STRIPE_PRICE_OMP_150`, `STRIPE_PRICE_OMP_250`, `APP_BILLING_RETURN_URL` | Secret Manager, solo para Functions |
| `EXPO_ACCESS_TOKEN` | Secret Manager, cuando se active el push autenticado |
| Llaves de firma de Android e iOS | EAS |
| Variables `EXPO_PUBLIC_…` | Configuración pública de la app. No son secretas y nunca deben contener un secreto. |

## App Check

Comprueba que las peticiones vienen de la app real. El código está preparado y desactivado con `ENFORCE_APPCHECK_CRITICAL_CALLABLES=false`. El orden de activación está en [app-check-rollout.md](../../docs/app-check-rollout.md).

## Antes de aprobar un cambio

- ¿La consulta filtra por congregación?
- ¿El permiso se comprueba también en las reglas o en el servidor?
- ¿Hay una prueba del caso denegado?
- ¿Aparece algún dato personal en un registro, un error o una respuesta?
- ¿Se agregó un permiso de Android, un índice o una escucha en tiempo real que no hacía falta?

Siguiente: [9. Instalación, pruebas y despliegue](09-instalacion-y-despliegue.md)
