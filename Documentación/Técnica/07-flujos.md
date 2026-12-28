# 7. Flujos principales

> **En pocas palabras:** Cada dibujo sigue un proceso de principio a fin: quién empieza, por dónde pasa y qué queda guardado.

## Crear un usuario

```mermaid
sequenceDiagram
  actor A as Administrador
  participant App
  participant F as createUserByAdmin
  participant Auth as Authentication
  participant DB as Firestore
  A->>App: Llena el formulario
  App->>F: Datos y contraseña inicial
  F->>DB: Comprueba permiso, pago y datos
  F->>Auth: Crea la cuenta
  F->>DB: Transacción: cuenta activos, compara con el plan, crea users/{uid}
  alt No quedan lugares
    F->>Auth: Deshace la cuenta
    F-->>App: Error con el límite del plan
  else Hay lugar
    F-->>App: Usuario creado
    DB-->>DB: Disparadores: permisos del cargo y organigrama
  end
```

Las contraseñas las cambia un administrador, en persona. La app no ofrece recuperarlas ni cambiarlas por cuenta propia. Es una decisión del producto.

## Preparar y publicar una reunión

```mermaid
stateDiagram-v2
  [*] --> draft: Guardar borrador
  draft --> awaiting_assignments: Enviar a asignaciones
  awaiting_assignments --> published: Publicar
  published --> awaiting_assignments: Editar o despublicar
  published --> [*]: Se borra a los seis meses
```

| Etapa | Nombre en la app | Quién la ve |
| --- | --- | --- |
| `draft` | Borrador | Quien planifica |
| `awaiting_assignments` | En asignaciones | Quien planifica. Cada persona ve la suya. |
| `published` | Publicada | Toda la congregación |

Al publicar, `notifyMeetingPublicationAndChanges` avisa a las personas asignadas. Tres días antes reciben un recordatorio y, si la reunión es de entre semana, otro el mismo día ([horario](../../docs/notifications.md#horario-de-los-recordatorios)).

Guardar cualquier cambio en una reunión publicada la regresa a `awaiting_assignments`: hay que publicarla otra vez. Publicar la lista de acomodadores o sustituir a alguien no la oculta. Una de fin de semana no se publica sin discurso y Estudio de La Atalaya completos.

Dos personas pueden editar a la vez: al guardar, el servidor compara la versión y rechaza el cambio atrasado en vez de sobrescribirlo.

## Lista de acomodadores y micrófonos

```mermaid
flowchart TB
  A[Elegir meses y días] --> B[Crear las reuniones que falten]
  B --> C[Leer disponibilidad, participación e historial]
  C --> D["Proponer personas"]
  D --> E{"¿Quedó algún<br/>puesto vacío?"}
  E -- sí --> F[Mostrar el motivo y elegir a mano]
  E -- no --> G[Guardar borrador]
  F --> G
  G --> H{"¿Puede publicar?"}
  H -- "auxiliar" --> I[Queda como borrador]
  H -- "encargado" --> J[El servidor vuelve a validar conflictos]
  J --> K[Publicada: un aviso por persona]
  K --> L[Sustituir o archivar]
```

El planificador descarta a quien no tiene autorizado el puesto, está ausente, ya participa a esa hora o llegó a su máximo del mes. Entre los demás, reparte para que nadie cargue de más:

1. Ordena los puestos y propone a quien tiene menos asignaciones ese mes. Si empatan, a quien lleva más tiempo sin participar.
2. Si quedaron huecos, busca intercambios entre lo que propuso para cubrir la mayor cantidad posible.
3. Nunca mueve lo que eligió una persona ni inventa a alguien que no cumple. Prefiere dejar el puesto vacío y decir por qué.

El mismo criterio se comprueba otra vez en el servidor al publicar, porque la lista pudo cambiar mientras tanto. Detalle: [smart-assignment-planner.md](../../docs/smart-assignment-planner.md).

## Territorios del mes

```mermaid
flowchart LR
  A[Registrar territorios] --> B["Crear grupos<br/>capitán, auxiliar, integrantes"]
  B --> C["Repartir este mes o el siguiente<br/>por grupo o para todos"]
  C --> D["Cada persona ve<br/>los de su grupo y los generales"]
  D --> E[Al terminar el mes se borra el reparto]
```

## Informe de predicación

```mermaid
sequenceDiagram
  actor P as Publicador
  participant App
  participant R as Reglas
  participant DB as preachingReports/{mes}/submissions/{uid}
  actor E as Encargado
  participant F as Cloud Functions
  P->>App: Mes actual o anterior
  App->>R: Guarda su informe
  R->>R: ¿Es suyo? ¿Horas solo si es precursor?
  R->>DB: Permitido
  E->>DB: Consulta el panel y exporta CSV
  E->>F: remindMissingPreachingReports
  F->>P: Aviso a quienes faltan
```

El último día del mes a las 20:00, `sendPreachingReportReminders` avisa sin que nadie lo pida.

## Avisos

```mermaid
flowchart TB
  A["Asignación, reunión, lista,<br/>evento, territorio, informe o pago"] --> B{"¿La persona quiere<br/>ese tema?"}
  B -- no --> Z([No se crea])
  B -- sí --> C[Documento en notifications]
  C --> D[Aparece en la app]
  C --> E{"¿Tiene un<br/>teléfono vinculado?"}
  E -- no --> D
  E -- sí --> F[Enviar a Expo]
  F -->|falla temporal| G[pushDispatches] -->|cada minuto| F
  F -->|aceptado| H[pushReceipts]
  H -->|cada 5 minutos| I{"¿Entregado?"}
  I -- sí --> J([Listo])
  I -- "teléfono ya no existe" --> K[Desactivar el token]
```

Al tocar el aviso, la app abre la pantalla de `data.url`. Detalle: [notifications.md](../../docs/notifications.md).

## Pagos

```mermaid
sequenceDiagram
  actor T as Tesorería
  participant App
  participant F as Cloud Functions
  participant S as Stripe
  participant DB as Firestore
  T->>App: Elige un plan
  App->>F: createStripeCheckoutSession
  F->>S: Crea la sesión
  S-->>T: Página de pago de Stripe
  T->>S: Paga
  S->>F: stripeWebhook (firmado)
  F->>DB: stripeWebhookEvents: ¿ya se procesó?
  F->>DB: Actualiza billing, private/billing y billingHistory
  DB-->>App: Plan activo
```

Quien activa el plan es el aviso firmado de Stripe, no el regreso a la app.

```mermaid
stateDiagram-v2
  [*] --> active: Pago correcto
  active --> past_due: Falla el cobro
  past_due --> active: Se paga
  past_due --> restringida: Pasan 5 días de gracia
  restringida --> active: Se paga
  active --> canceled: Se cancela
  canceled --> active: Nueva suscripción
```

Con el pago restringido, los miembros siguen entrando y consultando. Se detienen los cambios administrativos. Una exención vigente evita la restricción. Detalle: [billing-and-subscriptions.md](../../docs/billing-and-subscriptions.md).

## Bloqueo de una congregación

| Causa | Quién la activa | Efecto |
| --- | --- | --- |
| Pausa, bloqueo o archivo | Propietario, desde el panel | Nadie entra |
| Mantenimiento general | Propietario, desde el panel | Nadie entra en ninguna congregación, cinco horas como máximo |
| Pago vencido | Automático | Se detienen los cambios administrativos |

Las reglas y el servidor aplican los mismos bloqueos que la app.

Siguiente: [8. Seguridad](08-seguridad.md)
