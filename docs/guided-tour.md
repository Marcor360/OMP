# Recorrido interactivo

Enseña a usar OMP resaltando los controles reales de cada pantalla. Cada persona ve solo los recorridos de las herramientas que ya tiene permitidas.

## Dónde está

| Pieza | Ubicación |
|---|---|
| Catálogo de recorridos | `src/features/guided-tour/tours/` |
| Reglas puras: disponibilidad, avance, fusión y posición | `src/features/guided-tour/model/` |
| Guardado local y en la cuenta | `src/features/guided-tour/services/tour-progress-store.ts` |
| Sesión del recorrido | `src/features/guided-tour/GuidedTourProvider.tsx` |
| Centro "Recorrido del sistema" | `app/(protected)/learning.tsx`, desde Perfil |
| Reglas de Firestore | `validTourProgress` y `match /learning/{docId}` en `rules_src/` |

## Agregar o cambiar un recorrido

1. Agrega el identificador del control en `model/tour-target-ids.ts` y colócalo con `useTourTarget` en el elemento real.
2. Agrega los textos en `tour.tours` y `tour.steps` de `es.ts` y `en.ts`.
3. Define el recorrido en `tours/`. `isAvailable` debe usar la misma función de permisos que la pantalla; no escribas una condición nueva.
4. Ejecuta `npx jest guided-tour` y `e2e/guided-tour.spec.ts`. El escenario 20 abre todos los recorridos y falla si no encuentra un control.

Los `id` de recorridos y pasos se guardan en el avance: no se renombran ni se reutilizan.

| Cambio | Qué subir | Qué ve la persona |
|---|---|---|
| Corrección de texto | Nada | Nada nuevo |
| Cambió un paso | `version` del paso | Solo ese paso, como "Ver novedades" |
| Paso nuevo | Nada | Solo el paso nuevo |
| Cambió todo el flujo | `version` del recorrido | El recorrido completo |

## Comportamiento

- El recorrido nunca pulsa el botón que resalta ni escribe datos de la congregación.
- Si un control no aparece en 10 segundos, la tarjeta lo explica y el paso no cuenta como visto.
- Si la persona pierde el permiso, cambia de congregación o cierra sesión, el recorrido se cierra. El avance se conserva.
- "Ahora no" repite la invitación una sola vez, después de 7 días. "No volver a mostrar" la quita en todos los dispositivos.
- Teclado: flechas, Escape y Tab dentro de la tarjeta. En Android, el botón Atrás sale y guarda el avance.

## Dos casos que conviene recordar

- **Teléfono propio:** el paso solo señala "Editar". La persona decide si cambia su número; el recorrido no abre el formulario.
- **Idiomas:** el recorrido está en español e inglés. Francés, árabe, hindi y chino muestran el inglés, igual que el resto de textos sin traducir. OMP no invierte la pantalla para el árabe, y la posición de la tarjeta se mide sobre el control real.

## Avance

Documento único: `/users/{uid}/learning/tours`. Solo su dueño, con cuenta activa, puede leerlo o escribirlo. No se puede listar ni borrar. Las reglas validan campos, tipos y tamaño.

Cuando dos dispositivos avanzan a la vez se unen los pasos vistos. Reiniciar aumenta `run`, y el `run` mayor gana, para que un dispositivo atrasado no deshaga el reinicio.

Costo: una lectura por sesión y escrituras agrupadas cada 20 segundos o al terminar. No usa listeners, índices ni Cloud Functions. Sin conexión, el avance se guarda en el dispositivo y se envía después.

## Despliegue

1. Reglas de Firestore.
2. Web y app.

Si la app sale antes que las reglas, el avance queda solo en el dispositivo y la invitación no aparece. Nada más deja de funcionar. Para revertir, basta con publicar la versión anterior de la app; el documento de avance no lo usa ningún otro módulo.

## Por qué no se usa una librería

| Opción | Motivo |
|---|---|
| driver.js, shepherd.js, react-joyride | Dependen del DOM: no funcionan en Android ni iOS. shepherd.js además usa AGPL |
| react-native-copilot, rn-tourguide | Sin cambios publicados desde 2024; no resuelven permisos, avance ni versiones |
| @wrack/react-native-tour-guide | Proyecto muy reciente; no resuelve permisos, avance ni versiones |

El motor propio usa solo dependencias que OMP ya tenía.

## Escenarios de prueba

`e2e/guided-tour.spec.ts` lleva el número de cada uno de los 24 escenarios en el nombre de la prueba. El 20 se repite para usuario, supervisor, supervisor encargado, supervisor auxiliar y administrador, y comprueba también qué pasos no deben aparecer. Las pruebas sin número cubren recarga, cierre y reapertura, dispositivo sin espacio, cambio de idioma, árabe y giro de pantalla. `e2e/profile.spec.ts` cubre el teléfono propio. Corre en Chromium con emuladores. Falta comprobar a mano en teléfonos reales: TalkBack, VoiceOver, botón Atrás de Android y la PWA instalada.
