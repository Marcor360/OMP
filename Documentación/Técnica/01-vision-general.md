# 1. Visión general

> **En pocas palabras:** Hay una app, una base de datos y un servidor. La app muestra y pide; el servidor y las reglas deciden qué se permite. Todo lo que guarda una congregación queda separado de las demás.

OMP Suite centraliza la organización interna de una congregación: personas, reuniones, asignaciones, limpieza, predicación, territorios, informes, eventos, avisos y pagos. Funciona en web, Android e iOS con una sola base de código.

> OMP Suite es una herramienta independiente. No es una aplicación oficial de los Testigos de Jehová ni está afiliada, respaldada o relacionada con JW.ORG.

## Mapa del sistema

```mermaid
flowchart TB
  subgraph Personas
    U[Miembros de la congregación]
    P[Propietario de OMP]
  end

  subgraph Clientes
    APP["App OMP<br/>web, Android e iOS<br/>(repositorio omp)"]
    PANEL["Panel administrativo<br/>web<br/>(repositorio repo-admin-omp)"]
  end

  subgraph Google["Firebase y Google Cloud"]
    AUTH[Firebase Authentication]
    REGLAS{{Reglas de Firestore}}
    DB[(Cloud Firestore)]
    FN["Cloud Functions<br/>us-central1"]
    RUN["Servidor del panel<br/>Cloud Run"]
  end

  subgraph Externos
    STRIPE[Stripe]
    EXPO[Servicio push de Expo]
  end

  U --> APP
  P --> PANEL
  APP -->|inicia sesión| AUTH
  APP -->|lee y escribe| REGLAS --> DB
  APP -->|operaciones sensibles| FN
  FN --> DB
  FN --> AUTH
  FN <-->|pagos y webhooks| STRIPE
  FN -->|avisos| EXPO -->|FCM y APNs| APP
  PANEL --> RUN
  RUN --> DB
  RUN --> AUTH
  RUN --> STRIPE
```

Hay dos caminos hacia los datos:

- **Directo:** la app lee y escribe en Firestore. Las reglas deciden si se permite.
- **Por el servidor:** la app llama a una Cloud Function. La función comprueba los permisos y escribe con privilegios. Se usa para todo lo sensible: usuarios, reuniones, publicación, pagos.

## Los dos repositorios

| Repositorio | Contenido | Quién lo usa |
| --- | --- | --- |
| `omp` | App, Cloud Functions, reglas e índices de Firestore | Las congregaciones |
| `repo-admin-omp` | Panel para administrar todas las congregaciones | Solo el propietario |

Los dos comparten la misma base de datos. Un cambio de esquema en `omp` puede afectar al panel.

## Módulos

| Módulo | Qué resuelve | Datos principales |
| --- | --- | --- |
| Usuarios | Cuentas, roles, cargos y permisos | `users` |
| Reuniones | Programa de entre semana y de fin de semana | `meetings` |
| Asignaciones | Tareas individuales, listas mensuales y salidas a discursar | `assignments`, `hospitalitySchedules`, `outgoingTalks`, `talkTopics` |
| Limpieza | Grupos y programa por turno | `cleaningGroups`, `cleaningSchedules` |
| Predicación | Informe mensual y panel del encargado | `preachingReports` |
| Territorios | Catálogo, grupos y reparto del mes | `territories`, `preachingGroups`, `monthlyTerritoryAssignments` |
| Eventos | Asambleas, visitas, turnos y anuncios | `events`, `serviceGroups` |
| Impresión | Hojas de listas, reuniones, grupos y organigrama | Solo lee lo publicado |
| Organigrama | Cargos por departamento | `departments`, `departmentAssignments` |
| Fechas no disponibles | Viajes y ausencias | `unavailability` |
| Notificaciones | Avisos en la app y push | `notifications`, `pushTokens` |
| Pagos | Suscripción mensual por congregación | `billing`, `billingHistory` |
| Recorrido | Guía interactiva para aprender a usar la app | `users/{uid}/learning` |

## Tecnologías

| Capa | Tecnología |
| --- | --- |
| App | Expo SDK 57, React Native 0.86, React 19, TypeScript, Expo Router, NativeWind 4 |
| Datos e identidad | Cloud Firestore, Firebase Authentication |
| Servidor | Cloud Functions, Node.js 24 (y una función Gen1 en Node.js 22) |
| Avisos | Expo Notifications |
| Pagos | Stripe Checkout y portal de clientes |
| Pruebas | Jest, pruebas de reglas con emulador, Playwright |
| Panel | React, Vite, Express, Firebase Admin, Cloud Run |

## Planes

El cobro es mensual y por congregación, nunca por persona.

| Clave interna | Usuarios activos | Precio mensual |
| --- | --- | --- |
| `omp_80` | hasta 100 | $70 MXN |
| `omp_150` | hasta 170 | $120 MXN |
| `omp_250` | hasta 270 | $200 MXN |

Las claves conservan los números anteriores porque identifican suscripciones ya creadas. El límite real está en `functions/src/shared/plan-limits.ts`.

Siguiente: [2. Arquitectura](02-arquitectura.md)
